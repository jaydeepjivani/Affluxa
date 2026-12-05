import { auditChangeMetadata, roleHasPermission, type Permission } from '@affluxa/shared';
import { getRotatorMemoryStore } from '@affluxa/shared';
import { appendAuditLog } from '@/lib/audit/audit-service';
import { syncPortalInvoices } from '@/lib/finance/finance-service';
import { getAffiliatePortalStore } from '@/lib/affiliate-portal/portal-runtime-store';
import { getFinanceRuntimeStore } from '@/lib/finance/runtime-store';
import {
  getAdminKeyRegistry,
  getRuntimeIntegrationStore,
} from '@/lib/integration/runtime-store';
import {
  getPostbackConfigStore,
  getPostbackLogs,
  getTrackingLinkStore,
} from '@/lib/leads/lead-runtime-store';
import { createClient } from '@/lib/supabase/server';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { createServiceClient } from '@/lib/supabase/service';
import { forgetTrackingDomain, trackingDomainInUse } from '@/lib/tracking-domains/domain-service';
import { getWhatsAppRuntimeStore } from '@/lib/whatsapp/runtime-store';
import type { SessionProfile } from '@/lib/auth/session';

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

export type DeletableResource = {
  key: string;
  /** Noun used in the confirm and success alerts. */
  label: string;
  table: string;
  permission: Permission;
  /** Affiliate portal permission. When set, the row's owner column must match the session. */
  selfPermission?: Permission;
  ownerColumn?: string;
  action: string;
  resourceType: string;
  listHref: string;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const DELETABLE_RESOURCES: readonly DeletableResource[] = [
  { key: 'affiliates', label: 'partner', table: 'affiliate_companies', permission: 'affiliates.manage', action: 'affiliate.delete', resourceType: 'affiliate_company', listHref: '/affiliates' },
  { key: 'affiliate-users', label: 'partner user', table: 'profiles', permission: 'affiliates.manage', action: 'affiliate_user.delete', resourceType: 'profile', listHref: '/affiliates' },
  { key: 'campaigns', label: 'campaign', table: 'campaigns', permission: 'campaigns.manage', action: 'campaign.delete', resourceType: 'campaign', listHref: '/campaigns' },
  { key: 'assignments', label: 'assignment', table: 'affiliate_campaigns', permission: 'campaigns.manage', action: 'assignment.delete', resourceType: 'affiliate_campaign', listHref: '/assignments' },
  { key: 'landing-pages', label: 'landing page', table: 'landing_pages', permission: 'campaigns.manage', action: 'landing_page.delete', resourceType: 'landing_page', listHref: '/landing-pages' },
  { key: 'parameter-profiles', label: 'parameter profile', table: 'campaign_parameter_profiles', permission: 'campaigns.manage', action: 'parameter_profile.delete', resourceType: 'campaign_parameter_profile', listHref: '/campaign-parameters' },
  { key: 'parameter-mappings', label: 'parameter mapping', table: 'campaign_parameter_mappings', permission: 'campaigns.manage', action: 'parameter_mapping.delete', resourceType: 'campaign_parameter_mapping', listHref: '/campaign-parameters' },
  { key: 'leads', label: 'lead', table: 'leads', permission: 'leads.manage', action: 'lead.delete', resourceType: 'lead', listHref: '/leads' },
  { key: 'rotators', label: 'rotator', table: 'rotators', permission: 'rotators.manage', action: 'rotator.delete', resourceType: 'rotator', listHref: '/rotators' },
  { key: 'rotator-destinations', label: 'rotator destination', table: 'rotator_destinations', permission: 'rotators.manage', action: 'rotator_destination.delete', resourceType: 'rotator_destination', listHref: '/rotators' },
  { key: 'tracking-links', label: 'tracking link', table: 'tracking_link_generations', permission: 'leads.manage', selfPermission: 'affiliate.links.generate', ownerColumn: 'affiliate_id', action: 'tracking_link.delete', resourceType: 'tracking_link', listHref: '/tracking-links' },
  { key: 'tracking-domains', label: 'tracking domain', table: 'tracking_domains', permission: 'campaigns.manage', action: 'tracking_domain.delete', resourceType: 'tracking_domain', listHref: '/tracking-domains' },
  { key: 'postbacks', label: 'postback', table: 'postback_configs', permission: 'leads.manage', selfPermission: 'affiliate.postbacks.manage_self', ownerColumn: 'affiliate_id', action: 'postback.delete', resourceType: 'postback', listHref: '/postbacks' },
  { key: 'postback-logs', label: 'postback log', table: 'postback_logs', permission: 'leads.manage', selfPermission: 'affiliate.postbacks.manage_self', ownerColumn: 'affiliate_id', action: 'postback_log.delete', resourceType: 'postback_log', listHref: '/postbacks/logs' },
  { key: 'integrations', label: 'integration', table: 'integrations', permission: 'integrations.manage', action: 'integration.delete', resourceType: 'integration', listHref: '/integrations' },
  { key: 'integration-keys', label: 'integration key', table: 'integration_api_keys', permission: 'integrations.manage', action: 'integration_key.delete', resourceType: 'integration_api_key', listHref: '/integrations' },
  { key: 'integration-request-logs', label: 'request log', table: 'integration_request_logs', permission: 'integrations.manage', action: 'integration_request_log.delete', resourceType: 'integration_request_log', listHref: '/integrations/request-logs' },
  { key: 'message-templates', label: 'message template', table: 'notification_templates', permission: 'whatsapp.manage', action: 'notification_template.delete', resourceType: 'notification_template', listHref: '/whatsapp' },
  { key: 'message-rules', label: 'message rule', table: 'notification_rules', permission: 'whatsapp.manage', action: 'notification_rule.delete', resourceType: 'notification_rule', listHref: '/whatsapp' },
  { key: 'message-logs', label: 'message log', table: 'notification_logs', permission: 'notifications.read', selfPermission: 'affiliate.notifications.manage_self', ownerColumn: 'affiliate_id', action: 'notification_log.delete', resourceType: 'notification_log', listHref: '/notification-logs' },
  { key: 'message-queue', label: 'queued message', table: 'notification_queue', permission: 'whatsapp.manage', action: 'notification_queue.delete', resourceType: 'notification_queue', listHref: '/whatsapp' },
  { key: 'invoices', label: 'invoice', table: 'affiliate_invoices', permission: 'invoices.manage', selfPermission: 'affiliate.invoices.upload', ownerColumn: 'affiliate_id', action: 'invoice.delete', resourceType: 'invoice', listHref: '/invoices' },
  { key: 'payments', label: 'payment', table: 'affiliate_invoices', permission: 'invoices.manage', action: 'payment.delete', resourceType: 'payment', listHref: '/payments' },
  { key: 'payment-history', label: 'payment history entry', table: 'invoice_payment_history', permission: 'invoices.manage', action: 'payment_history.delete', resourceType: 'invoice_payment_history', listHref: '/payments' },
  { key: 'audit-logs', label: 'audit log', table: 'admin_audit_logs', permission: 'audit.read', action: 'audit_log.delete', resourceType: 'admin_audit_log', listHref: '/audit-logs' },
] as const;

const BY_KEY = new Map(DELETABLE_RESOURCES.map((resource) => [resource.key, resource]));

export function getDeletableResource(key: string): DeletableResource | null {
  return BY_KEY.get(key) ?? null;
}

export function actorMayDelete(
  actor: Pick<SessionProfile, 'role'> & { permissions?: readonly Permission[] },
  resource: DeletableResource,
): boolean {
  const allowed = (permission: Permission) =>
    actor.permissions ? actor.permissions.includes(permission) : roleHasPermission(actor.role, permission);
  if (allowed(resource.permission)) return true;
  return Boolean(resource.selfPermission && allowed(resource.selfPermission));
}

function databaseWritesEnabled(): boolean {
  if (process.env.VITEST === 'true' && process.env.AFFLUXA_LIVE_STORE_TESTS !== '1') {
    return false;
  }
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

async function db() {
  if (hasServiceRoleConfigured()) return createServiceClient();
  return createClient();
}

function forgetMemory(resource: string, id: string): boolean {
  switch (resource) {
    case 'leads': {
      const store = getRuntimeIntegrationStore();
      let found = false;
      for (const [key, lead] of store.leads) {
        if (lead.id === id || key === id) {
          store.leads.delete(key);
          found = true;
        }
      }
      store.filterLogs = store.filterLogs.filter((row) => row.lead_id !== id);
      store.statusHistory = store.statusHistory.filter((row) => row.lead_id !== id);
      store.payoutHistory = store.payoutHistory.filter((row) => row.lead_id !== id);
      const portal = getAffiliatePortalStore();
      const before = portal.leads.length;
      portal.leads = portal.leads.filter((row) => row.id !== id);
      return found || portal.leads.length !== before;
    }
    case 'rotators': {
      const store = getRotatorMemoryStore();
      const found = store.rotators.delete(id);
      for (const [destId, dest] of store.destinations) {
        if (dest.rotator_id === id) store.destinations.delete(destId);
      }
      store.campaigns.delete(id);
      return found;
    }
    case 'rotator-destinations': {
      return getRotatorMemoryStore().destinations.delete(id);
    }
    case 'tracking-domains':
      return forgetTrackingDomain(id);
    case 'tracking-links': {
      const rows = getTrackingLinkStore();
      const next = rows.filter((row) => row.id !== id);
      const found = next.length !== rows.length;
      rows.splice(0, rows.length, ...next);
      return found;
    }
    case 'postbacks': {
      return getPostbackConfigStore().delete(id);
    }
    case 'postback-logs': {
      const rows = getPostbackLogs();
      const next = rows.filter((row) => row.id !== id);
      const found = next.length !== rows.length;
      rows.splice(0, rows.length, ...next);
      return found;
    }
    case 'integrations': {
      return getRuntimeIntegrationStore().integrations.delete(id);
    }
    case 'integration-keys': {
      const registry = getAdminKeyRegistry();
      const row = registry.get(id);
      const found = registry.delete(id);
      if (row) getRuntimeIntegrationStore().keys.delete(row.key_id);
      return found;
    }
    case 'integration-request-logs': {
      const store = getRuntimeIntegrationStore();
      const next = store.requestLogs.filter((row) => row.id !== id);
      const found = next.length !== store.requestLogs.length;
      store.requestLogs = next;
      return found;
    }
    case 'message-templates': {
      return getWhatsAppRuntimeStore().templates.delete(id);
    }
    case 'message-rules': {
      return getWhatsAppRuntimeStore().rules.delete(id);
    }
    case 'message-logs': {
      const store = getWhatsAppRuntimeStore();
      const next = store.logs.filter((row) => row.id !== id);
      const found = next.length !== store.logs.length;
      store.logs = next;
      const portal = getAffiliatePortalStore();
      const before = portal.notificationDeliveries.length;
      portal.notificationDeliveries = portal.notificationDeliveries.filter((row) => row.id !== id);
      return found || portal.notificationDeliveries.length !== before;
    }
    case 'message-queue': {
      return getWhatsAppRuntimeStore().queue.delete(id);
    }
    case 'invoices':
    case 'payments': {
      const store = getFinanceRuntimeStore();
      const found = store.invoices.delete(id);
      store.paymentHistory = store.paymentHistory.filter((row) => row.invoice_id !== id);
      store.documents = store.documents.filter((row) => row.invoice_id !== id);
      store.snapshots = store.snapshots.filter((row) => row.invoice_id !== id);
      const portal = getAffiliatePortalStore();
      if (found) {
        syncPortalInvoices();
        return true;
      }
      const before = portal.invoices.length;
      portal.invoices = portal.invoices.filter((row) => row.id !== id);
      return portal.invoices.length !== before;
    }
    case 'payment-history': {
      const store = getFinanceRuntimeStore();
      const next = store.paymentHistory.filter((row) => row.id !== id);
      const found = next.length !== store.paymentHistory.length;
      store.paymentHistory = next;
      return found;
    }
    case 'audit-logs': {
      const logs = globalThis.__affluxaAuditMemoryLogs;
      if (!logs) return false;
      const next = logs.filter((row) => row.id !== id);
      const found = next.length !== logs.length;
      globalThis.__affluxaAuditMemoryLogs = next;
      return found;
    }
    default:
      return false;
  }
}

export async function deleteRecord(
  resourceKey: string,
  id: string,
  actor: Pick<SessionProfile, 'id' | 'role' | 'affiliate_id'> & { permissions?: readonly Permission[] },
  metadata: Record<string, unknown> = {},
): Promise<ServiceResult<{ id: string; label: string; listHref: string }>> {
  const resource = getDeletableResource(resourceKey);
  if (!resource) {
    return { ok: false, error: 'That record type cannot be deleted.', status: 404 };
  }
  if (!actorMayDelete(actor, resource)) {
    return { ok: false, error: 'You do not have permission to delete this.', status: 403 };
  }
  const recordId = id.trim();
  if (!recordId) {
    return { ok: false, error: 'Record not found.', status: 404 };
  }
  if (resource.key === 'tracking-domains' && (await trackingDomainInUse(recordId))) {
    return { ok: false, error: 'This domain is still selected on a campaign.', status: 409 };
  }

  if (databaseWritesEnabled()) {
    const client = await db();
    if (actor.role === 'affiliate') {
      if (!resource.ownerColumn || !actor.affiliate_id) {
        return { ok: false, error: 'You do not have permission to delete this.', status: 403 };
      }
      const { data: owned, error: ownedError } = await client
        .from(resource.table)
        .select(`id, ${resource.ownerColumn}`)
        .eq('id', recordId)
        .is('deleted_at', null)
        .maybeSingle();
      if (ownedError) {
        return { ok: false, error: 'Failed to delete the record.', status: 500 };
      }
      if (!owned) return { ok: false, error: 'Record not found.', status: 404 };
      const owner = (owned as unknown as Record<string, unknown>)[resource.ownerColumn];
      if (owner !== actor.affiliate_id) {
        return { ok: false, error: 'You do not have permission to delete this.', status: 403 };
      }
    }

    const patch: Record<string, unknown> = {
      deleted_at: new Date().toISOString(),
    };
    if (UUID_RE.test(actor.id)) patch.deleted_by = actor.id;
    if (resource.table === 'profiles') patch.is_active = false;

    const { data, error } = await client
      .from(resource.table)
      .update(patch)
      .eq('id', recordId)
      .is('deleted_at', null)
      .select('id')
      .maybeSingle();
    if (error) {
      return { ok: false, error: 'Failed to delete the record.', status: 500 };
    }
    if (!data) return { ok: false, error: 'Record not found.', status: 404 };
  } else {
    const found = forgetMemory(resource.key, recordId);
    if (!found) return { ok: false, error: 'Record not found.', status: 404 };
  }

  const auditError = await appendAuditLog({
    actorId: actor.id,
    action: resource.action,
    resourceType: resource.resourceType,
    resourceId: recordId,
    metadata: auditChangeMetadata({ deleted: 'no' }, { deleted: 'yes' }, { label: resource.label, ...metadata }),
  });
  if (databaseWritesEnabled()) {
    forgetMemory(resource.key, recordId);
  }
  if (auditError) {
    return {
      ok: false,
      error: 'The record was deleted, but the audit log could not be written.',
      status: 500,
    };
  }
  return {
    ok: true,
    value: { id: recordId, label: resource.label, listHref: resource.listHref },
  };
}
