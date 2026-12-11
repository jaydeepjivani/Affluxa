import {
  addAffiliateClicks,
  aggregateAffiliateMetrics,
  assertAggregateOnly,
  isAffiliateSubidField,
  buildAffiliateCampaignLink,
  buildAffiliateRotatorLink,
  canAccessInvoiceDocument,
  canAffiliateUploadInvoice,
  effectiveWhatsAppOptIn,
  invoiceStatusAfterUpload,
  isAffiliateMetricPeriod,
  redactPostbackConfig,
  toAffiliateNotificationView,
  toAffiliateSafeCompany,
  validateAffiliateInvoiceUpload,
  validateAffiliateNotificationWrite,
  validateAffiliateProfileUpdate,
  validatePasswordChange,
  validatePostbackConfigWrite,
  type AffiliateDashboardAggregates,
  type AffiliateMetricClickInput,
  type AffiliateInvoiceSummary,
  type AffiliateMetricPeriod,
  type AffiliateNotificationDeliverySummary,
  type AffiliateNotificationSettings,
  type AffiliateOwnLinks,
  type AffiliateProfileView,
  type PostbackConfig,
  type PostbackLog,
  getRotatorMemoryStore,
} from '@affluxa/shared';
import {
  PORTAL_POSTBACK_EVENT,
  PORTAL_POSTBACK_LEAD_STATUS,
} from '@/lib/affiliate-portal/postbacks-view';
import { loadDashboardFromDatabase } from './dashboard-source';
import { affiliatePerformanceClicks } from '@/lib/tracking-domains/click-stats';
import { activeTrackingHostsByCampaign } from '@/lib/tracking-domains/domain-service';
import { applyCampaignTrackingHosts, assembleAffiliateOwnLinks, resolveAffiliateLinkOrigin, shouldLoadLiveAffiliateLinks } from './own-links';
import {
  syncPortalInvoices,
  toInvoiceSummary,
} from '@/lib/finance/finance-service';
import { getFinanceRuntimeStore } from '@/lib/finance/runtime-store';
import {
  createPostbackConfig,
  listPostbackConfigs,
  listPostbackLogs,
  updatePostbackConfig,
} from '@/lib/postbacks/postback-service';
import {
  generateTrackingLink,
  listTrackingLinks,
} from '@/lib/tracking/tracking-link-service';
import { getAffiliatePortalStore } from './portal-runtime-store';

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

function ensureOwnAffiliate(
  sessionAffiliateId: string,
  resourceAffiliateId: string,
): ServiceResult<true> {
  if (sessionAffiliateId !== resourceAffiliateId) {
    return { ok: false, error: 'FORBIDDEN', status: 403 };
  }
  return { ok: true, value: true };
}

function hasActiveAssignment(
  sessionAffiliateId: string,
  campaignId: string,
): boolean {
  const store = getAffiliatePortalStore();
  return store.assignments.some(
    (row) =>
      row.affiliate_id === sessionAffiliateId &&
      row.campaign_id === campaignId &&
      row.status === 'active',
  );
}

