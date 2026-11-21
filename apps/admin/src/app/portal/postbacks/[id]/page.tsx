import { listAffiliatePostbackLogs, listAffiliatePostbacks } from '@/lib/affiliate-portal/portal-service';
import { postbackEditPath } from '@/lib/affiliate-portal/postbacks-view';
import { PortalPostbackConfigureScreen } from '../configure-screen';
import { loadPostbacksPage } from '../load';

/** /portal/postbacks/[id] — edit one of the affiliate's own endpoints (others are "not found"). */
export default async function PortalPostbackEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { shell, affiliateId, timezone, campaigns } = await loadPostbacksPage(
    'affiliate.postbacks.manage_self',
    postbackEditPath(id),
    'Edit endpoint',
  );
  const [query, configs, logs] = await Promise.all([
    searchParams,
    listAffiliatePostbacks(affiliateId),
    listAffiliatePostbackLogs(affiliateId),
  ]);
  return (
    <PortalPostbackConfigureScreen
      shell={shell}
      editId={id}
      error={query.error}
      affiliateId={affiliateId}
      timezone={timezone}
      configs={configs}
      logs={logs}
      campaigns={campaigns}
    />
  );
}
