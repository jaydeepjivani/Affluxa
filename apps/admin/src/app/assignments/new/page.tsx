import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  TextField,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { createClient } from '@/lib/supabase/server';
import { listCampaigns } from '@/lib/campaigns/campaign-service';
import { upsertAssignmentAction } from '../actions';

type SearchParams = Promise<{ error?: string }>;

export default async function NewAssignmentPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('campaigns.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const supabase = await createClient();
  const [{ data: affiliates }, campaigns] = await Promise.all([
    supabase
      .from('affiliate_companies')
      .select('id, name, status')
      .order('name', { ascending: true }),
    listCampaigns({ pageSize: '100' }),
  ]);

  return (
    <AdminShell>
      <PageHeader
        title="Assign campaign"
        description="Link an affiliate to a campaign. Changes are audited."
        actions={<Link href="/assignments">Back</Link>}
      />
      {params.error ? (
        <ErrorState title="Could not save assignment" detail={params.error} />
      ) : null}
      {!campaigns.ok ? (
        <ErrorState title="Campaigns unavailable" detail={campaigns.error} />
      ) : (affiliates?.length ?? 0) === 0 || campaigns.value.items.length === 0 ? (
        <EmptyState
          title="Need affiliates and campaigns"
          detail="Create at least one affiliate company and one campaign first."
        />
      ) : (
        <form
          action={upsertAssignmentAction}
          style={{ display: 'grid', gap: '0.85rem', maxWidth: '36rem' }}
        >
          <label style={{ display: 'grid', gap: '0.35rem' }}>
            <span>Affiliate</span>
            <select name="affiliate_id" required defaultValue="">
              <option value="" disabled>
                Select affiliate
              </option>
              {affiliates!.map((affiliate) => (
                <option key={affiliate.id} value={affiliate.id}>
                  {affiliate.name} ({affiliate.status})
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'grid', gap: '0.35rem' }}>
            <span>Campaign</span>
            <select name="campaign_id" required defaultValue="">
              <option value="" disabled>
                Select campaign
              </option>
              {campaigns.value.items.map((campaign) => (
                <option key={campaign.id} value={campaign.id}>
                  {campaign.name} ({campaign.status})
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'grid', gap: '0.35rem' }}>
            <span>Status</span>
            <select name="status" defaultValue="active">
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
          <TextField label="Payout override amount" name="payout_amount" type="number" step="0.01" min="0" />
          <TextField label="Payout currency override" name="payout_currency" placeholder="USD" />
          <label style={{ display: 'grid', gap: '0.35rem' }}>
            <span>Payout model override</span>
            <select name="payout_model" defaultValue="">
              <option value="">Use campaign default</option>
              <option value="CPL">CPL</option>
              <option value="CPA">CPA</option>
              <option value="RevShare">RevShare</option>
              <option value="fixed">fixed</option>
            </select>
          </label>
          <TextField
            label="Permissions JSON"
            name="permissions"
            defaultValue="{}"
          />
          <label style={{ display: 'grid', gap: '0.35rem' }}>
            <span>Notes</span>
            <textarea name="notes" rows={3} />
          </label>
          <Button type="submit">Save assignment</Button>
        </form>
      )}
    </AdminShell>
  );
}
