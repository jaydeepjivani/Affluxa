import type { PortalContext } from '@/lib/affiliate-portal/portal-page';
import { listAffiliateOwnLinks } from '@/lib/affiliate-portal/portal-service';
import { firstName, greetingFor } from '@/lib/format';

export type PortalShellProps = {
  user: { name: string; email?: string | null };
  company: { name: string; detail?: string };
  brand: string;
  greeting: string;
};

/**
 * PortalShell props for the invoices / profile / settings / help pages. The sidebar
 * detail matches the other portal pages: "N active campaigns · EUR" (own links only).
 */
export async function loadPortalShellProps(ctx: PortalContext): Promise<PortalShellProps> {
  const links = await listAffiliateOwnLinks(ctx.profile.affiliate_id).catch(() => null);
  const count = links?.ok ? new Set(links.value.campaigns.map((c) => c.campaign_id)).size : null;
  return {
    user: ctx.user,
    company: {
      name: ctx.company.name,
      detail: count == null ? ctx.currency : `${count} active campaign${count === 1 ? '' : 's'} · ${ctx.currency}`,
    },
    brand: ctx.brand,
    greeting: `${greetingFor(ctx.timezone)}, ${firstName(ctx.user.name)}`,
  };
}
