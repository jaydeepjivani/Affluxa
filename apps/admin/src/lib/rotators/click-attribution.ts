const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** UUID or null. Blank and non-UUID query values must not be written to uuid columns. */
export function normalizeOptionalUuid(value: string | null | undefined): string | null {
  const trimmed = String(value ?? '').trim().toLowerCase();
  return UUID_RE.test(trimmed) ? trimmed : null;
}

/**
 * Campaign id stored on a rotator click.
 * A query value is kept only when that campaign row exists. Otherwise, when the
 * rotator is attached to exactly one campaign, that id is used. An unknown id is
 * dropped so the click insert does not fail the foreign key.
 */
export function resolveRotatorClickCampaignId(
  raw: string | null | undefined,
  options: { exists: boolean; attachedCampaignIds: readonly string[] },
): string | null {
  const requested = normalizeOptionalUuid(raw);
  const attached = options.attachedCampaignIds
    .map((id) => normalizeOptionalUuid(id))
    .filter((id): id is string => Boolean(id));
  if (requested && attached.includes(requested)) return requested;
  if (requested && options.exists) return requested;
  if (attached.length === 1) return attached[0];
  return null;
}
