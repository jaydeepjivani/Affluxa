import { NextResponse } from 'next/server';
import { isBrandingAssetKey } from '@affluxa/shared';
import { requestHostAsset } from '@/lib/system/host-assets';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { createServiceClient } from '@/lib/supabase/service';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string }> },
) {
  const { key } = await context.params;
  if (!isBrandingAssetKey(key)) {
    return new NextResponse(null, { status: 404 });
  }
  const match = await requestHostAsset(key);
  if (!match || !hasServiceRoleConfigured()) {
    return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    const supabase = createServiceClient();
    const { data, error } = await supabase.storage.from('branding-private').download(match.asset.storage_path);
    if (error || !data) {
      return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
    const bytes = await data.arrayBuffer();
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': match.asset.content_type || 'application/octet-stream',
        'Cache-Control': 'public, max-age=60',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
}
