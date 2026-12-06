import { integrationLeadEvents } from '@/lib/integration/ingest-http';

export async function POST(request: Request) {
  return integrationLeadEvents(request, 'bearer');
}
