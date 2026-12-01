'use client';
import { SearchSelect } from '@affluxa/ui';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import type { AffiliateCampaignRecord } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/assignments/assignments.module.css';
import {
  RESERVED_PERMISSION_PATTERN,
  campaignDefaultLabel,
  checkPermissionsJson,
  effectivePayout,
  type AffiliateRef,
  type CampaignRef,
} from '@/lib/affiliate-campaigns/assignment-view';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';

const MODELS = ['CPL', 'CPA', 'RevShare', 'fixed'] as const;

export type ExistingAssignment = Pick<
  AffiliateCampaignRecord,
  'id' | 'affiliate_id' | 'campaign_id' | 'status' | 'payout_amount' | 'payout_currency' | 'payout_model' | 'permissions' | 'notes'
>;

type Values = {
  affiliate_id: string;
  campaign_id: string;
  status: string;
  payout_amount: string;
  payout_currency: string;
  payout_model: string;
  permissions: string;
  notes: string;
};

function SaveButton({ updating }: { updating: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? 'Saving…' : updating ? 'Save assignment (update)' : 'Save assignment'}
    </button>
  );
}

function valuesFrom(existing: ExistingAssignment | undefined, affiliateId: string, campaignId: string): Values {
  return {
    affiliate_id: affiliateId,
    campaign_id: campaignId,
    status: existing?.status ?? 'active',
    payout_amount: existing?.payout_amount != null ? String(existing.payout_amount) : '',
    payout_currency: existing?.payout_currency ?? '',
    payout_model: existing?.payout_model ?? '',
    permissions: existing ? JSON.stringify(existing.permissions ?? {}) : '{}',
    notes: existing?.notes ?? '',
  };
}

/**
 * Assign a campaign to an affiliate. Posts the same fields as before to
 * upsertAssignmentAction (an existing pair is updated). Opening it with
 * ?affiliate_id=&campaign_id= of an existing pair prefills that assignment.
 */
