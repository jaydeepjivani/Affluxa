import {
  auditChangeMetadata,
  appHostsFromEnv,
  campaignTrackingBase,
  decideClickHost,
  evaluateDomainChecks,
  chooseCnameTarget,
  trackingCnameTarget,
  trackingVerificationName,
  usableCnameTarget,
  validateTrackingHostname,
  type CampaignDomainBinding,
  type DomainCheckReport,
  type TrackingDomainStatus,
} from '@affluxa/shared';
import { createClient } from '@/lib/supabase/server';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { createServiceClient } from '@/lib/supabase/service';
import { liveDomainProbes, type DomainProbes } from './domain-probes';
import {
  memoryAssignmentActive,
  memoryBindCampaign,
  memoryCampaignLink,
  memoryDeleteDomain,
  memoryDomainInUse,
  memoryDomains,
  memoryGetDomain,
  memoryGetDomainByHost,
  memorySaveDomain,
  newDomainId,
  newVerificationToken,
  type TrackingDomainRecord,
} from './domain-store';

export type { TrackingDomainRecord };

type ServiceResult<T> = { ok: true; value: T } | { ok: false; error: string; status?: number };

const SELECT_COLS =
  'id, hostname, label, status, verification_token, cname_target, is_default, verified_at, last_checked_at, last_error, check_report, created_by, created_at, updated_at, deleted_at';

function useMemory(): boolean {
  return !hasServiceRoleConfigured();
}

function mapRow(row: Record<string, unknown>): TrackingDomainRecord {
  const report = row.check_report;
  return {
    id: String(row.id),
    hostname: String(row.hostname),
    label: String(row.label ?? ''),
    status: row.status as TrackingDomainStatus,
    verification_token: String(row.verification_token),
    cname_target: String(row.cname_target),
    is_default: Boolean(row.is_default),
    verified_at: (row.verified_at as string | null) ?? null,
    last_checked_at: (row.last_checked_at as string | null) ?? null,
    last_error: (row.last_error as string | null) ?? null,
    check_report: report && typeof report === 'object' && 'steps' in (report as object) ? (report as DomainCheckReport) : null,
    created_by: (row.created_by as string | null) ?? null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    deleted_at: (row.deleted_at as string | null) ?? null,
  };
}

async function db() {
  return createClient();
}

async function writeAudit(actorId: string, action: string, resourceId: string, metadata: Record<string, unknown>): Promise<string | null> {
  if (useMemory()) return null;
  try {
    const supabase = await db();
    const { error } = await supabase.from('admin_audit_logs').insert({
      actor_id: actorId,
      action,
      resource_type: 'tracking_domain',
      resource_id: resourceId,
      metadata,
    });
    return error ? error.message : null;
  } catch (error) {
    return error instanceof Error ? error.message : 'audit failed';
  }
}

function clearOtherDefaults(id: string): void {
  for (const row of memoryDomains()) {
    if (row.id !== id && row.is_default) memorySaveDomain({ ...row, is_default: false });
  }
}

export async function listTrackingDomains(): Promise<ServiceResult<TrackingDomainRecord[]>> {
  if (useMemory()) {
    return { ok: true, value: memoryDomains() };
  }
  const supabase = await db();
  const { data, error } = await supabase
    .from('tracking_domains')
    .select(SELECT_COLS)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });
  if (error) return { ok: false, error: 'Failed to list tracking domains.', status: 500 };
  return { ok: true, value: (data ?? []).map((row) => mapRow(row as Record<string, unknown>)) };
}

export async function getTrackingDomain(id: string): Promise<ServiceResult<TrackingDomainRecord>> {
  if (useMemory()) {
    const row = memoryGetDomain(id);
    return row ? { ok: true, value: row } : { ok: false, error: 'Tracking domain not found.', status: 404 };
  }
  const supabase = await db();
  const { data, error } = await supabase.from('tracking_domains').select(SELECT_COLS).eq('id', id).is('deleted_at', null).maybeSingle();
  if (error) return { ok: false, error: 'Failed to load tracking domain.', status: 500 };
  if (!data) return { ok: false, error: 'Tracking domain not found.', status: 404 };
  return { ok: true, value: mapRow(data as Record<string, unknown>) };
}

export async function assertDomainAssignable(id: string | null): Promise<ServiceResult<true>> {
  if (!id) return { ok: true, value: true };
  const domain = await getTrackingDomain(id);
  if (!domain.ok) return { ok: false, error: 'tracking_domain_id does not reference a tracking domain.', status: 400 };
  if (domain.value.status === 'disabled') {
    return { ok: false, error: 'That tracking domain is disabled.', status: 400 };
  }
  return { ok: true, value: true };
}