export async function getAffiliateDashboard(
  sessionAffiliateId: string,
  periodRaw: string | null,
  subidRaw?: string | null,
): Promise<ServiceResult<AffiliateDashboardAggregates>> {
  const period: AffiliateMetricPeriod = isAffiliateMetricPeriod(periodRaw)
    ? periodRaw
    : 'daily';
  const subid = isAffiliateSubidField(subidRaw) ? subidRaw : 'subid2';
  const store = getAffiliatePortalStore();
  const fromTables = () =>
    loadDashboardFromDatabase({
      affiliateId: sessionAffiliateId,
      period,
      timezone: store.timezone,
      currency: store.currency,
      subid,
    });

  // Prefer SECURITY DEFINER RPC when live Supabase is configured.
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const { createClient } = await import('@/lib/supabase/server');
      const supabase = await createClient();
      const { data, error } = await supabase.rpc('affiliate_dashboard_aggregates', {
        p_period: period,
        p_timezone: store.timezone,
        p_subid: subid,
      });
      if (error) {
        const live = await fromTables();
        if (live) {
          const privacy = assertAggregateOnly(live as unknown as Record<string, unknown>);
          if (!privacy.ok) return { ok: false, error: privacy.error, status: 500 };
          return { ok: true, value: live };
        }
        return { ok: false, error: 'Dashboard totals are temporarily unavailable.', status: 503 };
      }
      if (data) {
        const privacy = assertAggregateOnly(data as Record<string, unknown>);
        if (!privacy.ok) {
          return { ok: false, error: privacy.error, status: 500 };
        }
        const value = data as AffiliateDashboardAggregates;
        if (typeof value.clicks === 'number') {
          return { ok: true, value };
        }
        const live = await affiliatePerformanceClicks(sessionAffiliateId, {
          start: value.period_start,
          end: value.period_end,
        });
        const withClicks = live
          ? addAffiliateClicks(value, live.clicks, { subidField: subid, landingPageUrls: live.landingPageUrls })
          : { ...value, clicks: 0 };
        return { ok: true, value: withClicks };
      }
    } catch {
      // No request session in local/CI. Try the service-role read, then memory.
      const live = await fromTables();
      if (live) {
        const privacy = assertAggregateOnly(live as unknown as Record<string, unknown>);
        if (privacy.ok) return { ok: true, value: live };
      }
    }
  }

  const aggregates = aggregateAffiliateMetrics({
    affiliate_id: sessionAffiliateId,
    period,
    timezone: store.timezone,
    currency: store.currency,
    leads: store.leads,
    clicks: memoryClicks(sessionAffiliateId),
    subidField: subid,
  });
  const privacy = assertAggregateOnly(
    aggregates as unknown as Record<string, unknown>,
  );
  if (!privacy.ok) {
    return { ok: false, error: privacy.error, status: 500 };
  }
  return { ok: true, value: aggregates };
}

function memoryClicks(affiliateId: string): AffiliateMetricClickInput[] {
  return getRotatorMemoryStore().clicks.filter((click) => click.affiliate_id === affiliateId);
}

async function loadLiveAffiliateOwnLinks(sessionAffiliateId: string): Promise<AffiliateOwnLinks | null> {
  try {
    const { createClient } = await import('@/lib/supabase/server');
    const supabase = await createClient();
    const [campaignsResult, rotatorsResult, companyResult] = await Promise.all([
      supabase.from('campaigns').select('id, name, status, short_code, tracking_domains(hostname, status, deleted_at)'),
      supabase.rpc('list_affiliate_rotator_links'),
      supabase.from('affiliate_companies').select('short_code').eq('id', sessionAffiliateId).maybeSingle(),
    ]);
    if (rotatorsResult.error && campaignsResult.error) return null;
    const campaignRows = campaignsResult.error
      ? ((await supabase.from('campaigns').select('id, name, status')).data ?? [])
      : (campaignsResult.data ?? []);
    const campaigns = (campaignRows as Array<{
          id: string;
          name: string;
          status: string;
          short_code?: string | null;
          tracking_domains?: { hostname?: string; status?: string; deleted_at?: string | null } | { hostname?: string; status?: string; deleted_at?: string | null }[] | null;
        }>);
    const rotators = ((rotatorsResult.data ?? []) as Array<Record<string, unknown>>)
      .filter((row) => String(row.status ?? '') === 'active')
      .map((row) => ({
        id: String(row.id),
        name: String(row.name ?? ''),
        slug: String(row.slug ?? ''),
        campaign_id: String(row.campaign_id ?? ''),
        short_code: row.short_code == null ? null : String(row.short_code),
      }))
      .filter((row) => row.campaign_id);
    const mapped = campaigns.map((row) => {
      const domain = Array.isArray(row.tracking_domains) ? row.tracking_domains[0] : row.tracking_domains;
      const tracking_host = domain && domain.status !== 'disabled' && !domain.deleted_at ? String(domain.hostname ?? '') : '';
      return {
        id: String(row.id),
        name: String(row.name ?? ''),
        status: String(row.status ?? ''),
        tracking_host: tracking_host || null,
        short_code: row.short_code == null ? null : String(row.short_code),
      };
    });
    const hosts = await activeTrackingHostsByCampaign(mapped.map((row) => row.id)).catch(() => ({}));
    const affiliateCode = companyResult.error ? null : (companyResult.data?.short_code ?? null);
    return assembleAffiliateOwnLinks({
      origin: await resolveAffiliateLinkOrigin(),
      affiliateId: sessionAffiliateId,
      affiliateCode: affiliateCode == null ? null : String(affiliateCode),
      campaigns: applyCampaignTrackingHosts(mapped, hosts),
      rotators,
    });
  } catch {
    return null;
  }
}

