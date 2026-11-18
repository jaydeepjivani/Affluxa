import { redirect } from 'next/navigation';
import { AdminShell, PageHeader } from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { createIntegration } from '@/lib/integration/admin-service';
import { IntegrationForm } from '@/components/integration-form';

async function createAction(formData: FormData) {
  'use server';
  const profile = await requirePermission('integrations.manage');
  const payload = {
    name: String(formData.get('name') ?? ''),
    slug: String(formData.get('slug') ?? ''),
    status: String(formData.get('status') ?? 'active'),
    description: String(formData.get('description') ?? ''),
    rate_limit_per_minute: Number(formData.get('rate_limit_per_minute') ?? 120),
    ip_allowlist: String(formData.get('ip_allowlist') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };
  const result = await createIntegration(payload, profile.id);
  if (!result.ok) {
    redirect(`/integrations/new?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/integrations/${result.value.id}?created=1`);
}

export default async function NewIntegrationPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  try {
    await requirePermission('integrations.manage');
  } catch {
    redirect('/login');
  }
  const params = await searchParams;

  return (
    <AdminShell>
      <PageHeader
        title="New integration"
        description="Register a CI4 (or other) source system for authenticated lead sync."
      />
      {params.error ? (
        <p role="alert" style={{ color: '#8b1e1e' }}>
          {params.error}
        </p>
      ) : null}
      <IntegrationForm action={createAction} />
    </AdminShell>
  );
}
