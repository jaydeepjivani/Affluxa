import Link from 'next/link';
import type { AffiliateProfileView } from '@affluxa/shared';
import { requirePortalPage } from '@/lib/affiliate-portal/portal-page';
import { getAffiliateProfile } from '@/lib/affiliate-portal/portal-service';
import { companyRows, initialsFor, passwordErrorText, statusText } from '@/lib/affiliate-portal/profile-view';
import { PortalShell } from '@/components/portal-shell';
import { PortalDisplayNameForm, PortalPasswordForm } from '@/components/portal-profile-forms';
import { changePasswordAction, updateDisplayNameAction } from './actions';
import { loadPortalShellProps, type PortalShellProps } from './shell-props';
import ui from '../../clear-ui.module.css';
import styles from './page.module.css';

/** Canonical copy: apps/affiliate/src/screens/ProfileScreen.ts (profileCopy). */
const DESCRIPTION = 'Update display name and password. Company name, email and address are read-only.';

type Query = { saved?: string; error?: string; form?: string };
type Action = (formData: FormData) => Promise<void>;
type ProfileResult = { ok: true; value: AffiliateProfileView } | { ok: false; error: string; status?: number };

export default async function PortalProfilePage({ searchParams }: { searchParams: Promise<Query> }) {
  // Same permission as GET/PUT /api/affiliate/profile.
  const ctx = await requirePortalPage('affiliate.profile.update_self', '/portal/profile');
  const query = await searchParams;
  const result = await getAffiliateProfile(ctx.profile);

  return (
    <PortalProfileScreen
      shell={await loadPortalShellProps(ctx)}
      result={result}
      query={query}
      actions={{ updateName: updateDisplayNameAction, changePassword: changePasswordAction }}
    />
  );
}

export function PortalProfileScreen({
  shell,
  result,
  query,
  actions,
}: {
  shell: PortalShellProps;
  result: ProfileResult;
  query: Query;
  actions: { updateName: Action; changePassword: Action };
}) {
  const product = shell.brand || 'Affluxa';
  const profileError = query.error && query.form !== 'password' ? query.error : null;
  const passwordError = query.error && query.form === 'password' ? passwordErrorText(query.error) : null;

  let body;
  if (!result.ok) {
    body = (
      <div className={ui.errorBox} role="alert">
        <b>We couldn&apos;t load your profile</b>
        <p>Try again in a moment. If this keeps happening, contact your {product} account manager.</p>
        <p className={ui.sub}>{result.error}</p>
      </div>
    );
  } else {
    const profile = result.value;
    const name = profile.display_name || profile.email || 'Partner';
    body = (
      <div className={ui.split}>
        <div className={ui.col}>
          <section className={ui.card} aria-labelledby="pf-details">
            <h2 className={ui.cardTitle} id="pf-details">
              Your details
            </h2>
            <div className={styles.identity}>
              <span className={styles.avatar} aria-hidden="true">
                {initialsFor(name)}
              </span>
              <b>{name}</b>
              <span className={styles.identityMeta}>
                <span>{profile.email ?? 'No email'}</span>
                <span aria-hidden="true">·</span>
                <span>{profile.role}</span>
                <span className={`${ui.pill} ${ui[profile.is_active ? 'tone-active' : 'tone-inactive']}`}>{profile.is_active ? 'Active' : 'Inactive'}</span>
              </span>
            </div>
            {profileError ? (
              <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
                <b>Couldn&apos;t save.</b>
                <span>{profileError}</span>
              </p>
            ) : null}
            <PortalDisplayNameForm key={profile.display_name ?? ''} action={actions.updateName} saved={profile.display_name ?? ''} email={profile.email} product={product} />
          </section>

          <section className={ui.card} aria-labelledby="pf-password" id="password">
            <h2 className={ui.cardTitle} id="pf-password">
              Change password
            </h2>
            <p className={ui.note}>Use 10–128 characters, different from your current password.</p>
            {passwordError ? (
              <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
                <b>Couldn&apos;t change password.</b>
                <span>{passwordError}</span>
              </p>
            ) : null}
            <PortalPasswordForm key={`${query.saved ?? ''}-${query.error ?? ''}`} action={actions.changePassword} />
          </section>
        </div>

        <div className={ui.col}>
          <section className={ui.card} aria-labelledby="pf-company">
            <div className={ui.cardHead}>
              <h2 className={ui.cardTitle} id="pf-company">
                Company
              </h2>
              <span className={styles.lock}>
                <span aria-hidden="true">🔒</span> Managed by {product}
              </span>
            </div>
            <dl className={ui.kv}>
              {companyRows(profile.company).map((row) => (
                <FragmentRow key={row.label} label={row.label} value={row.value} />
              ))}
            </dl>
            <p className={ui.note}>To change company details, contact your {product} account manager.</p>
          </section>

          <section className={ui.card} aria-labelledby="pf-account">
            <h2 className={ui.cardTitle} id="pf-account">
              Account
            </h2>
            <dl className={ui.kv}>
              <dt>Role</dt>
              <dd>{profile.role}</dd>
              <dt>Account status</dt>
              <dd>{profile.is_active ? 'Active' : 'Inactive'}</dd>
              <dt>Company status</dt>
              <dd>{statusText(profile.company.status)}</dd>
            </dl>
          </section>

          <Link href="/portal/settings" className={`${ui.card} ${styles.linkCard}`}>
            <b>Notifications &amp; settings</b>
            <span>WhatsApp alerts, region &amp; format, security →</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <PortalShell activeHref="/portal/profile" user={shell.user} company={shell.company} brand={shell.brand} greeting={shell.greeting}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Profile</h1>
            <p className={ui.lede}>{DESCRIPTION}</p>
          </div>
        </header>

        {query.saved === 'profile' ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            <b>Profile updated.</b>
            <span>Your display name shows across the portal.</span>
          </p>
        ) : null}
        {query.saved === 'password' ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            <b>Password changed.</b>
            <span>Use it next time you sign in on any device.</span>
          </p>
        ) : null}

        {body}
      </div>
    </PortalShell>
  );
}

function FragmentRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}