export async function createTrackingDomain(
  input: { hostname: string; label?: string; is_default?: boolean },
  actorId: string,
): Promise<ServiceResult<TrackingDomainRecord>> {
  const hostname = validateTrackingHostname(input.hostname);
  if (!hostname.ok) return { ok: false, error: hostname.error, status: 400 };
  const label = String(input.label ?? '').trim().slice(0, 200);
  const now = new Date().toISOString();
  const row: TrackingDomainRecord = {
    id: newDomainId(),
    hostname: hostname.hostname,
    label,
    status: 'pending_dns',
    verification_token: newVerificationToken(),
    cname_target: trackingCnameTarget(process.env),
    is_default: Boolean(input.is_default),
    verified_at: null,
    last_checked_at: null,
    last_error: null,
    check_report: null,
    created_by: actorId,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  };

  if (useMemory()) {
    if (memoryGetDomainByHost(row.hostname)) {
      return { ok: false, error: 'That hostname is already registered.', status: 409 };
    }
    if (row.is_default) clearOtherDefaults(row.id);
    memorySaveDomain(row);
  } else {
    const supabase = await db();
    if (row.is_default) {
      await supabase.from('tracking_domains').update({ is_default: false }).eq('is_default', true).is('deleted_at', null);
    }
    const { data, error } = await supabase
      .from('tracking_domains')
      .insert({ ...row, check_report: row.check_report ?? {} })
      .select(SELECT_COLS)
      .maybeSingle();
    if (error || !data) {
      const duplicate = error?.code === '23505';
      return { ok: false, error: duplicate ? 'That hostname is already registered.' : 'Failed to create tracking domain.', status: duplicate ? 409 : 500 };
    }
    Object.assign(row, mapRow(data as Record<string, unknown>));
  }

  const auditError = await writeAudit(actorId, 'tracking_domain.create', row.id, auditChangeMetadata(null, {
    hostname: row.hostname,
    label: row.label,
    status: row.status,
    is_default: row.is_default,
    cname_target: row.cname_target,
  }));
  if (auditError) return { ok: false, error: 'Tracking domain created but audit log failed.', status: 500 };
  return { ok: true, value: row };
}

export async function updateTrackingDomain(
  id: string,
  input: { label?: string; is_default?: boolean; cname_target?: string },
  actorId: string,
): Promise<ServiceResult<TrackingDomainRecord>> {
  const existing = await getTrackingDomain(id);
  if (!existing.ok) return existing;
  let cnameTarget = existing.value.cname_target;
  if (input.cname_target != null) {
    const parsed = usableCnameTarget(input.cname_target);
    if (!parsed) return { ok: false, error: 'CNAME target must be a hostname such as affluxa-admin.vercel.app.', status: 400 };
    cnameTarget = parsed;
  }
  const next: TrackingDomainRecord = {
    ...existing.value,
    label: input.label == null ? existing.value.label : String(input.label).trim().slice(0, 200),
    is_default: input.is_default == null ? existing.value.is_default : Boolean(input.is_default),
    cname_target: cnameTarget,
    updated_at: new Date().toISOString(),
  };
  if (useMemory()) {
    if (next.is_default) clearOtherDefaults(next.id);
    memorySaveDomain(next);
  } else {
    const supabase = await db();
    if (next.is_default) {
      await supabase.from('tracking_domains').update({ is_default: false }).eq('is_default', true).is('deleted_at', null).neq('id', id);
    }
    const { data, error } = await supabase
      .from('tracking_domains')
      .update({ label: next.label, is_default: next.is_default, cname_target: next.cname_target })
      .eq('id', id)
      .is('deleted_at', null)
      .select(SELECT_COLS)
      .maybeSingle();
    if (error || !data) return { ok: false, error: 'Failed to update tracking domain.', status: 500 };
    Object.assign(next, mapRow(data as Record<string, unknown>));
  }
  const auditError = await writeAudit(actorId, 'tracking_domain.update', id, auditChangeMetadata(
    { label: existing.value.label, is_default: existing.value.is_default, cname_target: existing.value.cname_target, hostname: existing.value.hostname },
    { label: next.label, is_default: next.is_default, cname_target: next.cname_target, hostname: next.hostname },
  ));
  if (auditError) return { ok: false, error: 'Tracking domain updated but audit log failed.', status: 500 };
  return { ok: true, value: next };
}

export async function disableTrackingDomain(id: string, actorId: string): Promise<ServiceResult<TrackingDomainRecord>> {
  const existing = await getTrackingDomain(id);
  if (!existing.ok) return existing;
  const status: TrackingDomainStatus = existing.value.status === 'disabled' ? 'pending_dns' : 'disabled';
  return saveStatus(existing.value, status, actorId, status === 'disabled' ? 'tracking_domain.disable' : 'tracking_domain.enable');
}

