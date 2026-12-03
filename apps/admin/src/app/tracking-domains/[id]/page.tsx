import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { VerifyDomainButton } from '@/components/verify-domain-button';
import { chooseCnameTarget, trackingVerificationName, usableCnameTarget } from '@affluxa/shared';
import { getTrackingDomain } from '@/lib/tracking-domains/domain-service';
import { lookupCname } from '@/lib/tracking-domains/domain-probes';
import ui from '../../clear-ui.module.css';
import { disableTrackingDomainAction, updateTrackingDomainAction } from '../actions';

type PageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; saved?: string; checked?: string }> };

export default async function TrackingDomainDetailPage({ params, searchParams }: PageProps) {
  let profile;
  try {
    profile = await requirePermission('campaigns.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') redirect('/login');
    redirect('/login?error=forbidden');
  }
  const [{ id }, query, locale] = await Promise.all([params, searchParams, loadAdminLocale()]);
  const result = await getTrackingDomain(id);
  if (!result.ok) {
    return (
      <ClearAdminShell
        brand={locale.brand}
        activeHref="/tracking-domains"
        user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
        crumbs={[{ label: 'Tracking domains', href: '/tracking-domains' }, { label: 'Domain' }]}
      >
        <div className={ui.page}>
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Domain unavailable</b>
            <span>{result.error}</span>
          </div>
        </div>
      </ClearAdminShell>
    );
  }
  const domain = result.value;
  const observedCnames = await lookupCname(domain.hostname);
  const cnameTarget = chooseCnameTarget({
    stored: domain.cname_target,
    observed: observedCnames,
    env: process.env,
  });
  const placeholderTarget = !usableCnameTarget(domain.cname_target);
  const banner = query.error
    ? { ok: false, title: 'Action failed', text: query.error }
    : query.saved
      ? { ok: true, title: 'Saved', text: 'Domain updated.' }
      : query.checked
        ? { ok: true, title: domain.check_report?.ready ? 'Ready' : 'Not ready', text: 'Verification finished.' }
        : null;

  return (
    <ClearAdminShell
      brand={locale.brand}
      activeHref="/tracking-domains"
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      crumbs={[{ label: 'Tracking domains', href: '/tracking-domains' }, { label: domain.hostname }]}
    >
      <div className={ui.page}>
        <Link href="/tracking-domains" className={ui.back}>
          ← Back to list
        </Link>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>{domain.hostname}</h1>
            <p className={ui.lede}>
              {domain.status === 'active' ? 'Ready for campaigns.' : domain.status === 'disabled' ? 'Disabled.' : 'Not ready until every check passes.'}
            </p>
          </div>
          <DeleteRecordButton resource="tracking-domains" id={domain.id} name={domain.hostname} kind="tracking domain" redirectTo="/tracking-domains" />
        </header>
        {banner ? (
          <div className={`${ui.banner} ${banner.ok ? ui.bannerOk : ui.bannerBad}`} role={banner.ok ? 'status' : 'alert'}>
            <b>{banner.title}</b>
            <span>{banner.text}</span>
          </div>
        ) : null}
        <section className={ui.card}>
          <h2 className={ui.cardTitle}>DNS records</h2>
          <p className={ui.note}>
            Keep one CNAME on {domain.hostname}. If Vercel asks for a CNAME on that same name, edit this record and set its target to {cnameTarget}. A second CNAME is rejected by DNS. Put the TXT on the other name below.
            {placeholderTarget ? ` ${domain.cname_target} is not a hostname.` : ''}
          </p>
          <dl>
            <dt>CNAME</dt>
            <dd className={ui.mono}>
              {domain.hostname} → {cnameTarget}
            </dd>
            <dt>TXT</dt>
            <dd className={ui.mono}>
              {trackingVerificationName(domain.hostname)} → {domain.verification_token}
            </dd>
          </dl>
          <p className={ui.sub}>Last check {domain.last_checked_at ? formatAffiliateDateTime(domain.last_checked_at, locale.timezone) : 'never'} · {locale.timezone}</p>
          <VerifyDomainButton domainId={domain.id} initial={domain.check_report} />
        </section>
        <form action={updateTrackingDomainAction} className={ui.card}>
          <input type="hidden" name="id" value={domain.id} />
          <label className={ui.field} htmlFor="td-label">
            Label
            <input id="td-label" name="label" defaultValue={domain.label} maxLength={200} className={ui.input} />
          </label>
          <label className={ui.field} htmlFor="td-cname">
            CNAME target
            <input id="td-cname" name="cname_target" defaultValue={cnameTarget} className={ui.input} />
          </label>
          <label className={ui.field}>
            <input type="checkbox" name="is_default" defaultChecked={domain.is_default} /> Default domain
          </label>
          <button type="submit" className={ui.btn}>
            Save details
          </button>
        </form>
        <form action={disableTrackingDomainAction}>
          <input type="hidden" name="id" value={domain.id} />
          <button type="submit" className={ui.btn}>
            {domain.status === 'disabled' ? 'Enable domain' : 'Disable domain'}
          </button>
        </form>
      </div>
    </ClearAdminShell>
  );
}
