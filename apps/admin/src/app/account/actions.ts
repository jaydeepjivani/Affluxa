'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { requireAdminSession } from '@/lib/auth/session';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export async function updateOwnAccountAction(formData: FormData) {
  const profile = await requireAdminSession();
  const displayName = formString(formData, 'display_name').trim();
  const companyName = formString(formData, 'company_name').trim();
  const email = formString(formData, 'email').trim().toLowerCase();
  const currentPassword = formString(formData, 'current_password');
  const newPassword = formString(formData, 'new_password');
  const confirm = formString(formData, 'confirm_password');

  if (!displayName || !companyName) {
    redirect('/account?error=Name%20and%20company%20name%20are%20required.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect('/account?error=Enter%20a%20valid%20email%20address.');
  }
  if (newPassword && newPassword.length < 8) {
    redirect('/account?error=Password%20must%20be%20at%20least%208%20characters.');
  }
  if (newPassword !== confirm) {
    redirect('/account?error=Passwords%20do%20not%20match.');
  }

  const emailChanged = email !== (profile.email ?? '').toLowerCase();
  if ((emailChanged || newPassword) && !currentPassword) {
    redirect('/account?error=Enter%20your%20current%20password%20to%20change%20email%20or%20password.');
  }

  const supabase = await createClient();
  if (emailChanged || newPassword) {
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: profile.email ?? '',
      password: currentPassword,
    });
    if (signInError) {
      redirect('/account?error=Current%20password%20is%20incorrect.');
    }
    try {
      const service = createServiceClient();
      const patch: { email?: string; password?: string; email_confirm?: boolean } = {};
      if (emailChanged) {
        patch.email = email;
        patch.email_confirm = true;
      }
      if (newPassword) patch.password = newPassword;
      const { error } = await service.auth.admin.updateUserById(profile.id, patch);
      if (error) redirect(`/account?error=${encodeURIComponent(error.message)}`);
    } catch {
      redirect('/account?error=Password%20and%20email%20changes%20need%20the%20server%20service%20role%20key.');
    }
  }

  const { error: profileError } = await supabase
    .from('profiles')
    .update({
      display_name: displayName,
      company_name: companyName,
      email,
    })
    .eq('id', profile.id);
  if (profileError) {
    redirect('/account?error=Could%20not%20save%20your%20profile.');
  }

  redirect('/account?saved=1');
}