async function saveStatus(
  existing: TrackingDomainRecord,
  status: TrackingDomainStatus,
  actorId: string,
  action: string,
): Promise<ServiceResult<TrackingDomainRecord>> {
  const next = { ...existing, status, updated_at: new Date().toISOString() };
  if (useMemory()) memorySaveDomain(next);
  else {
    const supabase = await db();
    const { error } = await supabase.from('tracking_domains').update({ status }).eq('id', existing.id).is('deleted_at', null);
    if (error) return { ok: false, error: 'Failed to update tracking domain.', status: 500 };
  }
  const auditError = await writeAudit(actorId, action, existing.id, auditChangeMetadata(
    { hostname: existing.hostname, status: existing.status },
    { hostname: existing.hostname, status },
  ));
  if (auditError) return { ok: false, error: 'Tracking domain updated but audit log failed.', status: 500 };
  return { ok: true, value: next };
}

export async function verifyTrackingDomain(
  id: string,
  actorId: string,
  probes: DomainProbes = liveDomainProbes,
): Promise<ServiceResult<TrackingDomainRecord>> {
  const existing = await getTrackingDomain(id);
  if (!existing.ok) return existing;
  const hostname = validateTrackingHostname(existing.value.hostname);
  const [cnames, txtValues] = await Promise.all([
    probes.cname(existing.value.hostname),
    probes.txt(existing.value.hostname),
  ]);
  const tls = hostname.ok ? await probes.tls(existing.value.hostname) : { status: 'fail' as const, detail: hostname.error };
  const reachable = tls.status === 'pass'
    ? await probes.reachable(existing.value.hostname)
    : { status: 'skipped' as const, detail: 'Skipped until TLS succeeds.' };
  const cnameTarget = chooseCnameTarget({
    stored: existing.value.cname_target,
    observed: cnames,
    env: process.env,
  });
  const evaluated = evaluateDomainChecks({
    hostnameOk: hostname.ok,
    hostnameDetail: hostname.ok ? hostname.hostname : hostname.error,
    cnames,
    txtValues,
    cnameTarget,
    verificationToken: existing.value.verification_token,
    verificationName: trackingVerificationName(existing.value.hostname),
    tls,
    reachable,
  });
  const checked_at = new Date().toISOString();
  const report: DomainCheckReport = { ...evaluated, checked_at };
  const failed = report.steps.filter((step) => step.status !== 'pass').map((step) => step.label);
  let status = existing.value.status;
  if (existing.value.status !== 'disabled') {
    status = report.ready ? 'active' : 'pending_dns';
  }
  const next: TrackingDomainRecord = {
    ...existing.value,
    status,
    cname_target: cnameTarget || existing.value.cname_target,
    verified_at: report.ready ? checked_at : existing.value.verified_at,
    last_checked_at: checked_at,
    last_error: report.ready ? null : failed.join(', '),
    check_report: report,
    updated_at: checked_at,
  };
  if (useMemory()) memorySaveDomain(next);
  else {
    const supabase = await db();
    const { error } = await supabase
      .from('tracking_domains')
      .update({
        status: next.status,
        cname_target: next.cname_target,
        verified_at: next.verified_at,
        last_checked_at: next.last_checked_at,
        last_error: next.last_error,
        check_report: next.check_report,
      })
      .eq('id', id)
      .is('deleted_at', null);
    if (error) return { ok: false, error: 'Failed to save verification results.', status: 500 };
  }
  const auditError = await writeAudit(actorId, 'tracking_domain.verify', id, auditChangeMetadata(
    { hostname: existing.value.hostname, status: existing.value.status, last_error: existing.value.last_error },
    { hostname: next.hostname, status: next.status, last_error: next.last_error, ready: report.ready ? 'yes' : 'no' },
  ));
  if (auditError) return { ok: false, error: 'Verification ran but the audit log failed.', status: 500 };
  return { ok: true, value: next };
}

export async function trackingDomainInUse(id: string): Promise<boolean> {
  if (useMemory()) return memoryDomainInUse(id);
  const supabase = createServiceClient();
  const { count, error } = await supabase
    .from('campaigns')
    .select('id', { count: 'exact', head: true })
    .eq('tracking_domain_id', id)
    .is('deleted_at', null);
  if (error) return true;
  return (count ?? 0) > 0;
}

export function forgetTrackingDomain(id: string): boolean {
  return memoryDeleteDomain(id, new Date().toISOString());
}

function embedDomain(value: unknown): CampaignDomainBinding {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== 'object') return null;
  const record = row as Record<string, unknown>;
  if (record.deleted_at) return null;
  return {
    id: String(record.id),
    hostname: String(record.hostname),
    status: record.status as TrackingDomainStatus,
  };
}

