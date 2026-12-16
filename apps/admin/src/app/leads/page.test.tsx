import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { LeadDetail } from '@affluxa/shared';
import type { ClickAttribution } from '@/lib/leads/lead-attribution';
import { LeadsListScreen } from './page';
import { LeadDetailScreen } from './[id]/page';
import { leadPrimeGap } from '@/lib/leads/lead-view';

const user = { name: 'Ada Lovelace', detail: 'admin' };
const lead: LeadDetail = {
  id: '77777777-7777-4777-8777-777777777777',
  integration_id: '88888888-8888-4888-8888-888888888888',
  external_lead_id: 'CI4-1001',
  campaign_external_id: 'CMP-1',
  affiliate_external_id: 'AFF-1',
  campaign_id: '22222222-2222-4222-8222-222222222222',
  affiliate_id: null,
  status: 'sold',
  region: 'NH',
  country: 'NL',
  payout: 30,
  currency: 'EUR',
  filter_reason: null,
  tracking: { click_id: 'c_123', subid: 'fb' },
  fields: { postcode: '1011AB' },
  metadata: {},
  source_occurred_at: '2026-11-19T09:00:00.000Z',
  accepted_at: null,
  sold_at: null,
  last_event_id: 'evt_9',
  last_event_occurred_at: '2026-11-19T09:05:00.000Z',
  created_at: '2026-11-19T09:00:00.000Z',
  updated_at: '2026-11-19T09:05:00.000Z',
  status_history: [{ id: 's1', lead_id: 'l', integration_id: 'i', event_id: 'evt_1', from_status: null, to_status: 'sold', occurred_at: '2026-11-19T09:00:00.000Z', received_at: '' }],
  payout_history: [],
  filter_logs: [],
};
const pageOf = (items: LeadDetail[]) => ({ ok: true as const, value: { items, page: 1, pageSize: 25, total: items.length, totalPages: 1 } });
const attribution: ClickAttribution = {
  campaign: { name: 'Solar NL', id: '22222222-2222-4222-8222-222222222222', shortCode: '123456789' },
  partner: { name: 'Northwind', id: '33333333-3333-4333-8333-333333333333', shortCode: '987654321' },
  rotator: { name: 'Roof rotator', id: '44444444-4444-4444-8444-444444444444', shortCode: '111111111' },
  destination: { name: 'Offer A', id: '55555555-5555-4555-8555-555555555555', shortCode: '222222222' },
};

describe('leads list', () => {
  const list = (
    params: Record<string, string>,
    result: Parameters<typeof LeadsListScreen>[0]['result'],
    attributions: Record<string, ClickAttribution> = { c_123: attribution },
  ) =>
    renderToStaticMarkup(
      createElement(LeadsListScreen, {
        user,
        brand: 'AFFLUXA',
        timezone: 'UTC',
        params,
        result,
        attributions,
        campaigns: [{ id: lead.campaign_id!, name: 'Solar NL' }],
        affiliates: [],
      }),
    );

  it('renders the click identity in full and the CRM ids beside it', () => {
    const html = list({}, pageOf([lead]));
    expect(html).toContain('CI4-1001');
    expect(html).toContain(lead.id);
    expect(html).toContain('Solar NL');
    expect(html).toContain('22222222-2222-4222-8222-222222222222');
    expect(html).toContain('123456789');
    expect(html).toContain('Northwind');
    expect(html).toContain('33333333-3333-4333-8333-333333333333');
    expect(html).toContain('987654321');
    expect(html).not.toContain('Roof rotator');
    expect(html).not.toContain('Offer A');
    expect(html).toContain('>CRM C/A<');
    expect(html).not.toContain('>CRM Campaign<');
    expect(html).not.toContain('>Rotator<');
    expect(html).toContain('CMP-1');
    expect(html).toContain('AFF-1');
    expect(html).toContain('aria-label="Copy campaign id"');
    expect(html).toContain('aria-label="Copy partner id"');
    expect(html).toContain('aria-label="Copy CRM campaign id"');
    expect(html).toContain('aria-label="Copy CRM affiliate id"');
    expect(html).toContain('aria-label="Copy Affluxa lead id"');
    expect(html).toContain('30 EUR');
    expect(html).toContain('>click_id<');
    expect(html).toContain('>c_123<');
    expect(html).toContain('>subid<');
    expect(html).toContain('>fb<');
    expect(html).not.toContain('…');
    expect(html).not.toContain('>Region<');
    expect(html).toContain('data-lead-href="/leads/77777777-7777-4777-8777-777777777777"');
    expect(html).toContain('aria-label="Open lead CI4-1001"');
    expect(html).not.toContain('Open →');
    expect(html).toContain('ADMIN ONLY');
    for (const name of ['q', 'country', 'click_id', 'campaign_id', 'affiliate_id', 'pageSize']) expect(html).toContain(`name="${name}"`);
    expect(html).toContain('href="/leads?status=sold"');
  });

  it('shows a dash when the click does not match an Affluxa rotator click', () => {
    const html = list({}, pageOf([lead]), {});
    expect(html).toContain('CI4-1001');
    expect(html).toContain('CMP-1');
    expect(html).not.toContain('>Solar NL</span>');
    expect(html).not.toContain('Northwind');
  });

  it('keeps region / external_lead_id filters and shows states', () => {
    const html = list({ region: 'NH', external_lead_id: 'CI4' }, pageOf([lead]));
    expect(html).toContain('name="region" value="NH"');
    expect(html).toContain('name="external_lead_id" value="CI4"');
    expect(list({}, pageOf([]))).toContain('No synchronized leads');
    expect(list({ country: 'XX' }, pageOf([]))).toContain('No leads match these filters');
    expect(list({}, { ok: false, error: 'status filter is invalid.' })).toContain('Unable to load leads');
  });
});

