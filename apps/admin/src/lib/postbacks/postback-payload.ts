/**
 * FormData → postback config write payload, shared by createPostbackAction and the
 * client form (so client-side checks run on exactly what the server receives).
 */
export function postbackPayloadFromForm(formData: FormData) {
  return {
    affiliate_id: String(formData.get('affiliate_id') ?? ''),
    campaign_id: String(formData.get('campaign_id') ?? '') || null,
    name: String(formData.get('name') ?? ''),
    status: String(formData.get('status') ?? 'active'),
    url_template: String(formData.get('url_template') ?? ''),
    fire_on: String(formData.get('fire_on') ?? ''),
    fire_on_status: String(formData.get('fire_on_status') ?? ''),
    http_method: String(formData.get('http_method') ?? 'GET'),
    secret_header_name: String(formData.get('secret_header_name') ?? '') || null,
    secret_value: String(formData.get('secret_value') ?? '') || null,
  };
}
