import { integrationLeadPatch } from '@/lib/integration/ingest-http';

type Params = { params: Promise<{ external_lead_id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { external_lead_id } = await params;
  return integrationLeadPatch(request, decodeURIComponent(external_lead_id), 'bearer');
}
