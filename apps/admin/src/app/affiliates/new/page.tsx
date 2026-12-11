import Link from 'next/link';
import { redirect } from 'next/navigation';
import { managerOptionLabel } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listManagerOptions } from '@/lib/affiliates/affiliate-service';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { AffiliateForm } from '@/components/affiliate-form';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import styles from '../../clear-ui.module.css';
import { createAffiliateAction } from '../actions';

type SearchParams = Promise<{ error?: string }>;

const NEXT_STEPS = [
  {
    title: 'Open the portal login',
    detail: 'A password on this form creates a sign-in with the company email. That email only has to be unique for this company. You can replace the password later from the affiliate page.',
  },
  {
    title: 'Assign campaigns',
    detail: 'Partners → Assignments links the affiliate to campaigns and payouts.',
  },
  {
    title: 'Set up postbacks',
    detail: 'Traffic → Postbacks so the affiliate receives sold-lead events.',
  },
];

export default async function NewAffiliatePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  let profile;
  try {
    profile = await requirePermission('affiliates.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const lockManager = profile.role === 'employee';
  const [params, locale, managers] = await Promise.all([
    searchParams,
    loadAdminLocale(),
    lockManager ? Promise.resolve([]) : listManagerOptions(),
  ]);

  return (
    <NewAffiliateScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      error={params.error}
      lockManager={lockManager}
      managers={managers.map((option) => ({
        id: option.id,
        label: managerOptionLabel(option.company_name, option.display_name),
      }))}
    />
  );
}

export function NewAffiliateScreen({
  user,
  brand,
  error,
  managers = [],
  lockManager = false,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  error?: string;
  managers?: ReadonlyArray<{ id: string; label: string }>;
  lockManager?: boolean;
}) {
  return (
    <ClearAdminShell
      brand={brand}
      activeHref="/affiliates"
      user={user}
      crumbs={[{ label: 'Partners' }, { label: 'Affiliates', href: '/affiliates' }, { label: 'New affiliate' }]}
    >
      <div className={styles.page}>
        <Link href="/affiliates" className={styles.back}>
          ← Back to list
        </Link>
        <header className={styles.headerText}>
          <h1 className={styles.title}>New affiliate</h1>
          <p className={styles.lede}>
            Create an affiliate company. The company email can already exist on a different company. It is rejected only when that same company already has it. Set a password to open their portal login.
          </p>
        </header>
        {error ? (
          <div className={`${styles.banner} ${styles.bannerBad}`} role="alert">
            <b>Could not create affiliate</b>
            <span>{error}</span>
          </div>
        ) : null}
        <div className={styles.split}>
          <AffiliateForm
            action={createAffiliateAction}
            submitLabel="Create affiliate"
            cancelHref="/affiliates"
            managers={lockManager ? undefined : managers}
            lockManager={lockManager}
          />
          <section className={styles.card} aria-labelledby="aff-next-title">
            <h2 className={styles.cardTitle} id="aff-next-title">
              After you create it
            </h2>
            <ol className={styles.steps}>
              {NEXT_STEPS.map((step, index) => (
                <li key={step.title} className={styles.step}>
                  <span className={styles.stepNum} aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className={styles.stepText}>
                    <b>{step.title}</b>
                    <span>{step.detail}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </ClearAdminShell>
  );
}
