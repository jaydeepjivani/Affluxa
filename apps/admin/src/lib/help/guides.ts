/**
 * Operator how-to guides for every admin menu (and the affiliate portal).
 * Content is static so Help screens stay fast and permission-light.
 */

export type GuideStep = {
  title: string;
  detail: string;
};

export type GuideLink = {
  slug: string;
  label: string;
  why: string;
};

export type Guide = {
  slug: string;
  title: string;
  eyebrow: string;
  summary: string;
  menuPath: string;
  /** Admin screen to open, if any. */
  openHref?: string;
  group: GuideGroupId;
  setup: GuideStep[];
  howItWorks: GuideStep[];
  linked: GuideLink[];
  tips: string[];
};

export const GUIDE_GROUPS = [
  {
    id: 'start',
    label: 'Start here',
    description: 'The end-to-end path from campaign setup to payout.',
  },
  {
    id: 'partners',
    label: 'Partners',
    description: 'Affiliates and who can promote which campaign.',
  },
  {
    id: 'campaigns',
    label: 'Campaigns',
    description: 'Offers, landing pages, and tracking parameter maps.',
  },
  {
    id: 'traffic',
    label: 'Traffic',
    description: 'Links, rotators, leads, and postback firing.',
  },
  {
    id: 'messaging',
    label: 'Messaging',
    description: 'WhatsApp sold-lead alerts and delivery history.',
  },
  {
    id: 'finance',
    label: 'Finance',
    description: 'Monthly settlements, uploads, and payment status.',
  },
  {
    id: 'insight',
    label: 'Insight & platform',
    description: 'Reports, integrations, branding, and audit.',
  },
] as const;

export type GuideGroupId = (typeof GUIDE_GROUPS)[number]['id'];

export const WORKFLOW_STEPS = [
  {
    n: 1,
    title: 'Create the campaign',
    slug: 'campaigns',
    detail: 'Name, payout, status, caps, and regions.',
  },
  {
    n: 2,
    title: 'Approve landing pages',
    slug: 'landing-pages',
    detail: 'HTTPS destinations tied to that campaign.',
  },
  {
    n: 3,
    title: 'Map parameters',
    slug: 'campaign-parameters',
    detail: 'click_id, affiliate_id, sub-IDs, and macros.',
  },
  {
    n: 4,
    title: 'Add & assign affiliates',
    slug: 'assignments',
    detail: 'Partner accounts, then campaign access.',
  },
  {
    n: 5,
    title: 'Issue tracking links',
    slug: 'tracking-links',
    detail: 'Or rotators for weighted destinations.',
  },
  {
    n: 6,
    title: 'Traffic becomes leads',
    slug: 'leads',
    detail: 'CI4 syncs status, payout, and attribution.',
  },
  {
    n: 7,
    title: 'Notify & settle',
    slug: 'invoices',
    detail: 'Postbacks, WhatsApp, invoices, payments.',
  },
] as const;