export function AssignmentForm({
  action,
  affiliates,
  campaigns,
  assignments,
  initialAffiliateId,
  initialCampaignId,
}: {
  action: (formData: FormData) => Promise<void>;
  affiliates: AffiliateRef[];
  campaigns: CampaignRef[];
  /** Existing assignments, to warn about (and describe) an already-assigned pair. */
  assignments: ExistingAssignment[];
  initialAffiliateId?: string;
  initialCampaignId?: string;
}) {
  const startAffiliate = affiliates.some((a) => a.id === initialAffiliateId) ? initialAffiliateId! : '';
  const startCampaign = campaigns.some((c) => c.id === initialCampaignId) ? initialCampaignId! : '';
  const [values, setValues] = useState<Values>(() =>
    valuesFrom(
      assignments.find((row) => row.affiliate_id === startAffiliate && row.campaign_id === startCampaign),
      startAffiliate,
      startCampaign,
    ),
  );
  const [jsonTouched, setJsonTouched] = useState(false);

  const set = (key: keyof Values) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [key]: key === 'payout_currency' ? event.target.value.toUpperCase() : event.target.value }));

  /**
   * Picking a pair loads that pair's saved values when it already exists (an upsert
   * overwrites every field), and clears values carried over from another pair.
   */
  const setPair = (key: 'affiliate_id' | 'campaign_id') => (event: { target: { value: string } }) =>
    setValues((current) => {
      const next = { ...current, [key]: event.target.value };
      const was = assignments.find((row) => row.affiliate_id === current.affiliate_id && row.campaign_id === current.campaign_id);
      const now = assignments.find((row) => row.affiliate_id === next.affiliate_id && row.campaign_id === next.campaign_id);
      if (now) return valuesFrom(now, next.affiliate_id, next.campaign_id);
      if (was) return valuesFrom(undefined, next.affiliate_id, next.campaign_id);
      return next;
    });

  const affiliate = affiliates.find((a) => a.id === values.affiliate_id) ?? null;
  const campaign = campaigns.find((c) => c.id === values.campaign_id) ?? null;
  const existing = assignments.find((row) => row.affiliate_id === values.affiliate_id && row.campaign_id === values.campaign_id);
  const amount = values.payout_amount.trim() === '' ? null : Number(values.payout_amount);
  const effective = effectivePayout(
    {
      payout_amount: amount != null && Number.isFinite(amount) ? amount : null,
      payout_currency: values.payout_currency.trim() || null,
      payout_model: values.payout_model || null,
    },
    campaign,
  );
  const json = checkPermissionsJson(values.permissions);
  const visible = values.status === 'active' && affiliate?.status === 'active' && campaign?.status === 'active';

  const warnings: Array<{ title: string; text: string }> = [];
  if (existing) {
    warnings.push({
      title: 'Already assigned.',
      text: `This pair has an ${existing.status} assignment — its saved values are loaded below, and saving updates it.`,
    });
  }
  if (affiliate && affiliate.status !== 'active') {
    warnings.push({ title: `Affiliate is ${affiliate.status}.`, text: 'Its portal users can’t sign in until it is active again.' });
  }
  if (campaign && campaign.status !== 'active') {
    warnings.push({ title: `Campaign is ${campaign.status}.`, text: 'The affiliate won’t receive traffic or links while it isn’t active.' });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (!json.ok) {
      event.preventDefault();
      setJsonTouched(true);
      document.getElementById('asg-permissions')?.focus();
    }
  }

  return (
    <div className={ui.split}>
      <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.col}>
        <section className={ui.card} aria-labelledby="asg-who">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="asg-who">
              Who and what
            </h2>
            <span className={ui.cardNote}>* required</span>
          </div>
          <div className={ui.grid2}>
            <label className={ui.field} htmlFor="asg-affiliate">
              Affiliate *
              <SearchSelect id="asg-affiliate" name="affiliate_id" required value={values.affiliate_id} onChange={setPair('affiliate_id')} className={ui.input}>
                <option value="" disabled>
                  Select affiliate
                </option>
                {affiliates.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name} ({option.status})
                  </option>
                ))}
              </SearchSelect>
            </label>
            <label className={ui.field} htmlFor="asg-campaign">
              Campaign *
              <SearchSelect id="asg-campaign" name="campaign_id" required value={values.campaign_id} onChange={setPair('campaign_id')} className={ui.input}>
                <option value="" disabled>
                  Select campaign
                </option>
                {campaigns.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name} ({option.status})
                  </option>
                ))}
              </SearchSelect>
            </label>
          </div>
          {warnings.map((warning) => (
            <p key={warning.title} className={styles.warn} role="status">
              <b>{warning.title}</b>
              <span>{warning.text}</span>
            </p>
          ))}
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Status</legend>
            <div className={styles.segmented}>
              {['active', 'inactive'].map((status) => (
                <label key={status}>
                  <input type="radio" name="status" value={status} checked={values.status === status} onChange={set('status')} />
                  {status === 'active' ? 'Active' : 'Inactive'}
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        <section className={ui.card} aria-labelledby="asg-payout">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="asg-payout">
              Payout override
            </h2>
            <span className={ui.cardNote}>Leave empty to use the campaign default</span>
          </div>
          <div className={styles.grid3}>
            <label className={ui.field} htmlFor="asg-amount">
              Payout override amount
              <input
                id="asg-amount"
                name="payout_amount"
                type="number"
                step="0.01"
                min="0"
                value={values.payout_amount}
                onChange={set('payout_amount')}
                placeholder={campaign?.payout_amount != null ? String(campaign.payout_amount) : undefined}
                className={`${ui.input} ${ui.inputMono}`}
              />
            </label>
            <label className={ui.field} htmlFor="asg-currency">
              Currency override
              <input
                id="asg-currency"
                name="payout_currency"
                value={values.payout_currency}
                onChange={set('payout_currency')}
                maxLength={3}
                placeholder={campaign?.payout_currency ?? 'USD'}
                className={`${ui.input} ${ui.inputMono}`}
              />
            </label>
            <label className={ui.field} htmlFor="asg-model">
              Payout model override
              <SearchSelect id="asg-model" name="payout_model" value={values.payout_model} onChange={set('payout_model')} className={ui.input}>
                <option value="">Use campaign default</option>
                {MODELS.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </SearchSelect>
            </label>
          </div>
          <div className={styles.compare}>
            <div>
              <span>Campaign default</span>
              <b>{campaign ? campaignDefaultLabel(campaign) : 'Select a campaign'}</b>
            </div>
            <span className={styles.arrow} aria-hidden="true">
              →
            </span>
            <div>
              <span>This affiliate gets</span>
              <b style={effective.hasOverride ? { color: 'var(--p-acc)' } : undefined}>{campaign || effective.hasOverride ? effective.label : '—'}</b>
            </div>
          </div>
        </section>

        <section className={ui.card} aria-labelledby="asg-perms">
          <h2 className={ui.cardTitle} id="asg-perms">
            Permissions &amp; notes
          </h2>
          <label className={ui.field} htmlFor="asg-permissions">
            <span className={ui.fieldLabel}>
              Permissions JSON
              <span className={json.ok ? styles.jsonOk : styles.jsonBad} aria-live="polite">
                {json.ok ? `✓ ${json.message}` : json.message}
              </span>
            </span>
            <textarea
              id="asg-permissions"
              name="permissions"
              rows={4}
              spellCheck={false}
              value={values.permissions}
              onChange={set('permissions')}
              onBlur={() => setJsonTouched(true)}
              aria-invalid={!json.ok && jsonTouched ? true : undefined}
              aria-describedby="asg-permissions-hint"
              className={`${ui.input} ${ui.inputMono} ${ui.textarea}`}
            />
            <span id="asg-permissions-hint" className={ui.fieldHint}>
              Object of extra flags. Keys containing {RESERVED_PERMISSION_PATTERN} are blocked.
            </span>
          </label>
          <label className={ui.field} htmlFor="asg-notes">
            Notes
            <textarea id="asg-notes" name="notes" rows={3} value={values.notes} onChange={set('notes')} className={`${ui.input} ${ui.textarea}`} />
          </label>
          <div className={ui.formFoot}>
            <SaveButton updating={Boolean(existing)} />
            <Link href="/assignments" className={ui.btn}>
              Cancel
            </Link>
            <span className={`${ui.note} ${ui.mono} ${ui.pushRight}`}>Changes are audited</span>
          </div>
        </section>
      </form>

      <section className={`${ui.card} ${styles.sticky}`} aria-labelledby="asg-summary">
        <h2 className={ui.cardTitle} id="asg-summary">
          Summary
        </h2>
        <dl className={ui.kv}>
          <dt>Affiliate</dt>
          <dd>
            <b>{affiliate?.name ?? '—'}</b>
          </dd>
          <dt>Campaign</dt>
          <dd>
            <b>{campaign?.name ?? '—'}</b>
          </dd>
          <dt>Status</dt>
          <dd>
            <b>{values.status === 'active' ? 'Active' : 'Inactive'}</b>
          </dd>
          <dt>Payout</dt>
          <dd>
            <b>{campaign || effective.hasOverride ? effective.label : '—'}</b>
          </dd>
          <dt>Visible to affiliate</dt>
          <dd>
            <b className={visible ? ui['tone-active'] : ui['tone-inactive']} style={{ color: 'var(--tone)' }}>
              {affiliate && campaign ? (visible ? 'Yes' : 'No') : '—'}
            </b>
          </dd>
        </dl>
        <p className={styles.softBox}>
          Affiliates can see campaign details only while an <b>active</b> assignment exists. Inactive history stays admin-only.
        </p>
        {existing ? (
          <div className={styles.lineBox}>
            <b>Current assignment</b>
            <span className={ui.muted}>
              {existing.status} · override{' '}
              {existing.payout_amount == null ? 'none' : `${existing.payout_amount} ${existing.payout_currency ?? ''}`.trim()}
              {existing.payout_model ? ` · ${existing.payout_model}` : ''}
            </span>
          </div>
        ) : null}
      </section>
    </div>
  );
}
