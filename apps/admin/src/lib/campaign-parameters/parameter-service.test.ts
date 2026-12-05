import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isReservedInternalKey,
  roleHasPermission,
  validateParameterMappingWrite,
} from '@affluxa/shared';

type Step = { data?: unknown; error?: { code?: string; message?: string } | null };
type Call = { table: string; op: string; payload: unknown; filters: unknown[] };

const harness = vi.hoisted(() => {
  const calls: Call[] = [];
  let steps: Step[] = [];

  function from(table: string) {
    const filters: unknown[] = [];
    let op = 'select';
    let payload: unknown = null;

    function take(): Step {
      const step = steps.shift();
      if (!step) throw new Error(`unexpected ${op} on ${table}`);
      calls.push({ table, op, payload, filters: structuredClone(filters) });
      return step;
    }

    const chain: object = new Proxy(
      {},
      {
        get(_target, prop) {
          if (prop === 'then') {
            return (resolve: (value: Step) => void, reject: (reason: unknown) => void) =>
              Promise.resolve()
                .then(take)
                .then(resolve, reject);
          }
          if (prop === 'maybeSingle') return () => Promise.resolve().then(take);
          return (...args: unknown[]) => {
            if (prop === 'insert') {
              op = 'insert';
              payload = args[0];
            } else if (prop === 'delete') {
              op = 'delete';
            } else if (prop === 'eq' || prop === 'is' || prop === 'order') {
              filters.push([prop, ...args]);
            }
            return chain;
          };
        },
      },
    );
    return chain;
  }

  return {
    calls,
    from,
    setSteps(next: Step[]) {
      steps = [...next];
      calls.length = 0;
    },
  };
});

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from: harness.from }),
}));

const { createProfile, prepareCopiedMappings } = await import('./parameter-service');

describe('M02.5 parameter service domain rules', () => {
  it('requires campaigns.manage', () => {
    expect(roleHasPermission('admin', 'campaigns.manage')).toBe(true);
  });

  it('rejects reserved destination keys', () => {
    expect(isReservedInternalKey('dynamic_fields')).toBe(true);
    expect(
      validateParameterMappingWrite({
        profile_id: '22222222-2222-4222-8222-222222222222',
        source_key: 'sub1',
        destination_param: 'secret',
      }).ok,
    ).toBe(false);
  });
});

const campaignId = '11111111-1111-4111-8111-111111111111';
const sourceId = '22222222-2222-4222-8222-222222222222';
const newId = '33333333-3333-4333-8333-333333333333';
const pageId = '55555555-5555-4555-8555-555555555555';
const actorId = '44444444-4444-4444-8444-444444444444';
const createdAt = '2026-12-05T06:00:00.000Z';

const sourceMappings = [
  {
    landing_page_id: pageId,
    source_key: 'click_id',
    destination_param: 'cid',
    macro_template: '{click_id}',
    is_required: true,
    sort_order: 0,
  },
  {
    landing_page_id: null,
    source_key: 'sub1',
    destination_param: 's1',
    macro_template: null,
    is_required: false,
    sort_order: 1,
  },
];

function profileRow() {
  return {
    id: newId,
    campaign_id: campaignId,
    name: 'Copied tracking',
    status: 'draft',
    description: '',
    created_at: createdAt,
    updated_at: createdAt,
  };
}

