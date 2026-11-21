import { listAffiliatePostbacks } from '@/lib/affiliate-portal/portal-service';
import { POSTBACKS_NEW_PATH } from '@/lib/affiliate-portal/postbacks-view';
import { PortalPostbackConfigureScreen } from '../configure-screen';
import { loadPostbacksPage } from '../load';

/** /portal/postbacks/new — add one of the affiliate's own endpoints. */
export default async function PortalPostbackNewPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { shell, affiliateId, timezone, campaigns } = await loadPostbacksPage(
    'affiliate.postbacks.manage_self',
    POSTBACKS_NEW_PATH,
    'New endpoint',
  );
  const [params, configs] = await Promise.all([searchParams, listAffiliatePostbacks(affiliateId)]);
  return (
    <PortalPostbackConfigureScreen
      shell={shell}
      editId={null}
      error={params.error}
      affiliateId={affiliateId}
      timezone={timezone}
      configs={configs}
      logs={null}
      campaigns={campaigns}
    />
  );
}
