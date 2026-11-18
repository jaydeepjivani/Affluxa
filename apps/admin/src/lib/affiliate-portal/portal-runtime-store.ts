import type {
  AffiliateInvoiceSummary,
  AffiliateNotificationDeliverySummary,
  AffiliateNotificationSettings,
  AffiliateCampaignRecord,
  LeadProjection,
  PostbackConfig,
  PostbackLog,
} from '@affluxa/shared';

export type PortalCampaignMeta = {
  id: string;
  name: string;
  status: string;
  tracking_base_url: string | null;
};

export type PortalRotatorMeta = {
  id: string;
  name: string;
  slug: string;
  status: string;
  campaign_ids: string[];
};

export type PortalCompany = {
  id: string;
  name: string;
  legal_name: string | null;
  company_email: string | null;
  company_address: string | null;
  status: string;
};

export type PortalProfile = {
  id: string;
  email: string | null;
  display_name: string | null;
  role: 'affiliate';
  affiliate_id: string;
  is_active: boolean;
};

export type AffiliatePortalRuntimeStore = {
  companies: Map<string, PortalCompany>;
  profiles: Map<string, PortalProfile>;
  assignments: AffiliateCampaignRecord[];
  campaigns: Map<string, PortalCampaignMeta>;
  rotators: PortalRotatorMeta[];
  leads: LeadProjection[];
  notificationSettings: Map<string, AffiliateNotificationSettings>;
  notificationDeliveries: AffiliateNotificationDeliverySummary[];
  invoices: AffiliateInvoiceSummary[];
  timezone: string;
  currency: string;
  publicBaseUrl: string;
};

declare global {
  // eslint-disable-next-line no-var
  var __affluxaAffiliatePortalStore: AffiliatePortalRuntimeStore | undefined;
}

function emptyStore(): AffiliatePortalRuntimeStore {
  return {
    companies: new Map(),
    profiles: new Map(),
    assignments: [],
    campaigns: new Map(),
    rotators: [],
    leads: [],
    notificationSettings: new Map(),
    notificationDeliveries: [],
    invoices: [],
    timezone: 'UTC',
    currency: 'USD',
    publicBaseUrl: 'https://go.affluxa.local',
  };
}

export function getAffiliatePortalStore(): AffiliatePortalRuntimeStore {
  if (!globalThis.__affluxaAffiliatePortalStore) {
    globalThis.__affluxaAffiliatePortalStore = emptyStore();
  }
  return globalThis.__affluxaAffiliatePortalStore;
}

export function resetAffiliatePortalStoreForTests(): void {
  globalThis.__affluxaAffiliatePortalStore = emptyStore();
}

/** Seed helper for unit tests / local CI without Supabase. */
export function seedAffiliatePortalStore(
  partial: Partial<AffiliatePortalRuntimeStore>,
): AffiliatePortalRuntimeStore {
  const store = getAffiliatePortalStore();
  if (partial.companies) store.companies = partial.companies;
  if (partial.profiles) store.profiles = partial.profiles;
  if (partial.assignments) store.assignments = partial.assignments;
  if (partial.campaigns) store.campaigns = partial.campaigns;
  if (partial.rotators) store.rotators = partial.rotators;
  if (partial.leads) store.leads = partial.leads;
  if (partial.notificationSettings) {
    store.notificationSettings = partial.notificationSettings;
  }
  if (partial.notificationDeliveries) {
    store.notificationDeliveries = partial.notificationDeliveries;
  }
  if (partial.invoices) store.invoices = partial.invoices;
  if (partial.timezone) store.timezone = partial.timezone;
  if (partial.currency) store.currency = partial.currency;
  if (partial.publicBaseUrl) store.publicBaseUrl = partial.publicBaseUrl;
  return store;
}

// Re-export shared postback stores accessors for affiliate-scoped wrappers.
export type { PostbackConfig, PostbackLog };
