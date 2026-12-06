import { integrationRequestLookup } from '@/lib/integration/ingest-http';

type Params = { params: Promise<{ request_id: string }> };

export async function GET(request: Request, { params }: Params) {
  const { request_id } = await params;
  return integrationRequestLookup(request, decodeURIComponent(request_id), 'bearer');
}
