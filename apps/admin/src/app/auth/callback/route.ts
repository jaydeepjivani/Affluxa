import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { currentUserKind } from '@/lib/auth/current-home';
import { normaliseSameSitePath, safeNextFor } from '@/lib/auth/home-route';

/**
 * Email links (invites, password reset) land here. After the code exchange each role goes
 * to its own home — affiliates to the portal, admins to the console — and `next` is honoured
 * only inside that area. The reset-password page is allowed for everyone.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next');

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const path = normaliseSameSitePath(next);
      if (path && path.startsWith('/reset-password')) {
        return NextResponse.redirect(`${origin}${path}`);
      }
      const { kind } = await currentUserKind();
      if (!kind) return NextResponse.redirect(`${origin}/login?error=forbidden`);
      return NextResponse.redirect(`${origin}${safeNextFor(kind, next)}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
