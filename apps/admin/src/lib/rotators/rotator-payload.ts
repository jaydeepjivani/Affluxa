/** Form → service payloads for the rotator actions (shared with the forms' client checks). */

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export function rotatorPayloadFromForm(formData: FormData) {
  return {
    name: formString(formData, 'name'),
    slug: formString(formData, 'slug'),
    status: formString(formData, 'status') || 'draft',
    timezone: formString(formData, 'timezone') || 'UTC',
    notes: formString(formData, 'notes'),
    campaign_ids: formString(formData, 'campaign_ids')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };
}

export function destinationPayloadFromForm(formData: FormData) {
  const dailyCapRaw = formString(formData, 'daily_cap');
  return {
    rotator_id: formString(formData, 'rotator_id'),
    landing_page_id: formString(formData, 'landing_page_id'),
    label: formString(formData, 'label'),
    weight: Number(formString(formData, 'weight') || '1'),
    daily_cap: dailyCapRaw ? Number(dailyCapRaw) : null,
    status: formString(formData, 'status') || 'active',
    is_fallback: formString(formData, 'is_fallback') === '1',
    sort_order: Number(formString(formData, 'sort_order') || '0'),
    destination_url: formString(formData, 'destination_url'),
  };
}