describe('createProfile mapping copy', () => {
  beforeEach(() => {
    harness.setSteps([]);
  });

  it('copies live mappings from a profile on the same campaign', async () => {
    harness.setSteps([
      { data: { id: campaignId }, error: null },
      { data: { id: sourceId, campaign_id: campaignId }, error: null },
      { data: sourceMappings, error: null },
      { data: profileRow(), error: null },
      { error: null },
      { error: null },
    ]);

    const result = await createProfile(
      {
        campaign_id: campaignId,
        name: 'Copied tracking',
        status: 'draft',
        description: '',
        source_profile_id: sourceId,
      },
      actorId,
    );

    expect(result.ok && result.value.id).toBe(newId);
    const profileInsert = harness.calls.find(
      (call) => call.table === 'campaign_parameter_profiles' && call.op === 'insert',
    );
    expect(profileInsert?.payload).toEqual({
      campaign_id: campaignId,
      name: 'Copied tracking',
      status: 'draft',
      description: '',
    });
    const mappingInsert = harness.calls.find(
      (call) => call.table === 'campaign_parameter_mappings' && call.op === 'insert',
    );
    expect(mappingInsert?.payload).toEqual(
      sourceMappings.map((row) => ({ ...row, profile_id: newId })),
    );
    const audit = harness.calls.find((call) => call.table === 'admin_audit_logs');
    expect(audit?.payload).toMatchObject({
      metadata: {
        copied_from_profile_id: sourceId,
        copied_mapping_count: 2,
      },
    });
    expect(harness.calls.some((call) => call.op === 'delete')).toBe(false);
  });

  it('creates a profile with no mapping insert when the source has no rows', async () => {
    harness.setSteps([
      { data: { id: campaignId }, error: null },
      { data: { id: sourceId, campaign_id: campaignId }, error: null },
      { data: [], error: null },
      { data: profileRow(), error: null },
      { error: null },
    ]);

    const result = await createProfile(
      { campaign_id: campaignId, name: 'Copied tracking', source_profile_id: sourceId },
      actorId,
    );

    expect(result.ok).toBe(true);
    expect(harness.calls.filter((call) => call.table === 'campaign_parameter_mappings')).toEqual([
      expect.objectContaining({ op: 'select' }),
    ]);
    expect(harness.calls.find((call) => call.table === 'admin_audit_logs')?.payload).toMatchObject({
      metadata: { copied_from_profile_id: sourceId, copied_mapping_count: 0 },
    });
  });

  it('does not look up a source when none is chosen', async () => {
    harness.setSteps([
      { data: { id: campaignId }, error: null },
      { data: profileRow(), error: null },
      { error: null },
    ]);

    const result = await createProfile(
      { campaign_id: campaignId, name: 'Copied tracking', source_profile_id: '' },
      actorId,
    );

    expect(result.ok).toBe(true);
    expect(harness.calls.map((call) => `${call.op}:${call.table}`)).toEqual([
      'select:campaigns',
      'insert:campaign_parameter_profiles',
      'insert:admin_audit_logs',
    ]);
    expect(harness.calls.at(-1)?.payload).toMatchObject({
      metadata: { campaign_id: campaignId, name: 'Copied tracking' },
    });
    expect(JSON.stringify(harness.calls.at(-1)?.payload)).not.toContain('copied_from_profile_id');
  });

  it('rejects a missing source before insert', async () => {
    harness.setSteps([
      { data: { id: campaignId }, error: null },
      { data: null, error: null },
    ]);
    const missing = await createProfile(
      { campaign_id: campaignId, name: 'Copied tracking', source_profile_id: sourceId },
      actorId,
    );
    expect(missing).toEqual({
      ok: false,
      error: 'Copy source profile does not exist.',
      status: 400,
    });
    expect(harness.calls.some((call) => call.op === 'insert')).toBe(false);
  });

  it('copies a profile from another campaign without its landing pages', async () => {
    harness.setSteps([
      { data: { id: campaignId }, error: null },
      { data: { id: sourceId, campaign_id: newId }, error: null },
      { data: sourceMappings, error: null },
      { data: profileRow(), error: null },
      { error: null },
      { error: null },
    ]);

    const result = await createProfile(
      { campaign_id: campaignId, name: 'Copied tracking', source_profile_id: sourceId },
      actorId,
    );

    expect(result.ok).toBe(true);
    const mappingInsert = harness.calls.find(
      (call) => call.table === 'campaign_parameter_mappings' && call.op === 'insert',
    );
    expect(mappingInsert?.payload).toEqual(
      sourceMappings.map((row) => ({ ...row, profile_id: newId, landing_page_id: null })),
    );
  });

  it('drops repeated destination parameters when landing pages cannot be copied', () => {
    const rows = [
      { ...sourceMappings[0], destination_param: 'cid', sort_order: 0 },
      { ...sourceMappings[1], destination_param: 'cid', landing_page_id: pageId, sort_order: 1 },
      { ...sourceMappings[1], destination_param: 's1', sort_order: 2 },
    ];
    expect(prepareCopiedMappings(rows, false).map((row) => row.destination_param)).toEqual(['cid', 's1']);
    expect(prepareCopiedMappings(rows, false).every((row) => row.landing_page_id === null)).toBe(true);
    expect(prepareCopiedMappings(rows, true)).toHaveLength(3);
  });

  it('removes the new profile when copying mappings fails', async () => {
    harness.setSteps([
      { data: { id: campaignId }, error: null },
      { data: { id: sourceId, campaign_id: campaignId }, error: null },
      { data: sourceMappings, error: null },
      { data: profileRow(), error: null },
      { error: { message: 'insert failed' } },
      { error: null },
    ]);

    const result = await createProfile(
      { campaign_id: campaignId, name: 'Copied tracking', source_profile_id: sourceId },
      actorId,
    );

    expect(result).toEqual({
      ok: false,
      error: 'Failed to copy parameter mappings.',
      status: 500,
    });
    expect(harness.calls.at(-1)).toMatchObject({
      table: 'campaign_parameter_profiles',
      op: 'delete',
    });
    expect(harness.calls.some((call) => call.table === 'admin_audit_logs')).toBe(false);

    harness.setSteps([
      { data: { id: campaignId }, error: null },
      { data: { id: sourceId, campaign_id: campaignId }, error: null },
      { data: sourceMappings, error: null },
      { data: profileRow(), error: null },
      { error: { message: 'insert failed' } },
      { error: { message: 'delete failed' } },
    ]);
    const stuck = await createProfile(
      { campaign_id: campaignId, name: 'Copied tracking', source_profile_id: sourceId },
      actorId,
    );
    expect(stuck.ok).toBe(false);
    if (!stuck.ok) {
      expect(stuck.error).toContain('left in place');
    }
  });
});
