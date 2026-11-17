import { PAYOUT_MODELS, type PayoutModel } from './campaigns';

export const ASSIGNMENT_STATUSES = ['active', 'inactive'] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export type AffiliateCampaignRecord = {
  id: string;
  affiliate_id: string;
  campaign_id: string;
  status: AssignmentStatus;
  payout_amount: number | null;
  payout_currency: string | null;
  payout_model: PayoutModel | null;
  permissions: Record<string, unknown>;
  activated_at: string | null;
  deactivated_at: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
};

export type AffiliateCampaignWriteInput = {
  affiliate_id: string;
  campaign_id: string;
  status: AssignmentStatus;
  payout_amount: number | null;
  payout_currency: string | null;
  payout_model: PayoutModel | null;
  permissions: Record<string, unknown>;
  notes: string;
};

export type AffiliateCampaignValidation =
  | { ok: true; value: AffiliateCampaignWriteInput }
  | { ok: false; error: string };

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function normalizeOptionalText(value: unknown): string | null {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function validateAffiliateCampaignWrite(
  input: unknown,
): AffiliateCampaignValidation {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Assignment payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const affiliate_id = String(data.affiliate_id ?? '').trim();
  const campaign_id = String(data.campaign_id ?? '').trim();
  if (!isUuid(affiliate_id)) {
    return { ok: false, error: 'affiliate_id must be a valid UUID.' };
  }
  if (!isUuid(campaign_id)) {
    return { ok: false, error: 'campaign_id must be a valid UUID.' };
  }

  const status = String(data.status ?? 'active');
  if (!(ASSIGNMENT_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, error: 'status is invalid.' };
  }

  let payout_amount: number | null = null;
  if (data.payout_amount != null && data.payout_amount !== '') {
    const num = Number(data.payout_amount);
    if (!Number.isFinite(num) || num < 0) {
      return { ok: false, error: 'payout_amount must be a non-negative number.' };
    }
    payout_amount = num;
  }

  let payout_currency: string | null = normalizeOptionalText(data.payout_currency);
  if (payout_currency) {
    payout_currency = payout_currency.toUpperCase();
    if (!/^[A-Z]{3}$/.test(payout_currency)) {
      return { ok: false, error: 'payout_currency must be a 3-letter code.' };
    }
  }

  let payout_model: PayoutModel | null = null;
  if (data.payout_model != null && String(data.payout_model).trim() !== '') {
    const model = String(data.payout_model);
    if (!(PAYOUT_MODELS as readonly string[]).includes(model)) {
      return { ok: false, error: 'payout_model is invalid.' };
    }
    payout_model = model as PayoutModel;
  }

  let permissions: Record<string, unknown> = {};
  if (data.permissions != null && data.permissions !== '') {
    if (typeof data.permissions === 'string') {
      try {
        const parsed = JSON.parse(data.permissions);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return { ok: false, error: 'permissions must be a JSON object.' };
        }
        permissions = parsed as Record<string, unknown>;
      } catch {
        return { ok: false, error: 'permissions must be valid JSON.' };
      }
    } else if (typeof data.permissions === 'object' && !Array.isArray(data.permissions)) {
      permissions = data.permissions as Record<string, unknown>;
    } else {
      return { ok: false, error: 'permissions must be a JSON object.' };
    }
  }

  // Block privilege escalation keys in assignment permissions blob.
  for (const key of Object.keys(permissions)) {
    if (/role|admin|service|lead/i.test(key)) {
      return {
        ok: false,
        error: 'permissions contains reserved/internal keys.',
      };
    }
  }

  const notes = String(data.notes ?? '');
  if (notes.length > 2000) {
    return { ok: false, error: 'notes must be at most 2000 characters.' };
  }

  return {
    ok: true,
    value: {
      affiliate_id,
      campaign_id,
      status: status as AssignmentStatus,
      payout_amount,
      payout_currency,
      payout_model,
      permissions,
      notes,
    },
  };
}
