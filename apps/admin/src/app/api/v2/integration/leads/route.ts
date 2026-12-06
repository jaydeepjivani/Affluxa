import { integrationLeadSync } from '@/lib/integration/ingest-http';

export async function POST(request: Request) {
  return integrationLeadSync(request, 'bearer');
}
