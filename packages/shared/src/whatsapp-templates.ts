/** M06.3 — Notification template contracts and validation. */

import {
  validateWhatsAppMacroTemplate,
  type WhatsAppMacroContext,
  renderWhatsAppMacros,
} from './whatsapp-macros';

export const NOTIFICATION_TEMPLATE_STATUSES = ['draft', 'active', 'archived'] as const;
export type NotificationTemplateStatus =
  (typeof NOTIFICATION_TEMPLATE_STATUSES)[number];

export type NotificationTemplate = {
  id: string;
  name: string;
  event_type: string;
  body: string;
  version: number;
  status: NotificationTemplateStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type NotificationTemplateVersion = {
  id: string;
  template_id: string;
  version: number;
  body: string;
  status: NotificationTemplateStatus;
  changed_by: string | null;
  change_note: string | null;
  created_at: string;
};

export type NotificationTemplateWrite = {
  name: string;
  event_type: string;
  body: string;
  status: NotificationTemplateStatus;
  change_note?: string | null;
};

export type TemplateValidation =
  | { ok: true; value: NotificationTemplateWrite }
  | { ok: false; error: string };

export function validateNotificationTemplateWrite(
  input: unknown,
): TemplateValidation {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Template payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const name = String(data.name ?? '').trim();
  const event_type = String(data.event_type ?? 'lead.sold').trim() || 'lead.sold';
  const body = String(data.body ?? '');
  const status = String(data.status ?? 'draft') as NotificationTemplateStatus;
  const change_note =
    data.change_note == null || data.change_note === ''
      ? null
      : String(data.change_note).trim();

  if (!name || name.length > 120) {
    return { ok: false, error: 'name is required (max 120 chars).' };
  }
  if (!NOTIFICATION_TEMPLATE_STATUSES.includes(status)) {
    return { ok: false, error: 'status is invalid.' };
  }
  const macros = validateWhatsAppMacroTemplate(body);
  if (!macros.ok) return macros;

  return {
    ok: true,
    value: { name, event_type, body, status, change_note },
  };
}

export function previewNotificationTemplate(
  body: string,
  context: WhatsAppMacroContext,
): { ok: true; value: string } | { ok: false; error: string } {
  return renderWhatsAppMacros(body, context);
}
