import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { listLeads } from '@/lib/leads/lead-service';

function errorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (message === 'FORBIDDEN' || message === 'INACTIVE') return 403;
  return fallback;
}

export async function GET(request: Request) {
  try {
    await requirePermission('leads.read');
    const url = new URL(request.url);
    const result = await listLeads({
      q: url.searchParams.get('q') ?? undefined,
      status: (url.searchParams.get('status') as never) ?? undefined,
      campaign_id: url.searchParams.get('campaign_id') ?? undefined,
      affiliate_id: url.searchParams.get('affiliate_id') ?? undefined,
      integration_id: url.searchParams.get('integration_id') ?? undefined,
      region: url.searchParams.get('region') ?? undefined,
      country: url.searchParams.get('country') ?? undefined,
      click_id: url.searchParams.get('click_id') ?? undefined,
      external_lead_id: url.searchParams.get('external_lead_id') ?? undefined,
      from: url.searchParams.get('from') ?? undefined,
      to: url.searchParams.get('to') ?? undefined,
      page: url.searchParams.get('page') ?? undefined,
      pageSize: url.searchParams.get('pageSize') ?? undefined,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 500 },
      );
    }
    return NextResponse.json({ data: result.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}