export const GUIDES: readonly Guide[] = [
  {
    slug: 'getting-started',
    title: 'Getting started',
    eyebrow: 'Operator playbook',
    summary:
      'How Affluxa menus fit together: campaigns, partners, tracking, leads, messaging, and finance in one path.',
    menuPath: 'Help → Getting started',
    group: 'start',
    setup: [
      {
        title: 'Sign in as admin',
        detail:
          'Use an admin, super admin, or employee account and the same email and password form. Employees only see the modules assigned to them. Affiliates use the partner portal and never see lead PII.',
      },
      {
        title: 'Confirm system defaults',
        detail:
          'Open System Configuration for timezone, currency, branding, and maintenance mode before generating invoices or reports.',
      },
      {
        title: 'Connect CI4 (if live)',
        detail:
          'Create an integration, copy the webhook docs, and point the CI4 outbox at Affluxa so leads sync securely.',
      },
    ],
    howItWorks: [
      {
        title: 'Campaigns own the offer',
        detail:
          'A campaign holds payout rules and status. Landing pages and parameter profiles hang off that campaign.',
      },
      {
        title: 'Assignments unlock partners',
        detail:
          'Affiliates only see campaigns you assign as active. Tracking links lock affiliate_id + campaign_id so attribution cannot be spoofed.',
      },
      {
        title: 'Traffic in → money out',
        detail:
          'Clicks use tracking links or rotators. CI4 accepts leads. Affluxa projects them for admin review, postbacks, WhatsApp, invoices, and payments.',
      },
    ],
    linked: [
      { slug: 'campaigns', label: 'Campaigns', why: 'Create the offer first' },
      { slug: 'affiliates', label: 'Affiliates', why: 'Onboard partners' },
      { slug: 'assignments', label: 'Assignments', why: 'Grant campaign access' },
      { slug: 'tracking-links', label: 'Tracking links', why: 'Give partners click URLs' },
      { slug: 'integrations', label: 'Integrations', why: 'Sync leads from CI4' },
    ],
    tips: [
      'Follow the numbered workflow on the Help hub — skipping landing-page approval or assignment blocks usable links.',
      'Use Audit Logs after sensitive changes (payouts, assignments, system settings).',
    ],
  },
  {
    slug: 'dashboard',
    title: 'Dashboard',
    eyebrow: 'Overview',
    summary:
      'At-a-glance platform performance: leads, sell rate, finance, rotator clicks, and WhatsApp activity for a chosen period.',
    menuPath: 'Overview → Dashboard',
    openHref: '/dashboard',
    group: 'insight',
    setup: [
      {
        title: 'Need reports.read',
        detail: 'Any admin role with reporting access can open the dashboard.',
      },
      {
        title: 'Pick a period',
        detail: 'Switch Today / This week / This month / All time. Totals use the platform reporting timezone.',
      },
    ],
    howItWorks: [
      {
        title: 'Aggregates only',
        detail:
          'The dashboard summarizes synchronized lead, rotator, WhatsApp, and finance data. It does not list customer rows.',
      },
      {
        title: 'Export when needed',
        detail: 'CSV export is available for the same summary when you have reports.export.',
      },
    ],
    linked: [
      { slug: 'reports', label: 'Reports', why: 'Deeper breakdowns' },
      { slug: 'leads', label: 'Leads', why: 'Row-level admin inspection' },
      { slug: 'system', label: 'System', why: 'Timezone & currency defaults' },
    ],
    tips: [
      'Empty period usually means CI4 has not synced yet — check Integrations and request logs.',
    ],
  },
  {
    slug: 'affiliates',
    title: 'Affiliates',
    eyebrow: 'Partners',
    summary:
      'Create and manage partner accounts: company profile, status, invitations, and internal notes.',
    menuPath: 'Partners → Affiliates',
    openHref: '/affiliates',
    group: 'partners',
    setup: [
      {
        title: 'Create the affiliate',
        detail:
          'Open Affiliates → New. Choose Adafftech or Adtekneka, then the contact email. The same email can be used on the other company. Signing in on that company’s site opens their dashboard.',
      },
      {
        title: 'Activate when ready',
        detail:
          'Keep suspended partners inactive so they cannot use the portal. Status changes are audited.',
      },
    ],
    howItWorks: [
      {
        title: 'Identity for tracking',
        detail:
          'Every tracking link and lead attribution keys off the affiliate record. Do not reuse accounts across companies.',
      },
      {
        title: 'Portal access',
        detail:
          'Active affiliates sign into the Expo portal to see aggregate performance, assigned links, postbacks, WhatsApp prefs, and invoices.',
      },
    ],
    linked: [
      { slug: 'assignments', label: 'Assignments', why: 'Grant campaigns next' },
      { slug: 'tracking-links', label: 'Tracking links', why: 'Issue click URLs' },
      { slug: 'affiliate-portal', label: 'Affiliate portal', why: 'What partners see' },
      { slug: 'invoices', label: 'Invoices', why: 'Monthly settlements' },
    ],
    tips: [
      'Internal notes are admin-only — never exposed to the partner.',
      'Suspend before unassigning if you need an immediate traffic stop.',
    ],
  },
  {
    slug: 'employees',
    title: 'Employees',
    eyebrow: 'Partners',
    summary:
      'Create admin and employee logins with email and password. Employees see only the modules you assign.',
    menuPath: 'Partners → Employees',
    openHref: '/employees',
    group: 'partners',
    setup: [
      {
        title: 'Create the account',
        detail:
          'Employees → New. Enter name, company name, email, and a password of at least 8 characters. Choose Admin for full operational access, or Employee and tick the modules they may use.',
      },
      {
        title: 'They sign in on the same page',
        detail:
          'The person uses Sign in with that email and password. No separate invite step. Inactive accounts are rejected.',
      },
    ],
    howItWorks: [
      {
        title: 'Menus follow the grants',
        detail:
          'After login the sidebar lists only screens covered by the assigned permissions. Opening any other address is refused.',
      },
      {
        title: 'Profile is separate from role',
        detail:
          'Each person can change their own name, company name, email, and password from their profile. Role, status, and permissions stay with someone who can manage employees.',
      },
    ],
    linked: [
      { slug: 'audit-logs', label: 'Audit logs', why: 'Create and permission changes' },
      { slug: 'getting-started', label: 'Getting started', why: 'What each menu is for' },
    ],
    tips: [
      'Keep at least one active super admin.',
      'Leave the password blank when editing if you do not want to replace it.',
    ],
  },
  {
    slug: 'campaigns',
    title: 'Campaigns',
    eyebrow: 'Campaigns',
    summary:
      'Define the offer: vertical, payout model, caps, regions, schedule, and lifecycle status from draft to archived.',
    menuPath: 'Campaigns → Campaigns',
    openHref: '/campaigns',
    group: 'campaigns',
    setup: [
      {
        title: 'Create a draft campaign',
        detail:
          'Campaigns → New campaign. Set name, vertical/category, payout amount/currency/model (CPL, CPA, RevShare, fixed), caps, and allowed regions.',
      },
      {
        title: 'Activate when destinations exist',
        detail:
          'Move draft → active only after at least one approved landing page (and usually a parameter profile) is ready.',
      },
      {
        title: 'Pause or archive carefully',
        detail:
          'Paused campaigns stop new promotions; archived is terminal. Confirm before archive.',
      },
    ],
    howItWorks: [
      {
        title: 'Parent of landing pages & params',
        detail:
          'Landing pages and campaign parameter profiles require a campaign. Assignments and tracking links also require an active campaign context.',
      },
      {
        title: 'Optional CI4 campaign ID',
        detail:
          'Store the external campaign identifier so ingest can reconcile Affluxa campaigns with CI4.',
      },
    ],
    linked: [
      { slug: 'landing-pages', label: 'Landing pages', why: 'Register destinations' },
      { slug: 'campaign-parameters', label: 'Parameters', why: 'Macro / query maps' },
      { slug: 'assignments', label: 'Assignments', why: 'Who can promote it' },
      { slug: 'tracking-links', label: 'Tracking links', why: 'Affiliate click URLs' },
    ],
    tips: [
      'Currency and timezone for reporting come from System Configuration unless overridden on the record.',
      'Caps here are commercial metadata — rotator daily accepted caps live under Link Rotators.',
    ],
  },
  {
    slug: 'landing-pages',
    title: 'Landing pages',
    eyebrow: 'Campaigns',
    summary:
      'Approve HTTPS destinations for a campaign. Only approved, non-down pages can be used for traffic.',
    menuPath: 'Campaigns → Landing Pages',
    openHref: '/landing-pages',
    group: 'campaigns',
    setup: [
      {
        title: 'Pick the campaign',
        detail: 'Each landing page belongs to exactly one campaign.',
      },
      {
        title: 'Add an https destination',
        detail:
          'URLs must be absolute https, with no credentials and no private/localhost hosts (SSRF hardening).',
      },
      {
        title: 'Approve before traffic',
        detail:
          'Status must be approved and health must not be down before the page is assignable to rotators or production use.',
      },
    ],
    howItWorks: [
      {
        title: 'Registry, not the host',
        detail:
          'Affluxa stores metadata and validates destinations. The actual HTML/app still lives on your landing host.',
      },
      {
        title: 'Feeds rotators',
        detail:
          'Link rotators send traffic to approved destinations (or explicit https URLs that pass the same validation).',
      },
    ],
    linked: [
      { slug: 'campaigns', label: 'Campaigns', why: 'Parent offer' },
      { slug: 'campaign-parameters', label: 'Parameters', why: 'Query macros on destinations' },
      { slug: 'rotators', label: 'Link rotators', why: 'Weighted multi-destination traffic' },
      { slug: 'tracking-links', label: 'Tracking links', why: 'Direct affiliate links' },
    ],
    tips: [
      'Mark unhealthy or disabled when a page is broken so rotators stop selecting it.',
    ],
  },
  {
    slug: 'campaign-parameters',
    title: 'Campaign parameters',
    eyebrow: 'Campaigns',
    summary:
      'Named mapping profiles that define how click_id, affiliate_id, campaign_id, and sub-IDs appear on destination URLs.',
    menuPath: 'Campaigns → Campaign Parameters',
    openHref: '/campaign-parameters',
    group: 'campaigns',
    setup: [
      {
        title: 'Create a profile for the campaign',
        detail:
          'Campaign Parameters → New. Name the profile and attach it to the campaign you are launching.',
      },
      {
        title: 'Map destination query keys',
        detail:
          'Map canonical tracking fields and approved macros. Reserved/internal keys (role, secret, token, lead/customer fields) are blocked.',
      },
      {
        title: 'Preview the URL',
        detail: 'Use the URL preview helpers before you generate live tracking links.',
      },
    ],
    howItWorks: [
      {
        title: 'Preserves attribution',
        detail:
          'Correct mappings keep affiliate, campaign, and click identity through redirect and CI4 lead submission.',
      },
      {
        title: 'Shared with rotators',
        detail:
          'Rotator destinations can also carry parameter macros; unknown macros fail closed.',
      },
    ],
    linked: [
      { slug: 'campaigns', label: 'Campaigns', why: 'Profile parent' },
      { slug: 'landing-pages', label: 'Landing pages', why: 'Where params land' },
      { slug: 'tracking-links', label: 'Tracking links', why: 'Generated with locked IDs' },
      { slug: 'rotators', label: 'Rotators', why: 'Per-destination macros' },
    ],
    tips: [
      'Canonical params include click_id, affiliate_id, campaign_id, sub1–sub5, and source.',
    ],
  },
  {
    slug: 'assignments',
    title: 'Assignments',
    eyebrow: 'Partners',
    summary:
      'Connect affiliates to campaigns. Active assignments control portal visibility and who may receive tracking links.',
    menuPath: 'Partners → Assignments',
    openHref: '/assignments',
    group: 'partners',
    setup: [
      {
        title: 'Prerequisites',
        detail: 'Affiliate exists and campaign is ready (ideally active with approved landing pages).',
      },
      {
        title: 'Create the assignment',
        detail:
          'Assignments → New. Choose affiliate + campaign. Optionally set payout overrides and a permissions bag (reserved keys blocked).',
      },
      {
        title: 'Activate',
        detail:
          'Only active assignments appear in the affiliate portal. Unassign or deactivate to revoke access — actions are audited.',
      },
    ],
    howItWorks: [
      {
        title: 'Visibility gate',
        detail:
          'Affiliates SELECT only their own active assignments and related campaign metadata. Inactive history stays admin-only.',
      },
      {
        title: 'Before tracking links',
        detail:
          'Generate tracking links for affiliates who are assigned; otherwise partners cannot legitimately promote the offer.',
      },
    ],
    linked: [
      { slug: 'affiliates', label: 'Affiliates', why: 'Partner identity' },
      { slug: 'campaigns', label: 'Campaigns', why: 'Offer being assigned' },
      { slug: 'tracking-links', label: 'Tracking links', why: 'Issue links after assign' },
      { slug: 'affiliate-portal', label: 'Affiliate portal', why: 'Partner sees assigned offers' },
    ],
    tips: [
      'Prefer unassign + audit note over deleting history when ending a partnership.',
    ],
  },
  {
    slug: 'tracking-links',
    title: 'Tracking links',
    eyebrow: 'Traffic',
    summary:
      'Generate affiliate+campaign click URLs with locked attribution. Tampering cannot override affiliate identity.',
    menuPath: 'Traffic → Tracking Links',
    openHref: '/tracking-links',
    group: 'traffic',
    setup: [
      {
        title: 'Assign the affiliate first',
        detail: 'Confirm an active assignment for that campaign under Assignments.',
      },
      {
        title: 'Create the link',
        detail:
          'Tracking Links → Create. Select affiliate and campaign. Affluxa locks affiliate_id and campaign_id as 9-digit public codes, and issues a click_id.',
      },
      {
        title: 'Share with the partner',
        detail:
          'Copy the URL or let the affiliate pull assigned links from the portal Links screen. They place that URL in their own tracker, with their click-id macro on the parameter you will post back.',
      },
      {
        title: 'Test their link',
        detail:
          'Traffic → Test partner link. Paste the URL from their dashboard, not the Affluxa assignment link. Allow the pop-up. The test opens their link in your browser, shows the click id they appended, and can fire their postback with that id.',
      },
    ],
    howItWorks: [
      {
        title: 'Locked attribution',
        detail:
          'Extra query params cannot replace affiliate or campaign identity. Generations are audited.',
      },
      {
        title: 'Leads inherit the click',
        detail:
          'When CI4 accepts a lead with tracking context, Affluxa stores click/affiliate/campaign attribution on the lead projection.',
      },
    ],
    linked: [
      { slug: 'assignments', label: 'Assignments', why: 'Must be assigned first' },
      { slug: 'campaigns', label: 'Campaigns', why: 'Offer context' },
      { slug: 'campaign-parameters', label: 'Parameters', why: 'How IDs appear on LP URLs' },
      { slug: 'rotators', label: 'Rotators', why: 'Alternative multi-destination links' },
      { slug: 'leads', label: 'Leads', why: 'Attributed results' },
      { slug: 'affiliate-portal', label: 'Affiliate portal', why: 'Partners copy own links' },
      { slug: 'partner-link-test', label: 'Test partner link', why: 'Follow their tracker URL' },
    ],
    tips: [
      'Use rotators when one campaign needs weighted or capped destinations instead of a single landing URL.',
    ],
  },
  {
    slug: 'partner-link-test',
    title: 'Test partner link',
    eyebrow: 'Traffic',
    summary:
      'Open the tracking link from a partner’s own dashboard in your browser, see the click id they appended, and fire their postback with that id.',
    menuPath: 'Traffic → Test partner link',
    openHref: '/tracking-links/test',
    group: 'traffic',
    setup: [
      {
        title: 'Partner saves your offer URL',
        detail:
          'They put the Affluxa tracking link in their tracker, with their click-id macro on the parameter the postback will send back, usually sub1.',
      },
      {
        title: 'Paste their link',
        detail:
          'Traffic → Test partner link. Use the URL on their domain, not the Affluxa assignment link.',
      },
    ],
    howItWorks: [
      {
        title: 'Their click is the one that counts for them',
        detail:
          'Run test opens their link from the company domain in the address bar, so a test on either company site uses that site. Their tracker records the click. The Affluxa page answers with the landing URL and does not count a click. Fire postback sends the id they just recorded.',
      },
    ],
    linked: [
      { slug: 'tracking-links', label: 'Tracking links', why: 'The offer URL they embed' },
      { slug: 'postbacks', label: 'Postbacks', why: 'Template that receives the click id' },
    ],
    tips: [
      '{click_id} is Affluxa’s id. Their platform accepts the id that arrived on the link, often {sub1}.',
    ],
  },
  {
    slug: 'tracking-domains',
    title: 'Tracking domains',
    eyebrow: 'Traffic',
    summary:
      'Register a subdomain, prove DNS and TLS, then select it on a campaign so partner clicks are counted and redirected on that host.',
    menuPath: 'Traffic → Tracking Domains',
    openHref: '/tracking-domains',
    group: 'traffic',
    setup: [
      {
        title: 'Add the subdomain',
        detail: 'Tracking Domains → Add. Use a name such as go.brand.com, not the apex domain.',
      },
      {
        title: 'Publish DNS',
        detail:
          'Edit the one CNAME on the tracking name so it points at the target on the domain page, usually cname.vercel-dns.com. Do not add a second CNAME. Put the TXT on the separate name shown beside it.',
      },
      {
        title: 'Check and verify',
        detail:
          'Use Check and verify. The domain becomes selectable for live links only when hostname, CNAME, TXT, TLS, and reachability all pass. That check does not count as a click.',
      },
    ],
    howItWorks: [
      {
        title: 'Campaign chooses the host',
        detail:
          'On the campaign, pick an active domain. Partner links and generated tracking links use https://that-domain and ignore any other base URL.',
      },
      {
        title: 'Clicks and reports',
        detail:
          'A visit on the assigned domain records a rotator click for that partner and campaign, then redirects to the landing page. Reports group those clicks by domain. The partner sees only their own click total.',
      },
    ],
    linked: [
      { slug: 'campaigns', label: 'Campaigns', why: 'Select the domain' },
      { slug: 'assignments', label: 'Assignments', why: 'Partners who may use the link' },
      { slug: 'rotators', label: 'Rotators', why: 'Destination the click redirects to' },
      { slug: 'tracking-links', label: 'Tracking links', why: 'Issued on the campaign domain' },
    ],
    tips: [
      'A domain that fails a later check returns to not ready. New campaigns cannot select it until it passes again.',
    ],
  },
  {
    slug: 'rotators',
    title: 'Link rotators',
    eyebrow: 'Traffic',
    summary:
      'Weighted multi-destination redirects with optional daily accepted-lead caps and a tracked fallback.',
    menuPath: 'Traffic → Link Rotators',
    openHref: '/rotators',
    group: 'traffic',
    setup: [
      {
        title: 'Create a rotator',
        detail:
          'Rotators → New. Set name, unique slug, timezone, and notes. Public URL becomes /r/{slug}.',
      },
      {
        title: 'Add destinations',
        detail:
          'Each destination needs an https URL, weight, and optional daily accepted-lead cap. Configure one fallback destination.',
      },
      {
        title: 'Attach campaigns (optional)',
        detail: 'Link the rotator to campaigns so affiliates can discover the public slug.',
      },
    ],
    howItWorks: [
      {
        title: 'Smooth Weighted Round Robin',
        detail:
          'Eligible destinations rotate by weight. Capped or inactive destinations are skipped; remaining weights normalize.',
      },
      {
        title: 'Caps count accepted leads',
        detail:
          'Daily caps are global per rotator destination and increment only on successfully accepted CI4 leads — not clicks or sold.',
      },
      {
        title: 'Fallback when capped out',
        detail:
          'If every regular destination is capped, traffic goes to the fallback (tracked separately). Missing fallback returns a controlled unavailable response.',
      },
    ],
    linked: [
      { slug: 'landing-pages', label: 'Landing pages', why: 'Approved destinations' },
      { slug: 'campaign-parameters', label: 'Parameters', why: 'Destination macros' },
      { slug: 'tracking-links', label: 'Tracking links', why: 'Single-destination alternative' },
      { slug: 'leads', label: 'Leads', why: 'Accepted events credit caps' },
      { slug: 'affiliate-portal', label: 'Affiliate portal', why: 'Partners see /r/{slug} only' },
    ],
    tips: [
      'Affiliates never see weights, caps, or destination admin — only the public redirect slug.',
    ],
  },
  {
    slug: 'leads',
    title: 'Leads',
    eyebrow: 'Traffic',
    summary:
      'Admin-only synchronized lead records from CI4: status history, payout, filters, and tracking attribution.',
    menuPath: 'Traffic → Leads',
    openHref: '/leads',
    group: 'traffic',
    setup: [
      {
        title: 'Integrations must be live',
        detail:
          'Leads appear after CI4 posts authenticated events to the ingestion API. Configure Integrations first.',
      },
      {
        title: 'Search and open detail',
        detail:
          'Filter by external ID, campaign, affiliate, status, or region. Opening a detail view may audit PII access.',
      },
    ],
    howItWorks: [
      {
        title: 'CI4 is source of truth',
        detail:
          'Affluxa stores a projection for reporting and admin ops. Operational acceptance still happens in CI4.',
      },
      {
        title: 'Admins can correct a payout',
        detail:
          'On the lead page, Manage leads sets a new amount. That writes payout history, a lead.payout_updated event, lead.payout.update in the audit log, and partner postbacks. Settlements use the latest payout for each lead.',
      },
      {
        title: 'Affiliates never see rows',
        detail:
          'Partners only receive aggregate metrics. Customer fields and dynamic JSONB stay off the portal.',
      },
    ],
    linked: [
      { slug: 'integrations', label: 'Integrations', why: 'Ingest pipeline' },
      { slug: 'tracking-links', label: 'Tracking links', why: 'Click attribution' },
      { slug: 'postbacks', label: 'Postbacks', why: 'Fire on status events' },
      { slug: 'whatsapp', label: 'WhatsApp', why: 'Sold-lead notifications' },
      { slug: 'invoices', label: 'Invoices', why: 'Payout ledger → settlements' },
    ],
    tips: [
      'Use filter logs and status history on the detail page when a partner disputes a payout.',
    ],
  },
  {
    slug: 'postbacks',
    title: 'Postbacks',
    eyebrow: 'Traffic',
    summary:
      'HTTPS postback URL templates with macros, dispatch rules, retries, and delivery logs for affiliate or admin firing.',
    menuPath: 'Traffic → Postbacks',
    openHref: '/postbacks',
    group: 'traffic',
    setup: [
      {
        title: 'Add a postback config',
        detail:
          'Postbacks → New. Use https-only templates. Private hosts and secret-in-query patterns are rejected.',
      },
      {
        title: 'Map macros',
        detail:
          'Macros are URL-encoded. Secrets stay server-side and are never returned after write.',
      },
      {
        title: 'Test carefully',
        detail:
          'Use Dispatch for admin test fires and inspect Logs for success/error responses and idempotent retries.',
      },
    ],
    howItWorks: [
      {
        title: 'Event-driven payout visibility',
        detail:
          'Configs fire according to rules when lead lifecycle events arrive. Successful deliveries short-circuit retries via idempotency keys.',
      },
      {
        title: 'Affiliate self-service',
        detail:
          'Authorized affiliates manage their own postbacks in the portal; they cannot inspect other partners.',
      },
    ],
    linked: [
      { slug: 'leads', label: 'Leads', why: 'Events that trigger fires' },
      { slug: 'affiliates', label: 'Affiliates', why: 'Owner of the config' },
      { slug: 'affiliate-portal', label: 'Affiliate portal', why: 'Partner-managed URLs' },
      { slug: 'reports', label: 'Reports', why: 'Delivery analytics' },
    ],
    tips: [
      'Prefer server-to-server endpoints that ignore browser cookies; Affluxa will not open-redirect to unsafe hosts.',
    ],
  },
  {
    slug: 'whatsapp',
    title: 'WhatsApp notifications',
    eyebrow: 'Messaging',
    summary:
      'GREEN-API sold-lead alerts: provider credentials, templates, rules, affiliate eligibility, and the async worker.',
    menuPath: 'Messaging → WhatsApp Notifications',
    openHref: '/whatsapp',
    group: 'messaging',
    setup: [
      {
        title: 'Configure GREEN-API',
        detail:
          'Enter instance ID and API token. Set the Affluxa webhook authorization token to match GREEN-API webhookUrlToken.',
      },
      {
        title: 'Create template + sold rule',
        detail:
          'Use approved macros only. Rules can filter by campaign and require verified opt-in.',
      },
      {
        title: 'Point the provider webhook',
        detail:
          'Webhook URL = {public origin}/api/webhooks/green-api. Enable outgoing status webhooks. Schedule worker ticks.',
      },
    ],
    howItWorks: [
      {
        title: 'Async and non-blocking',
        detail:
          'Sold ingest enqueues notifications. Provider outages must never block CI4 lead acceptance.',
      },
      {
        title: 'Admin suspension wins',
        detail:
          'Affiliate opt-in is ignored when admin_suspended is set. Verification status gates sendability.',
      },
    ],
    linked: [
      { slug: 'notification-logs', label: 'Notification logs', why: 'Delivery history' },
      { slug: 'leads', label: 'Leads', why: 'Sold events enqueue sends' },
      { slug: 'affiliates', label: 'Affiliates', why: 'Eligibility & numbers' },
      { slug: 'system', label: 'System', why: 'Public app URL for webhooks' },
    ],
    tips: [
      'API acceptance ≠ delivery. Watch status callbacks (sent / delivered / read / failed).',
    ],
  },
  {
    slug: 'notification-logs',
    title: 'Notification logs',
    eyebrow: 'Messaging',
    summary:
      'Searchable, redacted history of WhatsApp queue attempts and provider statuses.',
    menuPath: 'Messaging → Notification Logs',
    openHref: '/notification-logs',
    group: 'messaging',
    setup: [
      {
        title: 'Requires WhatsApp setup',
        detail: 'Logs populate after the worker processes queue items from sold-lead events.',
      },
    ],
    howItWorks: [
      {
        title: 'Ops debugging',
        detail:
          'Filter failures, dead letters, and provider terminal errors (for example noAccount) without exposing secrets.',
      },
    ],
    linked: [
      { slug: 'whatsapp', label: 'WhatsApp', why: 'Templates, rules, worker' },
      { slug: 'leads', label: 'Leads', why: 'Sold source events' },
    ],
    tips: [
      'Affiliates only see limited preference history in the portal — not raw admin logs.',
    ],
  },
  {
    slug: 'invoices',
    title: 'Invoices',
    eyebrow: 'Finance',
    summary:
      'Generate monthly settlement statements from the payout ledger, review affiliate tax uploads, approve or reject.',
    menuPath: 'Finance → Invoices',
    openHref: '/invoices',
    group: 'finance',
    setup: [
      {
        title: 'Ensure leads & payouts exist',
        detail:
          'Settlements read the authoritative payout ledger (lead_payout_history). Zero-activity affiliates are skipped unless you include zeros.',
      },
      {
        title: 'Generate the month',
        detail:
          'Choose year/month (platform timezone). References look like INV-YYYYMM-####. Duplicates for the same affiliate period are skipped.',
      },
      {
        title: 'Review uploads',
        detail:
          'Affiliates upload PDF/PNG/JPEG (≤10 MiB) to private storage. Move awaiting_upload → uploaded → under_review → approved|rejected.',
      },
    ],
    howItWorks: [
      {
        title: 'Two artifacts',
        detail:
          'The settlement statement (generated row) and the uploaded tax invoice (document file) are separate. Approving the statement is not the same as marking paid.',
      },
      {
        title: 'Amounts round half-up',
        detail: 'Settlement amounts round to 2 decimal places at generation/approval.',
      },
    ],
    linked: [
      { slug: 'payments', label: 'Payments', why: 'Mark paid after approval' },
      { slug: 'leads', label: 'Leads', why: 'Payout ledger source' },
      { slug: 'affiliates', label: 'Affiliates', why: 'Invoice owners' },
      { slug: 'affiliate-portal', label: 'Affiliate portal', why: 'Partner upload UI' },
      { slug: 'system', label: 'System', why: 'Timezone for period bounds' },
    ],
    tips: [
      'Rejected invoices can re-upload. Approved invoices move to paid via Payments.',
    ],
  },
  {
    slug: 'payments',
    title: 'Payments',
    eyebrow: 'Finance',
    summary:
      'Record payment status, dates, and notes against approved invoices. History is audited.',
    menuPath: 'Finance → Payments',
    openHref: '/payments',
    group: 'finance',
    setup: [
      {
        title: 'Approve the invoice first',
        detail: 'Only approved settlements should be marked paid.',
      },
      {
        title: 'Update payment status',
        detail:
          'Move pending → processing → paid (or failed). Add a note and payment date for the partner-facing history.',
      },
    ],
    howItWorks: [
      {
        title: 'Separate from upload review',
        detail:
          'Invoice approval confirms the settlement amount; payment status tracks money movement.',
      },
    ],
    linked: [
      { slug: 'invoices', label: 'Invoices', why: 'Statements to pay' },
      { slug: 'reports', label: 'Reports', why: 'Finance summaries' },
      { slug: 'audit-logs', label: 'Audit logs', why: 'Who marked paid' },
    ],
    tips: [
      'Keep currency consistent with the invoice currency from System / campaign defaults.',
    ],
  },
  {
    slug: 'reports',
    title: 'Reports',
    eyebrow: 'Insight',
    summary:
      'Deeper analytics across affiliates, campaigns, rotators, postbacks, WhatsApp, and finance with CSV export.',
    menuPath: 'Overview → Reports',
    openHref: '/reports',
    group: 'insight',
    setup: [
      {
        title: 'Need reports.read',
        detail: 'Export additionally needs reports.export. Affiliates export only their own aggregates via the portal.',
      },
    ],
    howItWorks: [
      {
        title: 'Consistent metric catalog',
        detail:
          'Sent, accepted, sold, filtered, payout, and sell rate use shared definitions and the reporting timezone.',
      },
      {
        title: 'No scheduled reports yet',
        detail: 'Exports are on-demand. Scheduled delivery is not enabled.',
      },
    ],
    linked: [
      { slug: 'dashboard', label: 'Dashboard', why: 'Quick totals' },
      { slug: 'leads', label: 'Leads', why: 'Underlying projections' },
      { slug: 'audit-logs', label: 'Audit logs', why: 'Admin action trail' },
    ],
    tips: [
      'Reconcile affiliate + campaign sent sums against platform sent when validating a period.',
    ],
  },
  {
    slug: 'integrations',
    title: 'Integrations',
    eyebrow: 'Platform',
    summary:
      'CI4 lead ingestion credentials, webhook documentation, request logs, and field mapping for server-to-server sync.',
    menuPath: 'Platform → Integrations',
    openHref: '/integrations',
    group: 'insight',
    setup: [
      {
        title: 'Create an integration',
        detail:
          'Integrations → New. Store the HMAC secret server-side. Clients never receive privileged credentials.',
      },
      {
        title: 'Copy webhook docs',
        detail:
          'Open the CI4 webhook screen for endpoints, auth headers, and a PHP snippet. Point CI4 at AFFLUXA_PUBLIC_APP_URL.',
      },
      {
        title: 'Watch request logs',
        detail: 'Use request logs to diagnose signature failures, replays, and payload errors.',
      },
    ],
    howItWorks: [
      {
        title: 'Authenticated ingest',
        detail:
          'CI4 signs timestamp + requestId + body with HMAC-SHA256. Affluxa upserts leads idempotently and fans out rotator/WhatsApp side effects.',
      },
      {
        title: 'Failure must not stop CI4',
        detail:
          'CI4 uses an outbox. Affluxa API failures must not interrupt existing lead acceptance in CI4.',
      },
    ],
    linked: [
      { slug: 'leads', label: 'Leads', why: 'Synced projections' },
      { slug: 'rotators', label: 'Rotators', why: 'Accepted-cap credits' },
      { slug: 'whatsapp', label: 'WhatsApp', why: 'Sold enqueue' },
      { slug: 'platform-links', label: 'Platform links', why: 'All API paths' },
    ],
    tips: [
      'Prefer https public origins in production so CI4 can reach Affluxa.',
    ],
  },
  {
    slug: 'platform-links',
    title: 'Platform links',
    eyebrow: 'Platform',
    summary:
      'Catalog of every Affluxa UI path and API route, grouped by product module — useful for onboarding and audits.',
    menuPath: 'Platform → Platform Links',
    openHref: '/platform-links',
    group: 'insight',
    setup: [
      {
        title: 'Open and filter',
        detail: 'Filter by module, UI vs API, or free-text search. Navigable admin screens open directly.',
      },
    ],
    howItWorks: [
      {
        title: 'Generated from the codebase',
        detail:
          'The catalog scans admin routes plus affiliate portal contracts so documentation stays aligned with shipping URLs.',
      },
    ],
    linked: [
      { slug: 'getting-started', label: 'Getting started', why: 'How menus relate' },
      { slug: 'integrations', label: 'Integrations', why: 'Ingest API paths' },
    ],
    tips: [
      'Use this page when writing runbooks or verifying a new screen landed in the right module.',
    ],
  },
  {
    slug: 'system',
    title: 'System configuration',
    eyebrow: 'Platform',
    summary:
      'White-label branding, support contacts, timezone, currency, formats, theme colors, logos, and maintenance mode.',
    menuPath: 'Platform → System Configuration',
    openHref: '/system',
    group: 'insight',
    setup: [
      {
        title: 'Set identity & locale',
        detail:
          'System name, tagline, timezone, currency, and date/number formats drive invoices and reports.',
      },
      {
        title: 'Publish branding',
        detail:
          'Upload logos/favicon, set colors, footer links, and preview before publish. Reset-to-default is available.',
      },
    ],
    howItWorks: [
      {
        title: 'Does not change auth rules',
        detail:
          'Branding is cosmetic/operational. Permissions, RLS, and business rules stay independent of theme.',
      },
      {
        title: 'Native icons may need rebuild',
        detail:
          'Web assets update dynamically; Expo launcher icons can require a new affiliate app build.',
      },
    ],
    linked: [
      { slug: 'invoices', label: 'Invoices', why: 'Period timezone' },
      { slug: 'reports', label: 'Reports', why: 'Reporting timezone' },
      { slug: 'whatsapp', label: 'WhatsApp', why: 'Public URL for webhooks' },
      { slug: 'audit-logs', label: 'Audit logs', why: 'Config change history' },
    ],
    tips: [
      'Turn on maintenance mode only when you intentionally block operator traffic.',
    ],
  },
  {
    slug: 'audit-logs',
    title: 'Audit logs',
    eyebrow: 'Platform',
    summary:
      'Searchable trail of sensitive admin actions: affiliates, campaigns, assignments, finance, system, and more.',
    menuPath: 'Platform → Audit Logs',
    openHref: '/audit-logs',
    group: 'insight',
    setup: [
      {
        title: 'Need audit.read',
        detail: 'Filter by resource type or free text. Timestamps display in the operator timezone.',
      },
    ],
    howItWorks: [
      {
        title: 'Written on sensitive mutations',
        detail:
          'Assignments, payouts, tracking generations, system publishes, and similar changes append audit rows.',
      },
    ],
    linked: [
      { slug: 'assignments', label: 'Assignments', why: 'assign/unassign events' },
      { slug: 'invoices', label: 'Invoices', why: 'Finance approvals' },
      { slug: 'system', label: 'System', why: 'Branding publishes' },
    ],
    tips: [
      'Open audit after any disputed payout or unexpected affiliate access change.',
    ],
  },
  {
    slug: 'affiliate-portal',
    title: 'Affiliate portal',
    eyebrow: 'Partners',
    summary:
      'What partners see in the Expo app: aggregates, assigned links, own postbacks, WhatsApp prefs, invoices, and profile — never lead PII.',
    menuPath: 'Affiliate app (Expo)',
    group: 'partners',
    setup: [
      {
        title: 'Admin prerequisites',
        detail:
          'Create the affiliate, assign active campaigns, issue tracking or rotator links, and optionally enable WhatsApp.',
      },
      {
        title: 'Partner signs in',
        detail:
          'Portal navigation: Dashboard · Links · Postbacks · Notifications · Invoices · Profile. There is no Leads menu.',
      },
    ],
    howItWorks: [
      {
        title: 'Aggregate-only performance',
        detail:
          'Sent, accepted, sold, filtered, payout, and sell rate by period — never individual customer rows.',
      },
      {
        title: 'Own data only',
        detail:
          'Links, postbacks, notification settings, and invoices are scoped to the signed-in affiliate_id from the session.',
      },
      {
        title: 'Invoice upload',
        detail:
          'When admin generates a statement (awaiting_upload), the partner uploads a tax invoice document for review.',
      },
    ],
    linked: [
      { slug: 'affiliates', label: 'Affiliates', why: 'Admin creates the account' },
      { slug: 'assignments', label: 'Assignments', why: 'Controls visible campaigns' },
      { slug: 'tracking-links', label: 'Tracking links', why: 'Populates Links' },
      { slug: 'postbacks', label: 'Postbacks', why: 'Partner self-service' },
      { slug: 'whatsapp', label: 'WhatsApp', why: 'Opt-in & verification' },
      { slug: 'invoices', label: 'Invoices', why: 'Upload & status' },
    ],
    tips: [
      'Company name, email, and address are read-only for affiliates; they can edit display name and password.',
    ],
  },
];

const bySlug = new Map(GUIDES.map((guide) => [guide.slug, guide]));

export function listGuides(): readonly Guide[] {
  return GUIDES;
}

export function getGuide(slug: string): Guide | undefined {
  return bySlug.get(slug);
}

export function guidesByGroup(groupId: GuideGroupId): Guide[] {
  return GUIDES.filter((guide) => guide.group === groupId);
}

export function assertGuideCatalogValid(): string[] {
  const errors: string[] = [];
  const slugs = new Set<string>();
  for (const guide of GUIDES) {
    if (slugs.has(guide.slug)) errors.push(`Duplicate guide slug: ${guide.slug}`);
    slugs.add(guide.slug);
    if (!GUIDE_GROUPS.some((group) => group.id === guide.group)) {
      errors.push(`Unknown group ${guide.group} on ${guide.slug}`);
    }
    for (const link of guide.linked) {
      if (!bySlug.has(link.slug)) {
        errors.push(`Broken link ${link.slug} from ${guide.slug}`);
      }
    }
  }
  for (const step of WORKFLOW_STEPS) {
    if (!bySlug.has(step.slug)) {
      errors.push(`Workflow step missing guide: ${step.slug}`);
    }
  }
  return errors;
}
