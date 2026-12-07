import { describe, expect, it } from 'vitest';
import { LEAD_STATUSES, POSTBACK_EVENTS, POSTBACK_MACROS, validatePostbackConfigWrite, type PostbackLog } from '@affluxa/shared';
import {
  MACRO_HELP,
  PORTAL_EVENTS,
  endpointDeliveryRate,
  explainAttempt,
  filterPortalLogs,
  httpTone,
  lastSent,
  legacyPostbacksRedirect,
  portalLogKpis,
  postbackEditPath,
  postbackLogsPath,
  latencyText,
  matchesOutcome,
  orderedEvents,
  orderedStatuses,
  PORTAL_STATUSES,
  portalErrorText,
  portalPostbackPayload,
  portalSampleContext,
  postbackKpis,
  scopeLabel,
  toPortalLogRow,
} from './postbacks-view';

const AFF = '11111111-1111-4111-8111-111111111111';

function form(entries: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

const log: PostbackLog = {
  id: 'l1',
  postback_config_id: 'c1',
  affiliate_id: AFF,
  event_id: 'evt_1',
  event_type: 'lead.sold',
  external_lead_id: 'CI4-L-1',
  attempt: 2,
  idempotency_key: 'c1:evt_1:2',
  request_url_redacted: 'https://t.example/pb?x=1',
  request_method: 'GET',
  response_status: 200,
  response_body_redacted: 'ok',
  latency_ms: 1500,
  outcome: 'success',
  error_message: null,
  created_at: '2026-11-19T08:00:00Z',
};

describe('postbacks-view', () => {
  it('covers every event and macro', () => {
    expect(PORTAL_EVENTS.map((e) => e.event).sort()).toEqual([...POSTBACK_EVENTS].sort());
    expect(PORTAL_STATUSES.map((row) => row.status)).toEqual([...LEAD_STATUSES]);
    expect(orderedStatuses(['rejected', 'bogus', 'sold'])).toEqual(['sold', 'rejected']);
    expect(Object.keys(MACRO_HELP).sort()).toEqual([...POSTBACK_MACROS].sort());
    expect(orderedEvents(['lead.payout_updated', 'bogus', 'lead.accepted'])).toEqual(['lead.accepted', 'lead.payout_updated']);
  });

  it('builds the API payload without affiliate_id', () => {
    const payload = portalPostbackPayload(
      form({
        affiliate_id: 'attacker-chosen',
        name: 'Mine',
        campaign_id: '',
        url_template: 'https://t.example/pb?c={click_id}',
        fire_on: 'lead.sold,lead.accepted',
        http_method: 'POST',
        status: 'disabled',
        secret_header_name: '',
        secret_value: '',
      }),
    );
    expect(payload).not.toHaveProperty('affiliate_id');
    expect(payload).toEqual({
      campaign_id: null,
      name: 'Mine',
      status: 'disabled',
      url_template: 'https://t.example/pb?c={click_id}',
      fire_on: 'lead.sold,lead.accepted',
      fire_on_status: '',
      http_method: 'POST',
      secret_header_name: null,
      secret_value: null,
    });
    expect(validatePostbackConfigWrite({ ...payload, affiliate_id: AFF }).ok).toBe(true);
  });

  it('groups duplicate under "Not sent"', () => {
    expect(matchesOutcome({ outcome: 'duplicate' }, 'skipped')).toBe(true);
    expect(matchesOutcome({ outcome: 'failed' }, 'skipped')).toBe(false);
    expect(matchesOutcome({ outcome: 'failed' }, undefined)).toBe(true);
  });

  it('explains attempts', () => {
    expect(explainAttempt(log)).toBe('Delivered on attempt 2.');
    expect(explainAttempt({ ...log, outcome: 'failed', response_status: 503 })).toBe('Your server answered HTTP 503.');
    expect(explainAttempt({ ...log, outcome: 'failed', response_status: null, error_message: 'timeout' })).toContain('timeout');
    expect(explainAttempt({ ...log, outcome: 'skipped', error_message: 'disabled' })).toContain('disabled');
    expect(explainAttempt({ ...log, outcome: 'skipped', error_message: 'event_not_configured' })).toContain('subscribed');
    expect(explainAttempt({ ...log, outcome: 'skipped', error_message: 'status_not_configured' })).toContain('lead status');
    expect(explainAttempt({ ...log, outcome: 'duplicate' })).toContain('already delivered');
  });

  it('maps a log row without lead reference or idempotency key', () => {
    const row = toPortalLogRow(log, 'Mine', 'Today');
    expect(row).not.toHaveProperty('external_lead_id');
    expect(row).not.toHaveProperty('idempotency_key');
    expect(JSON.stringify(row)).not.toContain('CI4-L-1');
    expect(row).toMatchObject({ outcomeLabel: 'Delivered', eventLabel: 'Sold', latency: '1.5 s', configName: 'Mine', when: 'Today' });
  });

  it('computes KPIs and the last sent attempt', () => {
    const logs = [{ ...log, outcome: 'skipped' as const }, log, { ...log, outcome: 'failed' as const }];
    expect(postbackKpis([{ status: 'active' }, { status: 'disabled' }], logs)).toEqual({ active: 1, total: 2, delivered: 1, failed: 1, rate: '50%' });
    expect(lastSent(logs)?.outcome).toBe('success');
    expect(lastSent([{ outcome: 'skipped' }])).toBeNull();
  });

  it('formats helpers', () => {
    expect(latencyText(null)).toBe('—');
    expect(latencyText(212)).toBe('212 ms');
    expect(scopeLabel(null, new Map())).toBe('All my campaigns');
    expect(scopeLabel('abcdefgh-123', new Map([['abcdefgh-123', 'Solar NL']]))).toBe('Solar NL');
    expect(scopeLabel('abcdefgh-123', new Map())).toBe('Campaign abcdefgh…');
    expect(portalErrorText('FORBIDDEN')).toContain('permission');
    expect(portalErrorText('Postback not found.')).toBe('Postback not found.');
    expect(portalSampleContext(AFF, null).affiliate_id).toBe(AFF);
    expect(portalSampleContext(AFF, 'camp').campaign_id).toBe('camp');
  });

  it('builds the split-screen paths', () => {
    expect(postbackEditPath('a b/c')).toBe('/portal/postbacks/a%20b%2Fc');
    expect(postbackLogsPath()).toBe('/portal/postbacks/logs');
    expect(postbackLogsPath('c1')).toBe('/portal/postbacks/logs?config=c1');
  });

  it('redirects the old single-page URLs', () => {
    expect(legacyPostbacksRedirect({})).toBeNull();
    expect(legacyPostbacksRedirect({ saved: 'created' } as never)).toBeNull();
    expect(legacyPostbacksRedirect({ new: '1' })).toBe('/portal/postbacks/new');
    expect(legacyPostbacksRedirect({ new: '1', error: 'name is required.' })).toBe('/portal/postbacks/new?error=name+is+required.');
    expect(legacyPostbacksRedirect({ edit: 'abc' })).toBe('/portal/postbacks/abc');
    expect(legacyPostbacksRedirect({ edit: '../x', error: 'FORBIDDEN' })).toBe('/portal/postbacks/..%2Fx?error=FORBIDDEN');
    expect(legacyPostbacksRedirect({ outcome: 'failed', page: '2' })).toBe('/portal/postbacks/logs?outcome=failed&page=2');
  });

  it('filters logs by endpoint, event and search (never the lead reference)', () => {
    const rows: PostbackLog[] = [
      log,
      { ...log, id: 'l2', postback_config_id: 'c2', event_type: 'lead.accepted', event_id: 'evt_2', response_status: 503 },
      { ...log, id: 'l3', response_status: null, request_url_redacted: 'https://other.example/x' },
    ];
    expect(filterPortalLogs(rows, {}).map((r) => r.id)).toEqual(['l1', 'l2', 'l3']);
    expect(filterPortalLogs(rows, { config: 'c2' }).map((r) => r.id)).toEqual(['l2']);
    expect(filterPortalLogs(rows, { event: 'lead.accepted' }).map((r) => r.id)).toEqual(['l2']);
    expect(filterPortalLogs(rows, { q: ' 503 ' }).map((r) => r.id)).toEqual(['l2']);
    expect(filterPortalLogs(rows, { q: 'OTHER.example' }).map((r) => r.id)).toEqual(['l3']);
    expect(filterPortalLogs(rows, { q: log.external_lead_id ?? 'x' })).toEqual([]);
  });

  it('summarises logs and endpoint delivery rate', () => {
    const rows = [{ outcome: 'success' }, { outcome: 'failed' }, { outcome: 'skipped' }, { outcome: 'duplicate' }] as PostbackLog[];
    expect(portalLogKpis(rows)).toEqual({ attempts: 4, delivered: 1, failed: 1, notSent: 2 });
    expect(endpointDeliveryRate(rows)).toBe('50% delivered');
    expect(endpointDeliveryRate([{ outcome: 'skipped' }] as PostbackLog[])).toBeNull();
    expect(httpTone(204)).toBe('ok');
    expect(httpTone(503)).toBe('bad');
    expect(httpTone(null)).toBe('mutedText');
  });
});
