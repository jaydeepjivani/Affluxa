'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { currentUserKind } from '@/lib/auth/current-home';
import { homeFor, safeNextFor } from '@/lib/auth/home-route';
import { staffDestination } from '@/lib/auth/nav-access';
import { loadSignedInStaffPermissions } from '@/lib/auth/session';

export type AuthActionState = {
  error?: string;
  success?: string;
};

export async function signIn(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const next = String(formData.get('next') ?? '');

  if (!email || !password) {
    return { error: 'Email and password are required.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: 'Invalid email or password.' };
  }

  // One sign-in for every user type: admins go to the console, affiliates to the portal.
  // `next` is honoured only inside the user's own area.
  const { kind } = await currentUserKind();
  if (!kind) redirect('/login?error=forbidden');
  if (kind === 'affiliate') redirect(safeNextFor(kind, next));
  const permissions = await loadSignedInStaffPermissions();
  if (!permissions) redirect('/login?error=forbidden');
  redirect(staffDestination(permissions, next));
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}

export async function requestPasswordReset(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = String(formData.get('email') ?? '').trim();
  if (!email) {
    return { error: 'Email is required.' };
  }

  const supabase = await createClient();
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? 'http://127.0.0.1:3000';
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  if (error) {
    return { error: 'Unable to send reset email. Try again later.' };
  }

  return {
    success: 'If an account exists for that email, a reset link has been sent.',
  };
}

export async function updatePassword(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const password = String(formData.get('password') ?? '');
  const confirm = String(formData.get('confirm') ?? '');

  if (password.length < 8) {
    return { error: 'Password must be at least 8 characters.' };
  }
  if (password !== confirm) {
    return { error: 'Passwords do not match.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { error: 'Unable to update password. Sign in again and retry.' };
  }

  const { kind } = await currentUserKind();
  redirect(homeFor(kind));
}
