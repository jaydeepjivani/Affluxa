import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { IntegrationForm } from '@/components/integration-form';
import { createIntegrationAction } from '../actions';
import ui from '../../clear-ui.module.css';

const STEPS = [
  { title: 'Create the integration', detail: 'Name, slug and rate limit. The slug is what CI4 is configured with.' },
  { title: 'Issue an HMAC key', detail: 'The secret is shown once — store it in CI4 as AFFLUXA_INTEGRATION_SECRET.' },
  { title: 'Map fields and statuses', detail: 'Map CI4 field paths and statuses onto Affluxa lead fields.' },
  { title: 'Call GET /health from CI4', detail: 'A 200 confirms signing works; then point the outbox at POST /leads.' },
];

export default async function NewIntegrationPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  let profile;
  try {
    profile = await requirePermission('integrations.manage');
  } catch {
    redirect('/login');
  }
  const params = await searchParams;
  const locale = await loadAdminLocale();

  return (
    <NewIntegrationScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      error={params.error}
      action={createIntegrationAction}
    />
  );
}

export function NewIntegrationScreen({
  user,
  brand,
  error,
  action,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  error?: string;
  action: (formData: FormData) => Promise<void>;
}) {
  return (
    <ClearAdminShell
      brand={brand}
      activeHref="/integrations"
      user={user}
      crumbs={[{ label: 'Platform' }, { label: 'Integrations', href: '/integrations' }, { label: 'New' }]}
    >
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>New integration</h1>
            <p className={ui.lede}>Register a CI4 (or other) source system for authenticated lead sync.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/integrations" className={ui.btn}>
              Back to integrations
            </Link>
          </div>
        </header>
        {error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Couldn&apos;t create.</b>
            <span>{error}</span>
          </div>
        ) : null}
        <div className={ui.split}>
          <IntegrationForm action={action} />
          <aside className={ui.card} aria-labelledby="int-next">
            <h2 className={ui.cardTitle} id="int-next">
              What happens next
            </h2>
            <ol className={ui.steps}>
              {STEPS.map((step, index) => (
                <li key={step.title} className={ui.step}>
                  <span className={ui.stepNum}>{index + 1}</span>
                  <span className={ui.stepText}>
                    <b>{step.title}</b>
                    <span>{step.detail}</span>
                  </span>
                </li>
              ))}
            </ol>
            <Link href="/integrations/webhook" className={ui.cardLink}>
              Read the CI4 webhook API →
            </Link>
          </aside>
        </div>
      </div>
    </ClearAdminShell>
  );
}
