/**
 * FormData → campaign write payload, shared by the server actions and the
 * client form (so client-side checks run on exactly what the server receives).
 */
function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export function campaignPayloadFromForm(formData: FormData) {
  return {
    name: formString(formData, 'name'),
    vertical: formString(formData, 'vertical') || null,
    category: formString(formData, 'category') || null,
    status: formString(formData, 'status') || 'draft',
    payout_amount: formString(formData, 'payout_amount') || null,
    payout_currency: formString(formData, 'payout_currency') || 'USD',
    payout_model: formString(formData, 'payout_model') || 'CPL',
    daily_cap: formString(formData, 'daily_cap') || null,
    total_cap: formString(formData, 'total_cap') || null,
    allowed_regions: formString(formData, 'allowed_regions'),
    external_campaign_id: formString(formData, 'external_campaign_id') || null,
    availability_notes: formString(formData, 'availability_notes'),
    starts_at: formString(formData, 'starts_at') || null,
    ends_at: formString(formData, 'ends_at') || null,
    tracking_domain_id: formString(formData, 'tracking_domain_id') || null,
    hostname: formString(formData, 'hostname'),
  };
}
