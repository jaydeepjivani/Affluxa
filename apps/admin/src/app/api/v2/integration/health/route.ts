import { integrationHealth } from '@/lib/integration/ingest-http';

export async function GET(request: Request) {
  return integrationHealth(request, 'bearer');
}
