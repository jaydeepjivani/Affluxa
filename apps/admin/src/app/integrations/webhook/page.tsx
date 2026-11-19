import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminShell, Button, PageHeader } from '@affluxa/ui';
import { Ci4WebhookDocsView } from '@/components/ci4-webhook-docs-view';
import { requirePermission } from '@/lib/auth/authorize';
import { resolveCi4WebhookBaseUrl } from '@/lib/integration/ci4-webhook-docs';

export default async function Ci4WebhookDocsPage() {
  try {
    await requirePermission('integrations.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const webhookBaseUrl = resolveCi4WebhookBaseUrl();

  return (
    <AdminShell>
      <PageHeader
        title="CI4 webhook API"
        description="Use this URL from CodeIgniter 4 with HMAC header authentication. Data flows CI4 → Affluxa; CI4 remains source of truth for lead acceptance."
        actions={
          <>
            <Link href="/integrations">
              <Button type="button" variant="secondary">
                Integrations
              </Button>
            </Link>{' '}
            <Link href="/integrations/request-logs">
              <Button type="button" variant="ghost">
                Request logs
              </Button>
            </Link>
          </>
        }
      />
      <Ci4WebhookDocsView webhookBaseUrl={webhookBaseUrl} />
    </AdminShell>
  );
}