describe('lead detail', () => {
  it('shows summary, history, fields, tracking and the audit notice', () => {
    const html = renderToStaticMarkup(
      createElement(LeadDetailScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', result: { ok: true, value: lead }, attribution }),
    );
    expect(html).toContain('Lead <span');
    expect(html).toContain('CI4-1001');
    expect(html).toContain(lead.id);
    expect(html).toContain('lead.view');
    expect(html).toContain('postcode');
    expect(html).toContain('1011AB');
    expect(html).toContain('Status → sold');
    expect(html).toContain('c_123');
    expect(html).toContain('Solar NL');
    expect(html).toContain('123456789');
    expect(html).toContain('Northwind');
    expect(html).toContain('987654321');
    expect(html).toContain('Roof rotator');
    expect(html).toContain('Offer A');
    expect(html).toContain('222222222');
    expect(html).toContain('CMP-1');
    expect(html).toContain('AFF-1');
    expect(html).toContain('href="/campaigns/22222222-2222-4222-8222-222222222222"');
    expect(html).toContain('href="/affiliates/33333333-3333-4333-8333-333333333333"');
    expect(html).toContain('44444444-4444-4444-8444-444444444444');
    expect(html).toContain('111111111');
    expect(html).toContain('55555555-5555-4555-8555-555555555555');
    expect(html).toContain('aria-label="Copy rotator id"');
    expect(html).toContain('aria-label="Copy destination id"');
    expect(html).toContain('aria-label="Copy rotator public code"');
    expect(html).toContain('href="/rotators/44444444-4444-4444-8444-444444444444"');
    expect(html).toContain('>click_id<');
    expect(html).not.toContain('…');
    expect(html).toContain('No postback attempts');
  });

  it('shows the postback that fired, with the URL that was sent', () => {
    const html = renderToStaticMarkup(
      createElement(LeadDetailScreen, {
        user,
        brand: 'AFFLUXA',
        timezone: 'UTC',
        result: { ok: true, value: lead },
        attribution,
        postbacks: [
          {
            id: 'log-1',
            configId: 'cfg-1',
            name: 'Northwind · Sold',
            eventType: 'lead.sold',
            leadStatus: 'sold',
            outcome: 'success',
            attempt: 1,
            method: 'GET',
            httpStatus: 200,
            latencyMs: 80,
            error: null,
            url: 'https://tracker.example/pb?click=c_123&payout=30',
            responseBody: 'ok',
            occurredAt: '2026-11-19T09:05:00.000Z',
          },
        ],
      }),
    );
    expect(html).toContain('Northwind · Sold');
    expect(html).toContain('https://tracker.example/pb?click=c_123&amp;payout=30');
    expect(html).toContain('status sold');
    expect(html).toContain('HTTP 200');
    expect(html).toContain('href="/postbacks/logs?config=cfg-1"');
  });

  it('lets a manager set a new payout from the lead page', () => {
    const html = renderToStaticMarkup(
      createElement(LeadDetailScreen, {
        user,
        brand: 'AFFLUXA',
        timezone: 'UTC',
        result: { ok: true, value: lead },
        canManage: true,
        notice: { kind: 'saved', text: 'Payout updated. History, the audit log, and partner postbacks were written.' },
      }),
    );
    expect(html).toContain('Update payout');
    expect(html).toContain('name="payout"');
    expect(html).toContain('value="30"');
    expect(html).toContain('value="EUR"');
    expect(html).toContain('Payout updated.');
    expect(html).toContain('aria-label="Payout note"');
  });

  it('hides the payout form from readers', () => {
    const html = renderToStaticMarkup(
      createElement(LeadDetailScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', result: { ok: true, value: lead } }),
    );
    expect(html).not.toContain('Update payout');
  });

  it('shows load errors', () => {
    expect(renderToStaticMarkup(createElement(LeadDetailScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', result: { ok: false, error: 'Failed.' } }))).toContain('Unable to load lead');
  });

  it('shows the missing prime requirements and a way back to leads', () => {
    const gap = leadPrimeGap({
      id: '1ad0e37d-e4b8-4763-b2a2-defbf047bb1d',
      external_lead_id: '4002-f070-fbd1-42bd',
      status: 'rejected',
      affiliate_id: null,
      campaign_id: null,
      tracking: { click_id: 'clk_short' },
    });
    const html = renderToStaticMarkup(
      createElement(LeadDetailScreen, {
        user,
        brand: 'AFFLUXA',
        timezone: 'UTC',
        result: { ok: false, status: 422, error: 'These are the prime requirements which are missing.', gap },
      }),
    );
    expect(html).toContain('These are the prime requirements which are missing');
    expect(html).toContain('4002-f070-fbd1-42bd');
    expect(html).toContain('1ad0e37d-e4b8-4763-b2a2-defbf047bb1d');
    expect(html).toContain('Rejected');
    expect(html).toContain('Partner');
    expect(html).toContain('Campaign');
    expect(html).toContain('Matching click');
    expect(html).toContain('href="/leads"');
    expect(html).toContain('Go back to leads');
    expect(html).not.toContain('postcode');
    expect(html).not.toContain('Unable to load lead');
  });
});
