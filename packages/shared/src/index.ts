/** Shared foundation types for Affluxa (M01.2+). */

export const APP_ROLES = ['super_admin', 'admin', 'employee', 'affiliate'] as const;
export type AppRole = (typeof APP_ROLES)[number];

export const AFFILIATE_COMPANY_STATUSES = ['active', 'suspended', 'inactive'] as const;
export type AffiliateCompanyStatus = (typeof AFFILIATE_COMPANY_STATUSES)[number];

export type AffiliateCompany = {
  id: string;
  name: string;
  legal_name: string | null;
  company_email: string | null;
  company_address: string | null;
  primary_contact_name?: string | null;
  status: AffiliateCompanyStatus;
  external_affiliate_id: string | null;
  /** 9-digit public code used in tracking links. */
  short_code?: string | null;
  created_at: string;
  updated_at: string;
};

export type Profile = {
  id: string;
  role: AppRole;
  affiliate_id: string | null;
  display_name: string | null;
  company_name?: string | null;
  email: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export function isAdminRole(role: AppRole): boolean {
  return role === 'admin' || role === 'super_admin';
}

/** Admin console identities. Affiliates stay on the partner portal. */
export function isStaffRole(role: AppRole): boolean {
  return role === 'admin' || role === 'super_admin' || role === 'employee';
}

export * from './permissions';
export * from './system-settings';
export * from './branding';
export * from './host-brands';
export * from './affiliates';
export * from './campaigns';
export * from './landing-pages';
export * from './affiliate-campaigns';
export * from './campaign-parameters';
export * from './pagination';
export * from './lead-projection';
export * from './lead-admin';
export * from './short-codes';
export * from './tracking-links';
export * from './tracking-domains';
export * from './postbacks';
export * from './integration-auth';
export * from './integration-payload';
export * from './integration-mapping';
export * from './integration-redaction';
export * from './integrations';
export * from './integration-ingest';
export * from './integration-memory-store';
export * from './rotators';
export * from './rotator-macros';
export * from './rotator-selection';
export * from './rotator-caps';
export * from './rotator-analytics';
export * from './rotator-store';
export * from './landing-url';
export * from './affiliate-metrics';
export * from './affiliate-portal';
export * from './affiliate-notifications';
export * from './affiliate-invoices';
export * from './affiliate-profile';
export * from './finance';
export * from './finance-store';
export * from './reporting-metrics';
export * from './platform-analytics';
export * from './report-exports';
export * from './audit-redaction';
export * from './audit-change';
export * from './whatsapp-macros';
export * from './whatsapp-settings';
export * from './whatsapp-templates';
export * from './whatsapp-rules';
export * from './whatsapp-queue';
export * from './whatsapp-green-api';
export * from './whatsapp-store';

