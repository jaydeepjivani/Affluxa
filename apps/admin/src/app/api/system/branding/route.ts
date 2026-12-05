import { NextResponse } from 'next/server';
import {
  DEFAULT_BRANDING_THEME,
  auditChangeMetadata,
  validateAssetUpload,
  validateBrandingTheme,
  validateHostAsset,
} from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { createClient } from '@/lib/supabase/server';

function themeSnapshot(row: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!row) return null;
  return Object.fromEntries([...Object.keys(DEFAULT_BRANDING_THEME), 'status'].map((key) => [key, row[key] ?? null]));
}

export async function GET() {
  try {
    await requirePermission('admin.access');
    const supabase = await createClient();
    const { data: theme } = await supabase
      .from('branding_theme')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    const { data: assets } = await supabase.from('system_assets').select('*');
    return NextResponse.json({
      data: {
        theme: theme ?? { ...DEFAULT_BRANDING_THEME, status: 'draft' },
        assets: assets ?? [],
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json(
      { error: message },
      { status: message === 'UNAUTHENTICATED' ? 401 : 403 },
    );
  }
}

export async function PUT(request: Request) {
  try {
    const profile = await requirePermission('branding.manage');
    const body = await request.json();
    const action = String(body.action ?? 'save');
    const supabase = await createClient();
    const { data: previous } = await supabase.from('branding_theme').select('*').eq('id', 1).maybeSingle();

    if (action === 'reset') {
      await supabase
        .from('branding_theme')
        .update({ ...DEFAULT_BRANDING_THEME, status: 'draft', published_at: null })
        .eq('id', 1);
      await supabase.from('admin_audit_logs').insert({
        actor_id: profile.id,
        action: 'branding.reset',
        resource_type: 'branding_theme',
        resource_id: '1',
        metadata: auditChangeMetadata(themeSnapshot(previous), { ...DEFAULT_BRANDING_THEME, status: 'draft' }),
      });
      return NextResponse.json({ data: { ...DEFAULT_BRANDING_THEME, status: 'draft' } });
    }

    const parsed = validateBrandingTheme(body.theme ?? body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const status = action === 'publish' ? 'published' : 'draft';
    const { error } = await supabase
      .from('branding_theme')
      .update({
        ...parsed.value,
        status,
        published_at: action === 'publish' ? new Date().toISOString() : null,
      })
      .eq('id', 1);

    if (error) {
      return NextResponse.json({ error: 'Failed to save branding theme.' }, { status: 500 });
    }

    await supabase.from('admin_audit_logs').insert({
      actor_id: profile.id,
      action: `branding.${action}`,
      resource_type: 'branding_theme',
      resource_id: '1',
      metadata: auditChangeMetadata(themeSnapshot(previous), { ...parsed.value, status }),
    });

    return NextResponse.json({ data: { ...parsed.value, status } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json(
      { error: message },
      { status: message === 'UNAUTHENTICATED' ? 401 : 403 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const profile = await requirePermission('branding.manage');
    const body = await request.json();
    const meta = {
      hostname: String(body.hostname ?? ''),
      asset_key: String(body.asset_key ?? ''),
      content_type: String(body.content_type ?? ''),
      byte_size: Number(body.byte_size ?? 0),
    };
    const valid = validateHostAsset(meta);
    if (!valid.ok) {
      return NextResponse.json({ error: valid.error }, { status: 400 });
    }

    const storage_path = `branding/${valid.value.hostname}/${valid.value.asset_key}/${Date.now()}`;
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('system_assets')
      .upsert(
        {
          hostname: valid.value.hostname,
          asset_key: valid.value.asset_key,
          storage_path,
          content_type: valid.value.content_type,
          byte_size: valid.value.byte_size,
          is_private: true,
          created_by: profile.id,
        },
        { onConflict: 'hostname,asset_key' },
      )
      .select('*')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: 'Failed to register asset metadata.' }, { status: 500 });
    }

    await supabase.from('admin_audit_logs').insert({
      actor_id: profile.id,
      action: 'branding.asset.upsert',
      resource_type: 'system_assets',
      resource_id: meta.asset_key,
      metadata: auditChangeMetadata(null, { asset_key: meta.asset_key, content_type: meta.content_type, byte_size: meta.byte_size }),
    });

    return NextResponse.json({
      data,
      upload: {
        bucket: 'branding-private',
        path: storage_path,
        note: 'Binary upload uses signed/private storage; never public by default.',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    return NextResponse.json(
      { error: message },
      { status: message === 'UNAUTHENTICATED' ? 401 : 403 },
    );
  }
}
