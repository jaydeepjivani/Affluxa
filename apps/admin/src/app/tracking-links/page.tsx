import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  TextField,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { listTrackingLinks } from '@/lib/tracking/tracking-link-service';
import { UrlMacroHints } from '@/components/url-macro-hints';
import { createTrackingLinkAction } from './actions';

type SearchParams = Promise<{ error?: string; saved?: string; click_id?: string }>;

export default async function TrackingLinksPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  try {
    await requirePermission('leads.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const result = await listTrackingLinks();

  return (
    <AdminShell>
      <PageHeader
        title="Tracking Links"
        description="Generate campaign/affiliate links with locked attribution and click IDs."
      />

      {params.error ? (
        <ErrorState title="Could not generate link" detail={params.error} />
      ) : null}
      {params.saved ? (
        <p role="status">Link generated{params.click_id ? ` (${params.click_id})` : ''}.</p>
      ) : null}

      <form
        action={createTrackingLinkAction}
        style={{
          display: 'grid',
          gap: '0.75rem',
          maxWidth: '40rem',
          marginBottom: '2rem',
        }}
      >
        <TextField
          label="Base URL (https)"
          name="base_url"
          required
          placeholder="https://go.example.com/offer?sub={sub1}"
        />
        <UrlMacroHints kind="tracking" targetInputName="base_url" />
        <TextField label="Affiliate ID (UUID)" name="affiliate_id" required />
        <TextField label="Campaign ID (UUID)" name="campaign_id" required />
        <TextField label="Sub1" name="sub1" />
        <TextField label="Sub2" name="sub2" />
        <TextField label="Sub3" name="sub3" />
        <TextField label="Sub4" name="sub4" />
        <TextField label="Sub5" name="sub5" />
        <TextField label="Source" name="source" />
        <Button type="submit">Generate link</Button>
      </form>

      {!result.ok ? (
        <ErrorState title="Unable to load links" detail={result.error} />
      ) : result.value.length === 0 ? (
        <EmptyState
          title="No generated links yet"
          detail="Create a tracking link for an affiliate/campaign pair."
        />
      ) : (
        <DataTable
          caption="Generated tracking links"
          headers={['Click ID', 'Affiliate', 'Campaign', 'URL', 'Created']}
        >
          {result.value.map((row) => (
            <tr key={row.id}>
              <td style={{ padding: '0.5rem' }}>{row.click_id}</td>
              <td style={{ padding: '0.5rem' }}>
                <code>{row.affiliate_id.slice(0, 8)}…</code>
              </td>
              <td style={{ padding: '0.5rem' }}>
                <code>{row.campaign_id.slice(0, 8)}…</code>
              </td>
              <td style={{ padding: '0.5rem', wordBreak: 'break-all' }}>
                <a href={row.generated_url}>{row.generated_url}</a>
              </td>
              <td style={{ padding: '0.5rem' }}>{row.created_at}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </AdminShell>
  );
}
