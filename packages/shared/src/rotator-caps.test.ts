import { describe, expect, it } from 'vitest';
import { RotatorCapLedger } from './rotator-caps';

const base = {
  integration_id: 'int-1',
  rotator_id: 'rot-1',
  destination_id: 'dest-1',
  timezone: 'UTC',
  occurred_at: '2026-11-17T12:00:00.000Z',
};

describe('M04.5 global accepted-lead cap accounting', () => {
  it('counts accepted once and ignores sold/rejected duplicates', async () => {
    const ledger = new RotatorCapLedger();
    const first = await ledger.applyAcceptedEvent({
      ...base,
      external_lead_id: 'LEAD-1',
      event_id: 'evt-1',
      event_type: 'lead.accepted',
      click_id: 'clk_1',
    });
    expect(first).toBe('counted');

    const dupEvent = await ledger.applyAcceptedEvent({
      ...base,
      external_lead_id: 'LEAD-1',
      event_id: 'evt-1',
      event_type: 'lead.accepted',
    });
    expect(dupEvent).toBe('duplicate');

    const dupLead = await ledger.applyAcceptedEvent({
      ...base,
      external_lead_id: 'LEAD-1',
      event_id: 'evt-2',
      event_type: 'lead.accepted',
    });
    expect(dupLead).toBe('duplicate');

    const sold = await ledger.applyAcceptedEvent({
      ...base,
      external_lead_id: 'LEAD-2',
      event_id: 'evt-sold',
      event_type: 'lead.sold',
    });
    expect(sold).toBe('rejected');

    const rejected = await ledger.applyAcceptedEvent({
      ...base,
      external_lead_id: 'LEAD-3',
      event_id: 'evt-rej',
      event_type: 'lead.filtered',
    });
    expect(rejected).toBe('rejected');

    expect(ledger.getAcceptedCount('rot-1', 'dest-1', '2026-11-17')).toBe(1);
  });

  it('does not credit fallback destinations', async () => {
    const ledger = new RotatorCapLedger();
    const result = await ledger.applyAcceptedEvent({
      ...base,
      external_lead_id: 'LEAD-fb',
      event_id: 'evt-fb',
      event_type: 'lead.accepted',
      is_fallback: true,
    });
    expect(result).toBe('skipped');
    expect(ledger.getAcceptedCount('rot-1', 'dest-1', '2026-11-17')).toBe(0);
  });

  it('prevents cap overshoot under concurrent accepted events', async () => {
    const ledger = new RotatorCapLedger();
    const cap = 5;
    const tasks = Array.from({ length: 40 }, (_, i) =>
      ledger.applyAcceptedEvent(
        {
          ...base,
          external_lead_id: `LEAD-${i}`,
          event_id: `evt-${i}`,
          event_type: 'lead.accepted',
        },
        { destinationDailyCap: cap },
      ),
    );
    const results = await Promise.all(tasks);
    const counted = results.filter((r) => r === 'counted').length;
    const full = results.filter((r) => r === 'cap_full').length;
    expect(counted).toBe(cap);
    expect(full).toBe(40 - cap);
    expect(ledger.getAcceptedCount('rot-1', 'dest-1', '2026-11-17')).toBe(cap);
  });

  it('resets eligibility on a new business date', async () => {
    const ledger = new RotatorCapLedger();
    await ledger.applyAcceptedEvent(
      {
        ...base,
        external_lead_id: 'LEAD-day1',
        event_id: 'evt-day1',
        event_type: 'lead.accepted',
        occurred_at: '2026-11-17T12:00:00.000Z',
      },
      { destinationDailyCap: 1 },
    );
    const sameDay = await ledger.applyAcceptedEvent(
      {
        ...base,
        external_lead_id: 'LEAD-day1b',
        event_id: 'evt-day1b',
        event_type: 'lead.accepted',
        occurred_at: '2026-11-17T18:00:00.000Z',
      },
      { destinationDailyCap: 1 },
    );
    expect(sameDay).toBe('cap_full');

    const nextDay = await ledger.applyAcceptedEvent(
      {
        ...base,
        external_lead_id: 'LEAD-day2',
        event_id: 'evt-day2',
        event_type: 'lead.accepted',
        occurred_at: '2026-11-18T01:00:00.000Z',
      },
      { destinationDailyCap: 1 },
    );
    expect(nextDay).toBe('counted');
    expect(ledger.getAcceptedCount('rot-1', 'dest-1', '2026-11-18')).toBe(1);
  });
});