export async function listAffiliateOwnLinks(
  sessionAffiliateId: string,
): Promise<ServiceResult<AffiliateOwnLinks>> {
  if (shouldLoadLiveAffiliateLinks()) {
    const live = await loadLiveAffiliateOwnLinks(sessionAffiliateId);
    if (live) return { ok: true, value: live };
  }

  const store = getAffiliatePortalStore();
  const activeAssignments = store.assignments.filter(
    (row) =>
      row.affiliate_id === sessionAffiliateId && row.status === 'active',
  );

  const campaigns = [];
  for (const assignment of activeAssignments) {
    const campaign = store.campaigns.get(assignment.campaign_id);
    if (!campaign || campaign.status !== 'active') continue;
    const base_url =
      campaign.tracking_base_url ??
      `${store.publicBaseUrl}/t/${campaign.id}`;
    const built = buildAffiliateCampaignLink({
      base_url,
      session_affiliate_id: sessionAffiliateId,
      campaign_id: campaign.id,
      campaign_name: campaign.name,
      campaign_status: campaign.status,
    });
    if (built.ok) campaigns.push(built.value);
  }

  const rotators = [];
  for (const rotator of store.rotators) {
    if (rotator.status !== 'active') continue;
    for (const campaignId of rotator.campaign_ids) {
      const assigned = activeAssignments.some(
        (row) => row.campaign_id === campaignId,
      );
      if (!assigned) continue;
      const campaign = store.campaigns.get(campaignId);
      if (!campaign) continue;
      const built = buildAffiliateRotatorLink({
        public_base_url: store.publicBaseUrl,
        session_affiliate_id: sessionAffiliateId,
        rotator_id: rotator.id,
        rotator_name: rotator.name,
        rotator_slug: rotator.slug,
        campaign_id: campaign.id,
        campaign_name: campaign.name,
      });
      if (built.ok) rotators.push(built.value);
    }
  }

  return { ok: true, value: { campaigns, rotators } };
}

export async function generateAffiliateTrackingLink(
  sessionAffiliateId: string,
  actorId: string,
  input: unknown,
): Promise<ServiceResult<unknown>> {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Payload must be an object.', status: 400 };
  }
  const data = input as Record<string, unknown>;
  const campaign_id = String(data.campaign_id ?? '').trim();
  const store = getAffiliatePortalStore();
  if (!hasActiveAssignment(sessionAffiliateId, campaign_id)) {
    return {
      ok: false,
      error: 'Campaign is not actively assigned to this affiliate.',
      status: 403,
    };
  }

  const campaign = store.campaigns.get(campaign_id);
  // F9: ignore client base_url; only campaign/system allowlisted bases.
  const base_url =
    campaign?.tracking_base_url ||
    `${store.publicBaseUrl}/t/${campaign_id}`;

  return generateTrackingLink(
    {
      ...data,
      base_url,
      affiliate_id: sessionAffiliateId,
      campaign_id,
    },
    actorId,
  );
}

export async function listAffiliateTrackingLinks(
  sessionAffiliateId: string,
): Promise<ServiceResult<unknown>> {
  return listTrackingLinks({ affiliate_id: sessionAffiliateId });
}

