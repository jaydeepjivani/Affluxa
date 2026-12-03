import { randomBytes, randomUUID } from 'node:crypto';
import type { DomainCheckReport, TrackingDomainStatus } from '@affluxa/shared';

export type TrackingDomainRecord = {
  id: string;
  hostname: string;
  label: string;
  status: TrackingDomainStatus;
  verification_token: string;
  cname_target: string;
  is_default: boolean;
  verified_at: string | null;
  last_checked_at: string | null;
  last_error: string | null;
  check_report: DomainCheckReport | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type CampaignDomainLink = {
  domainId: string;
  rotatorSlug: string | null;
};

type MemoryState = {
  domains: TrackingDomainRecord[];
  campaigns: Map<string, CampaignDomainLink>;
  assignments: { affiliate_id: string; campaign_id: string; status: 'active' | 'inactive' }[];
};

const state: MemoryState = {
  domains: [],
  campaigns: new Map(),
  assignments: [],
};

export function resetTrackingDomainMemory(): void {
  state.domains = [];
  state.campaigns = new Map();
  state.assignments = [];
}

export function memoryDomains(): TrackingDomainRecord[] {
  return state.domains.filter((row) => !row.deleted_at);
}

export function memoryGetDomain(id: string): TrackingDomainRecord | null {
  return state.domains.find((row) => row.id === id && !row.deleted_at) ?? null;
}

export function memoryGetDomainByHost(hostname: string): TrackingDomainRecord | null {
  return state.domains.find((row) => row.hostname === hostname && !row.deleted_at) ?? null;
}

export function memorySaveDomain(row: TrackingDomainRecord): TrackingDomainRecord {
  const index = state.domains.findIndex((item) => item.id === row.id);
  if (index >= 0) state.domains[index] = row;
  else state.domains.unshift(row);
  return row;
}

export function memoryDeleteDomain(id: string, deletedAt: string): boolean {
  const row = state.domains.find((item) => item.id === id && !item.deleted_at);
  if (!row) return false;
  row.deleted_at = deletedAt;
  row.updated_at = deletedAt;
  return true;
}

export function memoryCampaignLink(campaignId: string): CampaignDomainLink | null {
  return state.campaigns.get(campaignId) ?? null;
}

export function memoryBindCampaign(campaignId: string, link: CampaignDomainLink | null): void {
  if (!link) state.campaigns.delete(campaignId);
  else state.campaigns.set(campaignId, link);
}

export function memoryDomainInUse(domainId: string): boolean {
  for (const link of state.campaigns.values()) {
    if (link.domainId === domainId) return true;
  }
  return false;
}

export function memorySetAssignment(affiliateId: string, campaignId: string, status: 'active' | 'inactive'): void {
  const index = state.assignments.findIndex(
    (row) => row.affiliate_id === affiliateId && row.campaign_id === campaignId,
  );
  const row = { affiliate_id: affiliateId, campaign_id: campaignId, status };
  if (index >= 0) state.assignments[index] = row;
  else state.assignments.push(row);
}

export function memoryAssignmentActive(affiliateId: string, campaignId: string): boolean {
  return state.assignments.some(
    (row) => row.affiliate_id === affiliateId && row.campaign_id === campaignId && row.status === 'active',
  );
}

export function newVerificationToken(): string {
  return `afx_${randomBytes(12).toString('hex')}`;
}

export function newDomainId(): string {
  return randomUUID();
}