/** Hostnames of tracking domains selected on campaigns. Disabled and deleted domains are omitted. */
export async function activeTrackingHostsByCampaign(campaignIds: readonly string[]): Promise<Record<string, string>> {
  const ids = [...new Set(campaignIds.filter(Boolean))];
  if (ids.length === 0) return {};
  const hosts: Record<string, string> = {};
  const usable = (domain: CampaignDomainBinding) =>
    domain && domain.status !== 'disabled' && domain.hostname ? domain.hostname : '';
  if (useMemory()) {
    for (const id of ids) {
      const host = usable(await campaignDomainBinding(id));
      if (host) hosts[id] = host;
    }
    return hosts;
  }
  try {
    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from('campaigns')
      .select('id, tracking_domains(hostname, status, deleted_at)')
      .in('id', ids)
      .is('deleted_at', null);
    if (error || !data) return {};
    for (const row of data) {
      const host = usable(embedDomain((row as { tracking_domains?: unknown }).tracking_domains));
      if (host) hosts[String((row as { id: string }).id)] = host;
    }
    return hosts;
  } catch {
    return {};
  }
}

export async function campaignDomainBinding(campaignId: string | null | undefined): Promise<CampaignDomainBinding> {
  if (!campaignId) return null;
  if (useMemory()) {
    const link = memoryCampaignLink(campaignId);
    if (!link) return null;
    const domain = memoryGetDomain(link.domainId);
    if (!domain) return null;
    return { id: domain.id, hostname: domain.hostname, status: domain.status };
  }
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from('campaigns')
    .select('tracking_domains(id, hostname, status, deleted_at)')
    .eq('id', campaignId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error || !data) return null;
  return embedDomain((data as { tracking_domains?: unknown }).tracking_domains);
}

export async function assignmentIsActive(affiliateId: string, campaignId: string): Promise<boolean> {
  if (useMemory()) return memoryAssignmentActive(affiliateId, campaignId);
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from('affiliate_campaigns')
    .select('id')
    .eq('affiliate_id', affiliateId)
    .eq('campaign_id', campaignId)
    .eq('status', 'active')
    .is('deleted_at', null)
    .maybeSingle();
  if (error) return false;
  return Boolean(data);
}

export async function gatePublicClick(input: {
  requestHost: string | null;
  campaignId: string | null;
  affiliateId: string | null;
}): Promise<{ ok: true; tracking_domain_id: string | null; hostname: string | null } | { ok: false; error: string; status: number }> {
  const domain = await campaignDomainBinding(input.campaignId);
  const decision = decideClickHost({
    requestHost: input.requestHost,
    appHosts: appHostsFromEnv(process.env),
    campaignDomain: domain,
  });
  if (!decision.ok) return { ok: false, error: decision.error, status: 404 };
  if (decision.tracking_domain_id) {
    if (!input.affiliateId || !input.campaignId) {
      return { ok: false, error: 'Affiliate assignment is required for this tracking domain.', status: 404 };
    }
    const assigned = await assignmentIsActive(input.affiliateId, input.campaignId);
    if (!assigned) return { ok: false, error: 'Affiliate is not assigned to this campaign.', status: 404 };
  }
  return { ok: true, tracking_domain_id: decision.tracking_domain_id, hostname: decision.hostname };
}

async function activeRotatorSlug(campaignId: string): Promise<string | null> {
  if (useMemory()) return memoryCampaignLink(campaignId)?.rotatorSlug ?? null;
  const supabase = createServiceClient();
  const { data: links, error } = await supabase.from('rotator_campaigns').select('rotator_id').eq('campaign_id', campaignId);
  if (error || !links?.length) return null;
  const ids = links.map((row) => String(row.rotator_id));
  const { data: rotators } = await supabase
    .from('rotators')
    .select('slug, status')
    .in('id', ids)
    .eq('status', 'active')
    .is('deleted_at', null)
    .limit(1);
  const slug = rotators?.[0]?.slug;
  return typeof slug === 'string' && slug ? slug : null;
}

/** Active campaign domain replaces any client-supplied tracking base. */
export async function lookupLockedTrackingBase(campaignId: string): Promise<string | null> {
  const domain = await campaignDomainBinding(campaignId);
  if (!domain || domain.status !== 'active') return null;
  const slug = await activeRotatorSlug(campaignId);
  return campaignTrackingBase(domain.hostname, slug);
}

export function bindCampaignDomainForTests(campaignId: string, domainId: string, rotatorSlug: string | null): void {
  memoryBindCampaign(campaignId, { domainId, rotatorSlug });
}