export async function listAffiliatePostbacks(
  sessionAffiliateId: string,
): Promise<ServiceResult<PostbackConfig[]>> {
  const result = await listPostbackConfigs({
    affiliate_id: sessionAffiliateId,
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: result.value.map((row) => redactPostbackConfig(row)),
  };
}

/**
 * Partner creates and edits always store lead.accepted + sold.
 * A pause/resume patch sends only status, and leaves the saved event alone.
 */
function lockPortalPostbackEvents(input: object, options?: { keepStatusOnly?: boolean }): object {
  if (options?.keepStatusOnly) {
    const keys = Object.keys(input).filter((key) => key !== 'affiliate_id');
    if (keys.length === 1 && keys[0] === 'status') return input;
  }
  return {
    ...input,
    fire_on: [PORTAL_POSTBACK_EVENT],
    fire_on_status: [PORTAL_POSTBACK_LEAD_STATUS],
  };
}

export async function createAffiliatePostback(
  sessionAffiliateId: string,
  actorId: string,
  input: unknown,
): Promise<ServiceResult<PostbackConfig>> {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Payload must be an object.', status: 400 };
  }
  const data = {
    ...lockPortalPostbackEvents(input as object),
    affiliate_id: sessionAffiliateId,
  };
  const parsed = validatePostbackConfigWrite(data);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };
  if (parsed.value.affiliate_id !== sessionAffiliateId) {
    return { ok: false, error: 'FORBIDDEN', status: 403 };
  }
  // F4: campaign_id must be null or an active assignment.
  if (
    parsed.value.campaign_id &&
    !hasActiveAssignment(sessionAffiliateId, parsed.value.campaign_id)
  ) {
    return {
      ok: false,
      error: 'campaign_id must be an active assignment for this affiliate.',
      status: 403,
    };
  }
  const created = await createPostbackConfig(parsed.value, actorId);
  if (!created.ok) return created;
  return { ok: true, value: redactPostbackConfig(created.value) };
}

export async function updateAffiliatePostback(
  sessionAffiliateId: string,
  actorId: string,
  postbackId: string,
  input: unknown,
): Promise<ServiceResult<PostbackConfig>> {
  const existing = await listPostbackConfigs({
    affiliate_id: sessionAffiliateId,
  });
  if (!existing.ok) return existing;
  const current = existing.value.find((row) => row.id === postbackId);
  if (!current) {
    return { ok: false, error: 'Postback not found.', status: 404 };
  }
  const ownership = ensureOwnAffiliate(sessionAffiliateId, current.affiliate_id);
  if (!ownership.ok) return ownership;

  if (input && typeof input === 'object' && 'campaign_id' in input) {
    const campaignId = (input as { campaign_id?: unknown }).campaign_id;
    const normalized =
      campaignId == null || campaignId === ''
        ? null
        : String(campaignId).trim();
    if (normalized && !hasActiveAssignment(sessionAffiliateId, normalized)) {
      return {
        ok: false,
        error: 'campaign_id must be an active assignment for this affiliate.',
        status: 403,
      };
    }
  }

  const updated = await updatePostbackConfig(
    postbackId,
    {
      ...lockPortalPostbackEvents(input as object, { keepStatusOnly: true }),
      affiliate_id: sessionAffiliateId,
    },
    actorId,
  );
  if (!updated.ok) return updated;
  return { ok: true, value: redactPostbackConfig(updated.value) };
}

export async function listAffiliatePostbackLogs(
  sessionAffiliateId: string,
): Promise<ServiceResult<PostbackLog[]>> {
  const result = await listPostbackLogs({ affiliate_id: sessionAffiliateId });
  if (!result.ok) return result;
  return {
    ok: true,
    value: result.value.filter(
      (row) => row.affiliate_id === sessionAffiliateId,
    ),
  };
}

export async function getAffiliateNotificationSettings(
  sessionAffiliateId: string,
): Promise<
  ServiceResult<
    AffiliateNotificationSettings & { effective_opt_in: boolean }
  >
