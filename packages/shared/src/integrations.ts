export const INTEGRATION_STATUSES = ['active', 'inactive', 'suspended'] as const;
export type IntegrationStatus = (typeof INTEGRATION_STATUSES)[number];

export const INTEGRATION_KEY_STATUSES = ['active', 'revoked', 'rotated'] as const;
export type IntegrationKeyStatus = (typeof INTEGRATION_KEY_STATUSES)[number];

export type IntegrationRecord = {
  id: string;
  name: string;
  slug: string;
  status: IntegrationStatus;
  description: string;
  ip_allowlist: string[];
  rate_limit_per_minute: number;
  permissions: string[];
  created_at: string;
  updated_at: string;
};

export type IntegrationKeyPublic = {
  id: string;
  integration_id: string;
  key_id: string;
  status: IntegrationKeyStatus;
  label: string;
  last_used_at: string | null;
  created_at: string;
  revoked_at: string | null;
};

/** Returned only once at creation/rotation. */
export type IntegrationKeyCreated = IntegrationKeyPublic & {
  secret: string;
};

export type IntegrationWriteInput = {
  name: string;
  slug: string;
  status: IntegrationStatus;
  description: string;
  ip_allowlist: string[];
  rate_limit_per_minute: number;
  permissions: string[];
};

function isSlug(value: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 64;
}

function parseIpAllowlist(value: unknown): string[] | { error: string } {
  if (value == null) return [];
  if (!Array.isArray(value)) return { error: 'ip_allowlist must be an array of CIDR/IP strings.' };
  const list: string[] = [];
  for (const item of value) {
    const s = String(item ?? '').trim();
    if (!s) continue;
    if (!/^[0-9a-fA-F:./]+$/.test(s) || s.length > 64) {
      return { error: `Invalid IP/CIDR entry: ${s}` };
    }
    list.push(s);
  }
  return list;
}

export function validateIntegrationWrite(
  input: unknown,
): { ok: true; value: IntegrationWriteInput } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Integration payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const name = String(data.name ?? '').trim();
  if (!name) return { ok: false, error: 'name is required.' };
  if (name.length > 120) return { ok: false, error: 'name must be at most 120 characters.' };

  const slug = String(data.slug ?? '').trim().toLowerCase();
  if (!isSlug(slug)) {
    return { ok: false, error: 'slug must be lowercase kebab-case (max 64).' };
  }

  const status = String(data.status ?? 'active');
  if (!(INTEGRATION_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, error: 'status is invalid.' };
  }

  const ip_allowlist = parseIpAllowlist(data.ip_allowlist);
  if ('error' in ip_allowlist) return { ok: false, error: ip_allowlist.error };

  const rate_limit_per_minute = Number(data.rate_limit_per_minute ?? 120);
  if (
    !Number.isInteger(rate_limit_per_minute) ||
    rate_limit_per_minute < 1 ||
    rate_limit_per_minute > 10000
  ) {
    return { ok: false, error: 'rate_limit_per_minute must be an integer 1–10000.' };
  }

  let permissions: string[] = ['leads.write', 'events.write', 'health.read'];
  if (Array.isArray(data.permissions)) {
    permissions = data.permissions.map((p) => String(p).trim()).filter(Boolean);
  }

  return {
    ok: true,
    value: {
      name,
      slug,
      status: status as IntegrationStatus,
      description: String(data.description ?? ''),
      ip_allowlist,
      rate_limit_per_minute,
      permissions,
    },
  };
}

/** Never include secret material on public integration views. */
export function toPublicIntegrationKey(
  key: IntegrationKeyPublic & { secret?: string; secret_hash?: string },
): IntegrationKeyPublic {
  return {
    id: key.id,
    integration_id: key.integration_id,
    key_id: key.key_id,
    status: key.status,
    label: key.label,
    last_used_at: key.last_used_at,
    created_at: key.created_at,
    revoked_at: key.revoked_at,
  };
}

export function isClientIpAllowed(clientIp: string | null, allowlist: string[]): boolean {
  if (!allowlist.length) return true;
  if (!clientIp) return false;
  const normalized = clientIp.replace(/^::ffff:/, '');
  return allowlist.some((entry) => {
    if (entry.includes('/')) {
      // Minimal CIDR: exact prefix match for /32 or full string equality fallback.
      const [network, bitsRaw] = entry.split('/');
      const bits = Number(bitsRaw);
      if (!network || !Number.isInteger(bits)) return normalized === entry;
      if (bits === 32 || bits === 128) return normalized === network;
      // For non-/32, accept exact network equality only in this lightweight check;
      // full CIDR math can be upgraded later without changing the allowlist contract.
      return normalized === network || normalized.startsWith(network);
    }
    return normalized === entry;
  });
}
