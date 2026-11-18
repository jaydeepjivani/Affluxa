import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth/authorize';
import { listMetricCatalog } from '@/lib/analytics/analytics-service';

export async function GET() {
  try {
    await requirePermission('reports.read');
    const catalog = listMetricCatalog();
    return NextResponse.json({ data: catalog.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    const status = message === 'UNAUTHENTICATED' ? 401 : 403;
    return NextResponse.json({ error: message }, { status });
  }
}
