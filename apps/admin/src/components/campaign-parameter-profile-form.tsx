'use client';
import { SearchSelect } from '@affluxa/ui';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { PARAMETER_PROFILE_STATUSES, validateParameterProfileWrite } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/campaign-parameters/campaign-parameters.module.css';
import { ClearStatusPill } from './clear-status-pill';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';

const STATUS_HINT: Record<string, string> = {
  draft: 'Not used for traffic yet',
  active: 'Applied to outbound clicks',
  archived: 'Kept for history only',
};

function CreateButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? 'Creating…' : 'Create profile'}
    </button>
  );
}

/**
 * New parameter profile. Posts campaign_id, name, status, description, and an
 * optional source_profile_id. When a source is chosen, that profile's mappings
 * are created on the new profile. Every profile is offered as a copy source.
 * Profiles for the chosen campaign stay listed beside the form.
 */
export function CampaignParameterProfileForm({
  action,
  campaigns,
  defaultCampaignId = '',
  existingProfiles = [],
}: {
  action: (formData: FormData) => Promise<void>;
  campaigns: readonly { id: string; name: string; status?: string }[];
  defaultCampaignId?: string;
  /** All profiles, shown in the copy list and filtered beside the form. */
  existingProfiles?: ReadonlyArray<{ id: string; campaign_id: string; name: string; status: string }>;
}) {
  const [campaignId, setCampaignId] = useState(campaigns.some((c) => c.id === defaultCampaignId) ? defaultCampaignId : '');
  const [name, setName] = useState('');
  const [status, setStatus] = useState('draft');
  const [description, setDescription] = useState('');
  const [sourceProfileId, setSourceProfileId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const campaign = campaigns.find((c) => c.id === campaignId) ?? null;
  const siblings = existingProfiles.filter((p) => p.campaign_id === campaignId);
  const campaignName = (id: string) => campaigns.find((item) => item.id === id)?.name ?? 'Unknown campaign';
  const copySources = [...existingProfiles].sort((a, b) => {
    const byCampaign = campaignName(a.campaign_id).localeCompare(campaignName(b.campaign_id));
    return byCampaign || a.name.localeCompare(b.name);
  });
  const source = existingProfiles.find((profile) => profile.id === sourceProfileId) ?? null;
  const duplicate = siblings.some((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase() && name.trim());

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const result = validateParameterProfileWrite({
      campaign_id: campaignId,
      name,
      status,
      description,
      source_profile_id: sourceProfileId,
    });
    if (!result.ok) {
      event.preventDefault();
      setError(result.error);
    }
  }

  return (
    <div className={ui.split}>
      <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.card} aria-labelledby="prof-new">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="prof-new">
            Profile
          </h2>
          <span className={ui.cardNote}>* required</span>
        </div>
        <label className={ui.field} htmlFor="prof-campaign">
          Campaign *
          <SearchSelect
            id="prof-campaign"
            name="campaign_id"
            required
            value={campaignId}
            onChange={(event) => {
              setCampaignId(event.target.value);
              setError(null);
            }}
            className={ui.input}
          >
            <option value="" disabled>
              Select campaign
            </option>
            {campaigns.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
                {option.status ? ` (${option.status})` : ''}
              </option>
            ))}
          </SearchSelect>
          {campaign?.status && campaign.status !== 'active' ? (
            <span className={ui.fieldHint}>This campaign is {campaign.status}; the profile only applies once it’s active.</span>
          ) : null}
        </label>
        <label className={ui.field} htmlFor="prof-copy">
          Copy mappings from
          <SearchSelect
            id="prof-copy"
            name="source_profile_id"
            value={sourceProfileId}
            onChange={(event) => {
              setSourceProfileId(event.target.value);
              setError(null);
            }}
            className={ui.input}
          >
            <option value="">Don&apos;t copy</option>
            {copySources.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.name} - {campaignName(profile.campaign_id)}
              </option>
            ))}
          </SearchSelect>
          <span className={ui.fieldHint}>
            {source
              ? source.campaign_id === campaignId
                ? `All parameter mappings from ${source.name} will be created on this profile.`
                : `All parameter mappings from ${source.name} will be created on this profile. Landing pages on that profile are not copied.`
              : copySources.length
                ? 'Leave empty to start with no mappings.'
                : 'No profiles to copy yet.'}
          </span>
        </label>
        <label className={ui.field} htmlFor="prof-name">
          <span className={ui.fieldLabel}>
            Profile name *<span className={ui.fieldHint}>{name.length} / 120</span>
          </span>
          <input
            id="prof-name"
            name="name"
            required
            maxLength={120}
            placeholder="Default tracking"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
            className={ui.input}
          />
          {duplicate ? <span className={ui.fieldError}>This campaign already has a profile with this name.</span> : null}
        </label>
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Status</legend>
          <div className={styles.statusCards}>
            {PARAMETER_PROFILE_STATUSES.map((option) => (
              <label key={option} className={styles.statusCard}>
                <input type="radio" name="status" value={option} checked={status === option} onChange={() => setStatus(option)} />
                <ClearStatusPill status={option} />
                <span className={ui.fieldHint}>{STATUS_HINT[option]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className={ui.field} htmlFor="prof-description">
          Description
          <textarea
            id="prof-description"
            name="description"
            rows={3}
            placeholder="What traffic this profile is for"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className={`${ui.input} ${ui.textarea}`}
          />
        </label>
        {error ? (
          <p className={ui.fieldError} role="alert">
            {error}
          </p>
        ) : null}
        <div className={ui.formFoot}>
          <CreateButton />
          <Link href="/campaign-parameters" className={ui.btn}>
            Cancel
          </Link>
          <span className={`${ui.note} ${ui.pushRight}`}>
            {source ? `Mappings from ${source.name} will be copied` : 'Add mappings after creating it'}
          </span>
        </div>
      </form>

      <div className={ui.col}>
        <section className={ui.card} aria-labelledby="prof-existing">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="prof-existing">
              Existing profiles
            </h2>
            <span className={ui.cardNote}>{campaign?.name ?? 'Select a campaign'}</span>
          </div>
          {!campaign ? (
            <p className={ui.note}>Pick a campaign to see its profiles.</p>
          ) : siblings.length ? (
            <ul className={ui.list}>
              {siblings.map((profile) => (
                <li key={profile.id} className={ui.listRow}>
                  <b className={ui.ellipsis}>{profile.name}</b>
                  <span />
                  <ClearStatusPill status={profile.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p className={ui.note}>No profiles for this campaign yet.</p>
          )}
          <p className={ui.note}>Use clear, distinct names per campaign.</p>
        </section>
        <section className={ui.card} aria-labelledby="prof-next">
          <h2 className={ui.cardTitle} id="prof-next">
            After you create it
          </h2>
          <ol className={ui.steps}>
            {[
              ['Add mappings', 'Map click values (click_id, sub1…) to the parameters your landing pages read.'],
              ['Check the preview', 'The outbound URL preview shows what a click will look like.'],
              ['Activate', 'Set the profile to active when the campaign is ready for traffic.'],
            ].map(([title, detail], index) => (
              <li key={title} className={ui.step}>
                <span className={ui.stepNum} aria-hidden="true">
                  {index + 1}
                </span>
                <span className={ui.stepText}>
                  <b>{title}</b>
                  <span>{detail}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
