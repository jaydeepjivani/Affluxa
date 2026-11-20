import { describe, expect, it } from 'vitest';
import { POSTBACK_EVENTS, POSTBACK_MACROS, validatePostbackConfigWrite, type PostbackLog } from '@affluxa/shared';
import {
  MACRO_HELP,
  PORTAL_EVENTS,
  explainAttempt,
  lastSent,
  latencyText,
  matchesOutcome,
  orderedEvents,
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
});
