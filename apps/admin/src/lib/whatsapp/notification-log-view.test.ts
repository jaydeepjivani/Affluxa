import { describe, expect, it } from 'vitest';
import { buildCsv } from '@affluxa/shared';
import { LOG_EXPORT_COLUMNS, toLogExportRows } from './notification-log-view';

describe('notification log CSV export', () => {
  const log = {
    id: 'log-1',
    queue_id: 'q-1',
    affiliate_id: 'aff-1',
    event_type: 'lead.sold',
    event_id: 'evt_1',
    template_id: 't-1',
    phone_redacted: '***5678',
    attempt: 2,
    request_redacted: { body: 'Lead CI4-1 sold' },
    response_redacted: { idMessage: 'abc' },
    outcome: 'failed',
    error_message: '=HYPERLINK("x")',
    created_at: '2026-11-20T09:00:00.000Z',
  };

  it('keeps ids, outcome and error only — no phones or payloads', () => {
    const rows = toLogExportRows([log], (id) => (id === 'aff-1' ? 'Northwind Media' : undefined));
    expect(Object.keys(rows[0])).toEqual(LOG_EXPORT_COLUMNS.map((c) => c.key));
    const csv = buildCsv({ columns: LOG_EXPORT_COLUMNS, rows });
    expect(csv.ok).toBe(true);
    if (!csv.ok) return;
    expect(csv.csv).toContain('Northwind Media');
    expect(csv.csv).toContain('lead.sold');
    expect(csv.csv).not.toContain('5678');
    expect(csv.csv).not.toContain('Lead CI4-1 sold');
    expect(csv.csv).not.toContain('abc');
    // Spreadsheet formula injection is neutralised.
    expect(csv.csv).toContain(`"'=HYPERLINK(""x"")"`);
  });
});
