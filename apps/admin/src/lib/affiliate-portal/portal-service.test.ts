import { beforeEach, describe, expect, it } from 'vitest';
import { getRotatorMemoryStore, type RotatorClickRecord } from '@affluxa/shared';
import {
  getPostbackConfigStore,
  getTrackingLinkStore,
} from '@/lib/leads/lead-runtime-store';
import {
  resetAffiliatePortalStoreForTests,
  seedAffiliatePortalStore,
} from './portal-runtime-store';
import {
  createAffiliatePostback,
  generateAffiliateTrackingLink,
  getAffiliateDashboard,
  getAffiliateProfile,
  listAffiliateInvoices,
  listAffiliateOwnLinks,
  listAffiliatePostbacks,
  updateAffiliateNotificationSettings,
  updateAffiliatePostback,
  updateAffiliateProfile,
  uploadAffiliateInvoiceDocument,
} from './portal-service';

const AFFILIATE = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const CAMPAIGN = '33333333-3333-4333-8333-333333333333';
const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

describe('affiliate portal service', () => {
  beforeEach(() => {
    resetAffiliatePortalStoreForTests();
    getPostbackConfigStore().clear();
    getTrackingLinkStore().length = 0;

    seedAffiliatePortalStore({
      companies: new Map([
        [
          AFFILIATE,
          {
            id: AFFILIATE,
            name: 'Acme Affiliate',
            legal_name: 'Acme LLC',
            company_email: 'billing@acme.test',
            company_address: '1 Main St',
            status: 'active',
          },
        ],
      ]),
      profiles: new Map([
        [
          USER,
          {
            id: USER,
            email: 'aff@acme.test',
            display_name: 'Aff User',
            role: 'affiliate',
            affiliate_id: AFFILIATE,
            is_active: true,
          },
        ],
      ]),
      campaigns: new Map([
        [
          CAMPAIGN,
          {
            id: CAMPAIGN,
            name: 'Demo Campaign',
            status: 'active',
            tracking_base_url: 'https://track.example.com/c',
          },
        ],
      ]),
      assignments: [
        {
          id: 'asg-1',
          affiliate_id: AFFILIATE,
          campaign_id: CAMPAIGN,
          status: 'active',
          payout_amount: 10,
          payout_currency: 'USD',
          payout_model: 'CPA',
          permissions: {},
          activated_at: '2026-11-01T00:00:00.000Z',
          deactivated_at: null,
          notes: '',
          created_at: '2026-11-01T00:00:00.000Z',
          updated_at: '2026-11-01T00:00:00.000Z',
        },
      ],
      rotators: [
        {
          id: '44444444-4444-4444-8444-444444444444',
          name: 'Main Rotator',
          slug: 'main-offer',
          status: 'active',
          campaign_ids: [CAMPAIGN],
        },
      ],
      leads: [
        {
          id: 'lead-1',
          integration_id: 'int-1',
          external_lead_id: 'ext-1',
          campaign_external_id: null,
          affiliate_external_id: null,
          campaign_id: CAMPAIGN,
          affiliate_id: AFFILIATE,
          status: 'sold',
          region: null,
          country: null,
          payout: 12,
          currency: 'USD',
          filter_reason: null,
          tracking: { landing_page_id: 'lp-1', subid: 'tiktok', subid1: 'one', subid2: 'placement' },
          fields: { phone: 'SECRET', email: 'secret@example.com', lp_url: 'https://offer.example/roof?click=1' },
          metadata: {},
          source_occurred_at: '2026-11-17T08:00:00.000Z',
          accepted_at: '2026-11-17T08:01:00.000Z',
          sold_at: '2026-11-17T08:02:00.000Z',
          last_event_id: 'evt-1',
          last_event_occurred_at: '2026-11-17T08:02:00.000Z',
          created_at: '2026-11-17T08:00:00.000Z',
          updated_at: '2026-11-17T08:02:00.000Z',
        },
      ],
      invoices: [
        {
          id: 'inv-own',
          affiliate_id: AFFILIATE,
          period_start: '2026-10-01',
          period_end: '2026-10-31',
          currency: 'USD',
          amount: 100,
          approved_amount: null,
          invoice_status: 'awaiting_upload',
          payment_status: 'pending',
          payment_date: null,
          notes: null,
          has_document: false,
          created_at: '2026-11-01T00:00:00.000Z',
          updated_at: '2026-11-01T00:00:00.000Z',
        },
        {
          id: 'inv-other',
          affiliate_id: OTHER,
          period_start: '2026-10-01',
          period_end: '2026-10-31',
          currency: 'USD',
          amount: 999,
          approved_amount: null,
          invoice_status: 'awaiting_upload',
          payment_status: 'pending',
          payment_date: null,
          notes: null,
          has_document: false,
          created_at: '2026-11-01T00:00:00.000Z',
          updated_at: '2026-11-01T00:00:00.000Z',
        },
      ],
      notificationSettings: new Map([
        [
          AFFILIATE,
          {
            affiliate_id: AFFILIATE,
            whatsapp_enabled: false,
            whatsapp_number: null,
            verification_status: 'verified',
            admin_suspended: true,
            updated_at: '2026-11-01T00:00:00.000Z',
          },
        ],
      ]),
    });
  });

  it('returns aggregate-only dashboard metrics without lead fields', async () => {
    const result = await getAffiliateDashboard(AFFILIATE, 'all_time', 'subid1');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.sold).toBe(1);
    expect(result.value.payout).toBe(12);
    expect(result.value.by_landing_page[0]?.key).toBe('https://offer.example/roof');
    expect(result.value.by_sub_source[0]?.key).toBe('one');
    expect(result.value).not.toHaveProperty('fields');
    expect(JSON.stringify(result.value)).not.toContain('SECRET');
    expect(JSON.stringify(result.value)).not.toContain('secret@example.com');
  });

  it('counts visits for this affiliate and leaves another affiliate out', async () => {
    const rotator = getRotatorMemoryStore();
    const previous = rotator.clicks;
    const click = (affiliateId: string): RotatorClickRecord => ({
      id: `click-${affiliateId}`,
      click_id: `clk-${affiliateId}`,
      rotator_id: '44444444-4444-4444-8444-444444444444',
      destination_id: '55555555-5555-4555-8555-555555555555',
      landing_page_id: '66666666-6666-4666-8666-666666666666',
      campaign_id: CAMPAIGN,
      affiliate_id: affiliateId,
      is_fallback: false,
      redirect_url: 'https://offer.example/roof',
      business_date: '2026-11-17',
      subid: null,
      subid1: 'one',
      subid2: null,
      subid3: null,
      source: null,
      user_agent: null,
      created_at: '2026-11-17T09:00:00.000Z',
    });
    rotator.clicks = [click(AFFILIATE), click(AFFILIATE), click(OTHER)];
    try {
      const result = await getAffiliateDashboard(AFFILIATE, 'all_time', 'subid1');
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.clicks).toBe(2);
      expect(result.value.by_campaign[0]?.clicks).toBe(2);
      expect(JSON.stringify(result.value)).not.toContain(OTHER);
      expect(JSON.stringify(result.value)).not.toContain('clk-');
    } finally {
      rotator.clicks = previous;
    }
  });

  it('lists only assigned campaign/rotator links without rotator admin config', async () => {
    const result = await listAffiliateOwnLinks(AFFILIATE);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.campaigns).toHaveLength(1);
    expect(result.value.rotators).toHaveLength(1);
    expect(result.value.rotators[0]).not.toHaveProperty('daily_cap');
    expect(result.value.rotators[0]?.public_url).toContain('/r/main-offer');
  });

  it('generates tracking links locked to the session affiliate', async () => {
    const result = await generateAffiliateTrackingLink(AFFILIATE, USER, {
      campaign_id: CAMPAIGN,
      affiliate_id: OTHER,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const record = result.value as { affiliate_id: string; generated_url: string };
    expect(record.affiliate_id).toBe(AFFILIATE);
    expect(record.generated_url).toContain(AFFILIATE);
    expect(record.generated_url).not.toContain(OTHER);
  });

  it('scopes postbacks to the session affiliate and requires assignments', async () => {
    const created = await createAffiliatePostback(AFFILIATE, USER, {
      name: 'Sold PB',
      status: 'active',
      url_template: 'https://hooks.example.com/pb?click={click_id}',
      fire_on: ['lead.sold'],
      http_method: 'GET',
      campaign_id: CAMPAIGN,
      secret_header_name: null,
      secret_value: 'super-secret',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.affiliate_id).toBe(AFFILIATE);
    expect(created.value.fire_on).toEqual(['lead.accepted']);
    expect(created.value.fire_on_status).toEqual(['sold']);
    expect(created.value).not.toHaveProperty('secret_value');

    const edited = await updateAffiliatePostback(AFFILIATE, USER, created.value.id, {
      name: 'Sold PB',
      status: 'active',
      url_template: 'https://hooks.example.com/pb?click={click_id}',
      fire_on: ['lead.rejected'],
      fire_on_status: ['rejected'],
      http_method: 'GET',
      campaign_id: CAMPAIGN,
    });
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(edited.value.fire_on).toEqual(['lead.accepted']);
    expect(edited.value.fire_on_status).toEqual(['sold']);

    const legacy = getPostbackConfigStore().get(created.value.id);
    if (legacy) {
      getPostbackConfigStore().set(created.value.id, {
        ...legacy,
        fire_on: ['lead.sold'],
        fire_on_status: ['rejected'],
      });
    }
    const paused = await updateAffiliatePostback(AFFILIATE, USER, created.value.id, { status: 'disabled' });
    expect(paused.ok).toBe(true);
    if (!paused.ok) return;
    expect(paused.value.status).toBe('disabled');
    expect(paused.value.fire_on).toEqual(['lead.sold']);
    expect(paused.value.fire_on_status).toEqual(['rejected']);

    const foreignCampaign = await createAffiliatePostback(AFFILIATE, USER, {
      name: 'Bad PB',
      status: 'active',
      url_template: 'https://hooks.example.com/pb2?click={click_id}',
      fire_on: ['lead.sold'],
      http_method: 'GET',
      campaign_id: '55555555-5555-4555-8555-555555555555',
      secret_header_name: null,
      secret_value: null,
    });
    expect(foreignCampaign.ok).toBe(false);

    const listed = await listAffiliatePostbacks(OTHER);
    expect(listed.ok).toBe(true);
    if (!listed.ok) return;
    expect(listed.value).toHaveLength(0);
  });

  it('ignores client-supplied tracking base_url', async () => {
    const result = await generateAffiliateTrackingLink(AFFILIATE, USER, {
      campaign_id: CAMPAIGN,
      base_url: 'https://evil.example.com/phish',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const record = result.value as { generated_url: string };
    expect(record.generated_url).toContain('https://track.example.com/c');
    expect(record.generated_url).not.toContain('evil.example.com');
  });

  it('does not false-succeed password changes without Auth', async () => {
    const { changeAffiliatePassword } = await import('./portal-service');
    const result = await changeAffiliatePassword({
      current_password: 'old-password',
      new_password: 'new-password-1',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(503);
  });

  it('keeps admin suspension effective over affiliate opt-in', async () => {
    const result = await updateAffiliateNotificationSettings(AFFILIATE, {
      whatsapp_enabled: true,
      whatsapp_number: '+15551234567',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.whatsapp_enabled).toBe(true);
    expect(result.value.admin_suspended).toBe(true);
    expect(result.value.effective_opt_in).toBe(false);
  });

  it('lists only own invoices and blocks cross-affiliate uploads', async () => {
    const listed = await listAffiliateInvoices(AFFILIATE);
    expect(listed.ok).toBe(true);
    if (!listed.ok) return;
    expect(listed.value.map((row) => row.id)).toEqual(['inv-own']);

    const blocked = await uploadAffiliateInvoiceDocument(AFFILIATE, USER, {
      invoice_id: 'inv-other',
      filename: 'x.pdf',
      content_type: 'application/pdf',
      byte_size: 100,
    });
    expect(blocked.ok).toBe(false);
  });

  it('rejects profile tampering of read-only company fields', async () => {
    const denied = await updateAffiliateProfile(
      {
        id: USER,
        email: 'aff@acme.test',
        display_name: 'Aff User',
        affiliate_id: AFFILIATE,
        is_active: true,
      },
      { display_name: 'New Name', company_email: 'evil@example.com' },
    );
    expect(denied.ok).toBe(false);

    const allowed = await updateAffiliateProfile(
      {
        id: USER,
        email: 'aff@acme.test',
        display_name: 'Aff User',
        affiliate_id: AFFILIATE,
        is_active: true,
      },
      { display_name: 'New Name' },
    );
    expect(allowed.ok).toBe(true);

    const profile = await getAffiliateProfile({
      id: USER,
      email: 'aff@acme.test',
      display_name: 'New Name',
      affiliate_id: AFFILIATE,
      is_active: true,
    });
    expect(profile.ok).toBe(true);
    if (!profile.ok) return;
    expect(profile.value.company.company_email).toBe('billing@acme.test');
    expect(profile.value).not.toHaveProperty('internal_notes');
  });
});