> {
  const store = getAffiliatePortalStore();
  const existing = store.notificationSettings.get(sessionAffiliateId);
  const settings: AffiliateNotificationSettings = existing ?? {
    affiliate_id: sessionAffiliateId,
    whatsapp_enabled: false,
    whatsapp_number: null,
    verification_status: 'unverified',
    admin_suspended: false,
    updated_at: new Date().toISOString(),
  };
  return { ok: true, value: toAffiliateNotificationView(settings) };
}

export async function updateAffiliateNotificationSettings(
  sessionAffiliateId: string,
  input: unknown,
): Promise<
  ServiceResult<
    AffiliateNotificationSettings & { effective_opt_in: boolean }
  >
> {
  const parsed = validateAffiliateNotificationWrite(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  const store = getAffiliatePortalStore();
  const current = store.notificationSettings.get(sessionAffiliateId) ?? {
    affiliate_id: sessionAffiliateId,
    whatsapp_enabled: false,
    whatsapp_number: null,
    verification_status: 'unverified' as const,
    admin_suspended: false,
    updated_at: new Date().toISOString(),
  };

  const next: AffiliateNotificationSettings = {
    ...current,
    whatsapp_enabled: parsed.value.whatsapp_enabled,
    whatsapp_number: parsed.value.whatsapp_number,
    admin_suspended: current.admin_suspended,
    verification_status: current.verification_status,
    updated_at: new Date().toISOString(),
  };
  store.notificationSettings.set(sessionAffiliateId, next);

  return {
    ok: true,
    value: {
      ...toAffiliateNotificationView(next),
      effective_opt_in: effectiveWhatsAppOptIn(next),
    },
  };
}

export async function listAffiliateNotificationDeliveries(
  sessionAffiliateId: string,
): Promise<ServiceResult<AffiliateNotificationDeliverySummary[]>> {
  const store = getAffiliatePortalStore();
  // F8: filter by affiliate_id, never UUID prefix.
  const rows = store.notificationDeliveries.filter(
    (row) => row.affiliate_id === sessionAffiliateId,
  );
  return { ok: true, value: rows };
}

export async function listAffiliateInvoices(
  sessionAffiliateId: string,
): Promise<ServiceResult<AffiliateInvoiceSummary[]>> {
  // Prefer M07 finance store; fall back to portal stub rows (M05 compatibility).
  const finance = getFinanceRuntimeStore();
  const financeRows = finance.listInvoices({ affiliate_id: sessionAffiliateId });
  if (financeRows.length > 0) {
    syncPortalInvoices();
    return { ok: true, value: financeRows.map(toInvoiceSummary) };
  }

  const store = getAffiliatePortalStore();
  return {
    ok: true,
    value: store.invoices.filter(
      (row) => row.affiliate_id === sessionAffiliateId,
    ),
  };
}

export async function uploadAffiliateInvoiceDocument(
  sessionAffiliateId: string,
  actorId: string,
  input: unknown,
): Promise<ServiceResult<{ storage_path: string; invoice_id: string }>> {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Payload must be an object.', status: 400 };
  }
  const invoiceId = String((input as Record<string, unknown>).invoice_id ?? '');

  // M07 finance path when the invoice was generated into the finance store.
  const finance = getFinanceRuntimeStore();
  const financeInvoice = finance.getInvoice(invoiceId);
  if (financeInvoice) {
    const result = finance.uploadDocument(sessionAffiliateId, actorId, input);
    if (!result.ok) {
      return { ok: false, error: result.error, status: result.status };
    }
    syncPortalInvoices();
    return {
      ok: true,
      value: {
        storage_path: result.value.storage_path,
        invoice_id: invoiceId,
      },
    };
  }

  const store = getAffiliatePortalStore();
  const invoice = store.invoices.find((row) => row.id === invoiceId);
  if (!invoice) {
    return { ok: false, error: 'Invoice not found.', status: 404 };
  }
  if (
    !canAccessInvoiceDocument({
      actor_affiliate_id: sessionAffiliateId,
      is_admin: false,
      invoice_affiliate_id: invoice.affiliate_id,
    })
  ) {
    return { ok: false, error: 'FORBIDDEN', status: 403 };
  }

  if (!canAffiliateUploadInvoice(invoice.invoice_status)) {
    return {
      ok: false,
      error: `Cannot upload for invoice status ${invoice.invoice_status}.`,
      status: 409,
    };
  }

  const parsed = validateAffiliateInvoiceUpload(
    input,
    sessionAffiliateId,
    invoice.affiliate_id,
  );
  if (!parsed.ok) {
    return {
      ok: false,
      error: parsed.error,
      status: parsed.error === 'FORBIDDEN' ? 403 : 400,
    };
  }

  let nextStatus;
  try {
    nextStatus = invoiceStatusAfterUpload(invoice.invoice_status);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Upload not allowed.',
      status: 409,
    };
  }

  const storage_path = `invoices/${sessionAffiliateId}/${invoice.id}/${parsed.value.filename}`;
  invoice.has_document = true;
  invoice.invoice_status = nextStatus;
  invoice.rejection_reason = null;
  invoice.updated_at = new Date().toISOString();
  void actorId;
  return { ok: true, value: { storage_path, invoice_id: invoice.id } };
}

