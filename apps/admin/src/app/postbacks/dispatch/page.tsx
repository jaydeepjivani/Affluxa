import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { PostbackLog } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listPostbackConfigs, listPostbackLogs } from '@/lib/postbacks/postback-service';
import { loadAssignmentRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { logSummary, OUTCOME_TONE } from '@/lib/postbacks/postback-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { PostbackDispatchForm, type DispatchRecentAttempt } from '@/components/postback-dispatch-form';
import { dispatchPostbackAction } from '../actions';
import ui from '../../clear-ui.module.css';

type Params = {
  error?: string;
  dispatched?: string;
  outcome?: string;
  /** Optional prefills (e.g. "Re-run" from the logs). */
  config?: string;
  event_type?: string;
  external_lead_id?: string;
};
type SearchParams = Promise<Params>;
type ConfigsResult = Awaited<ReturnType<typeof listPostbackConfigs>>;

export default async function PostbackDispatchPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  let profile;
  try {
    profile = await requirePermission('leads.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const [configs, logs, refs, locale] = await Promise.all([
    listPostbackConfigs(),
    listPostbackLogs().catch(() => null),
    loadAssignmentRefs().catch(() => null),
    loadAdminLocale(),
  ]);
  const names: Record<string, string> = {};
  for (const affiliate of refs?.affiliates ?? []) names[affiliate.id] = affiliate.name;
  if (refs?.campaigns.ok) for (const campaign of refs.campaigns.value) names[campaign.id] = campaign.name;

  return (
    <PostbackDispatchScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      params={params}
      configs={configs}
      recent={recentAttempts(logs && logs.ok ? logs.value : [], locale.timezone)}
      names={names}
      action={dispatchPostbackAction}
    />
  );
}

/** Latest five attempts per config, formatted on the server. */
function recentAttempts(logs: PostbackLog[], timezone: string): Record<string, DispatchRecentAttempt[]> {
  const recent: Record<string, DispatchRecentAttempt[]> = {};
  for (const log of logs) {
    const list = (recent[log.postback_config_id] ??= []);
    if (list.length < 5) {
      list.push({ id: log.id, outcome: log.outcome, summary: logSummary(log), when: formatAffiliateDateTime(log.created_at, timezone) });
    }
  }
  return recent;
}

export function PostbackDispatchScreen({
  user,
  brand,
  params,
  configs,
  recent,
  names,
  action,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  params: Params;
  configs: ConfigsResult;
  recent: Record<string, DispatchRecentAttempt[]>;
  names: Record<string, string>;
  action: (formData: FormData) => Promise<void>;
}) {
  const outcomeTone = OUTCOME_TONE[params.outcome ?? ''];
  const outcomeBad = outcomeTone === 'tone-bad';
  return (
    <ClearAdminShell
      brand={brand}
      activeHref="/postbacks"
      user={user}
      crumbs={[{ label: 'Traffic' }, { label: 'Postbacks', href: '/postbacks' }, { label: 'Manual dispatch' }]}
    >
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Manual dispatch</h1>
            <p className={ui.lede}>Admin test dispatch against a configured postback. Attempts are logged with redacted URLs.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/postbacks" className={ui.btn}>
              Configured postbacks
            </Link>
            <Link href="/postbacks/logs" className={ui.btn}>
              Dispatch logs
            </Link>
          </div>
        </header>
        {params.error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Dispatch failed</b>
            <span>{params.error}</span>
          </div>
        ) : null}
        {params.dispatched ? (
          <p className={`${ui.banner} ${outcomeBad ? ui.bannerBad : ui.bannerOk}`} role="status">
            <span>Dispatch recorded ({params.outcome}).</span>
            <Link href="/postbacks/logs" className={`${ui.cardLink} ${ui.pushRight}`}>
              View logs →
            </Link>
          </p>
        ) : null}
        {!configs.ok ? (
          <div className={ui.errorBox} role="alert">
            <b>Unable to load configs</b>
            <p>{configs.error}</p>
          </div>
        ) : configs.value.length === 0 ? (
          <section className={ui.card}>
            <div className={ui.empty}>
              <b>No postbacks configured</b>
              <p>Create a postback before running a manual dispatch.</p>
              <Link href="/postbacks/new" className={ui.btnPrimary}>
                Add new postback
              </Link>
            </div>
          </section>
        ) : (
          <PostbackDispatchForm
            action={action}
            configs={configs.value}
            recent={recent}
            names={names}
            defaults={{ config: params.config, event_type: params.event_type, external_lead_id: params.external_lead_id }}
            error={params.error}
          />
        )}
      </div>
    </ClearAdminShell>
  );
}
