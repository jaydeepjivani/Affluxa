'use server';

import { redirect } from 'next/navigation';
import { requireAffiliatePermission } from '@/lib/auth/affiliate-session';
import {
  createAffiliatePostback,
  updateAffiliatePostback,
} from '@/lib/affiliate-portal/portal-service';
import { portalPostbackPayload } from '@/lib/affiliate-portal/postbacks-view';

const PATH = '/portal/postbacks';

function back(query: Record<string, string>): never {
  redirect(`${PATH}?${new URLSearchParams(query).toString()}`);
}

/** Same session check as the API routes; signed-out users go to the login. */
async function session(form: Record<string, string>) {
  try {
    return await requireAffiliatePermission('affiliate.postbacks.manage_self');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    if (message === 'UNAUTHENTICATED') redirect(`/login?next=${encodeURIComponent(PATH)}`);
    back({ ...form, error: message });
  }
}

/** POST /api/affiliate/postbacks equivalent. affiliate_id comes from the session only. */
export async function createPortalPostbackAction(formData: FormData) {
  const profile = await session({ new: '1' });
  const result = await createAffiliatePostback(
    profile.affiliate_id,
    profile.id,
    portalPostbackPayload(formData),
  );
  if (!result.ok) back({ new: '1', error: result.error });
  back({ saved: 'created' });
}

/** PATCH /api/affiliate/postbacks/[id] equivalent (full form). Blank secret keeps the stored one. */
export async function updatePortalPostbackAction(formData: FormData) {
  const id = String(formData.get('id') ?? '');
  const profile = await session({ edit: id });
  const result = await updateAffiliatePostback(
    profile.affiliate_id,
    profile.id,
    id,
    portalPostbackPayload(formData),
  );
  if (!result.ok) back({ edit: id, error: result.error });
  back({ saved: 'updated' });
}

/** PATCH /api/affiliate/postbacks/[id] with only { status } — pause / resume. */
export async function setPortalPostbackStatusAction(formData: FormData) {
  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '');
  const profile = await session({});
  const result = await updateAffiliatePostback(profile.affiliate_id, profile.id, id, { status });
  if (!result.ok) back({ error: result.error });
  back({ saved: result.value.status === 'active' ? 'enabled' : 'disabled' });
}
