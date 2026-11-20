/**
 * FormData → landing page write payload, shared by the server actions and the
 * client form (so client-side checks run on exactly what the server receives).
 */
function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export function landingPagePayloadFromForm(formData: FormData) {
  return {
    campaign_id: formString(formData, 'campaign_id'),
    label: formString(formData, 'label'),
    destination_url: formString(formData, 'destination_url'),
    status: formString(formData, 'status') || 'draft',
    labels: formString(formData, 'labels'),
    health_status: formString(formData, 'health_status') || 'unknown',
    health_checked_at: formString(formData, 'health_checked_at') || null,
    health_notes: formString(formData, 'health_notes'),
    external_landing_page_id:
      formString(formData, 'external_landing_page_id') || null,
  };
}
