'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import {
  createIntegration,
  createIntegrationKey,
  revokeIntegrationKey,
  rotateIntegrationKey,
  upsertFieldMapping,
  upsertStatusMapping,
} from '@/lib/integration/admin-service';
import { stashOneTimeSecret } from '@/lib/integration/one-time-secret';
import { integrationPayloadFromForm } from '@/lib/integration/integration-view';

/** Server actions for /integrations (moved from the page files unchanged). */

export async function createIntegrationAction(formData: FormData) {
  const profile = await requirePermission('integrations.manage');
  const payload = integrationPayloadFromForm((name) => formData.get(name));
  const result = await createIntegration(payload, profile.id);
  if (!result.ok) {
    redirect(`/integrations/new?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/integrations/${result.value.id}?created=1`);
}

export async function issueKeyAction(formData: FormData) {
  const profile = await requirePermission('integrations.manage');
  const integrationId = String(formData.get('integration_id') ?? '');
  const label = String(formData.get('label') ?? 'default');
  const result = await createIntegrationKey(integrationId, label, profile.id);
  if (!result.ok) {
    redirect(`/integrations/${integrationId}?error=${encodeURIComponent(result.error)}`);
  }
  const token = stashOneTimeSecret(result.value.secret, result.value.key_id);
  redirect(`/integrations/${integrationId}?issued=${encodeURIComponent(token)}`);
}

export async function revokeKeyAction(formData: FormData) {
  const profile = await requirePermission('integrations.manage');
  const integrationId = String(formData.get('integration_id') ?? '');
  const keyId = String(formData.get('key_row_id') ?? '');
  await revokeIntegrationKey(integrationId, keyId, profile.id);
  redirect(`/integrations/${integrationId}?revoked=1`);
}

export async function rotateKeyAction(formData: FormData) {
  const profile = await requirePermission('integrations.manage');
  const integrationId = String(formData.get('integration_id') ?? '');
  const keyId = String(formData.get('key_row_id') ?? '');
  const result = await rotateIntegrationKey(integrationId, keyId, profile.id);
  if (!result.ok) {
    redirect(`/integrations/${integrationId}?error=${encodeURIComponent(result.error)}`);
  }
  const token = stashOneTimeSecret(result.value.secret, result.value.key_id);
  redirect(`/integrations/${integrationId}?issued=${encodeURIComponent(token)}`);
}

export async function mappingAction(formData: FormData) {
  const profile = await requirePermission('integrations.manage');
  const integrationId = String(formData.get('integration_id') ?? '');
  const kind = String(formData.get('kind') ?? 'field');
  if (kind === 'status') {
    const result = await upsertStatusMapping(
      integrationId,
      {
        source_status: formData.get('source_status'),
        target_status: formData.get('target_status'),
      },
      profile.id,
    );
    if (!result.ok) {
      redirect(`/integrations/${integrationId}?error=${encodeURIComponent(result.error)}`);
    }
  } else {
    const result = await upsertFieldMapping(
      integrationId,
      {
        source_path: formData.get('source_path'),
        target_path: formData.get('target_path'),
        value_type: formData.get('value_type') ?? 'string',
        required: formData.get('required') === 'on',
        default_value: formData.get('default_value'),
      },
      profile.id,
    );
    if (!result.ok) {
      redirect(`/integrations/${integrationId}?error=${encodeURIComponent(result.error)}`);
    }
  }
  redirect(`/integrations/${integrationId}?mapped=1`);
}
