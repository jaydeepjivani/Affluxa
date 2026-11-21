'use server';

import { redirect } from 'next/navigation';
import { requireAffiliatePermission } from '@/lib/auth/affiliate-session';
import {
  createAffiliatePostback,
  updateAffiliatePostback,
} from '@/lib/affiliate-portal/portal-service';
import {
  POSTBACKS_NEW_PATH,
  POSTBACKS_PATH,
  portalPostbackPayload,
  postbackEditPath,
} from '@/lib/affiliate-portal/postbacks-view';

function back(path: string, query: Record<string, string>): never {
  const qs = new URLSearchParams(query).toString();
  redirect(qs ? `${path}?${qs}` : path);
}

/** Same session check as the API routes; signed-out users go to the login. Errors return to `path`. */
async function session(path: string) {
  try {
    return await requireAffiliatePermission('affiliate.postbacks.manage_self');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ERROR';
    if (message === 'UNAUTHENTICATED') redirect(`/login?next=${encodeURIComponent(path)}`);
    back(path, { error: message });
  }
}

/** POST /api/affiliate/postbacks equivalent. affiliate_id comes from the session only. */
export async function createPortalPostbackAction(formData: FormData) {
  const profile = await session(POSTBACKS_NEW_PATH);
  const result = await createAffiliatePostback(
    profile.affiliate_id,
    profile.id,
    portalPostbackPayload(formData),
  );
  if (!result.ok) back(POSTBACKS_NEW_PATH, { error: result.error });
  back(POSTBACKS_PATH, { saved: 'created' });
}

/** PATCH /api/affiliate/postbacks/[id] equivalent (full form). Blank secret keeps the stored one. */
export async function updatePortalPostbackAction(formData: FormData) {
  const id = String(formData.get('id') ?? '');
  const editPath = id ? postbackEditPath(id) : POSTBACKS_PATH;
  const profile = await session(editPath);
  const result = await updateAffiliatePostback(
    profile.affiliate_id,
    profile.id,
    id,
    portalPostbackPayload(formData),
  );
  if (!result.ok) back(editPath, { error: result.error });
  back(POSTBACKS_PATH, { saved: 'updated' });
}

/** PATCH /api/affiliate/postbacks/[id] with only { status } — pause / resume. */
export async function setPortalPostbackStatusAction(formData: FormData) {
  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '');
  const profile = await session(POSTBACKS_PATH);
  const result = await updateAffiliatePostback(profile.affiliate_id, profile.id, id, { status });
  if (!result.ok) back(POSTBACKS_PATH, { error: result.error });
  back(POSTBACKS_PATH, { saved: result.value.status === 'active' ? 'enabled' : 'disabled' });
}