export async function getAffiliateProfile(
  session: {
    id: string;
    email: string | null;
    display_name: string | null;
    affiliate_id: string;
    is_active: boolean;
  },
): Promise<ServiceResult<AffiliateProfileView>> {
  const store = getAffiliatePortalStore();
  const company = store.companies.get(session.affiliate_id);
  if (!company) {
    return { ok: false, error: 'Company profile required.', status: 404 };
  }
  const safe = toAffiliateSafeCompany({ ...company, internal_notes: 'secret' });
  return {
    ok: true,
    value: {
      user_id: session.id,
      email: session.email,
      display_name: session.display_name,
      role: 'affiliate',
      is_active: session.is_active,
      company: {
        id: safe.id,
        name: safe.name,
        legal_name: safe.legal_name,
        company_email: safe.company_email,
        company_address: safe.company_address,
        status: safe.status,
      },
      editable: ['display_name'],
      read_only: [
        'email',
        'company.name',
        'company.legal_name',
        'company.company_email',
        'company.company_address',
        'company.status',
        'role',
      ],
    },
  };
}

export async function updateAffiliateProfile(
  session: {
    id: string;
    email: string | null;
    display_name: string | null;
    affiliate_id: string;
    is_active: boolean;
  },
  input: unknown,
): Promise<ServiceResult<AffiliateProfileView>> {
  const parsed = validateAffiliateProfileUpdate(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  const store = getAffiliatePortalStore();
  const profile = store.profiles.get(session.id);
  if (profile) {
    profile.display_name = parsed.value.display_name;
  }

  return getAffiliateProfile({
    ...session,
    display_name: parsed.value.display_name,
  });
}

/**
 * F5: Password changes require live Supabase Auth. Never report success
 * without provider confirmation.
 */
function emailFromClaims(claims: { email?: unknown } | null | undefined): string {
  return typeof claims?.email === 'string' ? claims.email : '';
}

export async function changeAffiliatePassword(
  input: unknown,
): Promise<ServiceResult<{ ok: true }>> {
  const parsed = validatePasswordChange(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return {
      ok: false,
      error:
        'PASSWORD_CHANGE_UNAVAILABLE: Supabase Auth is not configured in this environment.',
      status: 503,
    };
  }

  try {
    const { createClient } = await import('@/lib/supabase/server');
    const supabase = await createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: emailFromClaims((await supabase.auth.getClaims()).data?.claims),
      password: parsed.value.current_password,
    });
    if (signInError) {
      return { ok: false, error: 'current_password is incorrect.', status: 403 };
    }
    const { error } = await supabase.auth.updateUser({
      password: parsed.value.new_password,
    });
    if (error) {
      return { ok: false, error: error.message, status: 400 };
    }
    return { ok: true, value: { ok: true } };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'PASSWORD_CHANGE_FAILED',
      status: 503,
    };
  }
}
