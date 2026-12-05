'use client';
import { SearchSelect } from '@affluxa/ui';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { APPROVED_ROTATOR_MACROS, assertSingleFallback, validateRotatorDestinationWrite } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import { DeleteRecordButton } from '@/components/delete-record-button';
import styles from '@/app/rotators/rotators.module.css';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';
import { destinationPayloadFromForm } from '@/lib/rotators/rotator-payload';
import { DESTINATION_STATUS_TONE, cap, percent, targetShares } from '@/lib/rotators/rotator-view';

export type DestinationRow = {
  id: string;
  label: string;
  short_code?: string | null;
  landing_page_id: string;
  landingPageLabel: string | null;
  destination_url: string;
  weight: number;
  daily_cap: number | null;
  status: string;
  is_fallback: boolean;
  current_weight: number;
  sort_order: number;
  /** Today's stats (null when analytics are unavailable). */
  accepted: number | null;
  actualShare: number | null;
};

export type LandingOption = { id: string; label: string; destination_url: string; campaignName?: string; assignable: boolean; inScope?: boolean };

const SWATCHES = ['oklch(0.55 0.2 275)', 'oklch(0.62 0.15 200)', 'oklch(0.66 0.15 150)', 'oklch(0.72 0.14 80)', 'oklch(0.62 0.18 25)', 'oklch(0.58 0.16 320)'];
export const swatch = (index: number) => SWATCHES[index % SWATCHES.length];

const MACRO_NOTES: Record<string, string> = {
  affiliate_id: '9-digit partner code',
  campaign_id: '9-digit campaign code',
  rotator_id: '9-digit rotator code',
  click_id: 'Generated click id',
  subid: 'Primary sub-id',
  source: 'Traffic source',
  destination_id: '9-digit destination code',
  landing_page_id: '9-digit landing page code',
  timestamp: 'Unix / ISO timestamp',
  affiliate_code: '9-digit partner code',
  campaign_code: '9-digit campaign code',
  rotator_code: '9-digit rotator code',
  destination_code: '9-digit destination code',
  landing_page_code: '9-digit landing page code',
};

type Draft = {
  label: string;
  landing_page_id: string;
  destination_url: string;
  weight: string;
  daily_cap: string;
  status: string;
  is_fallback: boolean;
};

const EMPTY_DRAFT: Draft = { label: '', landing_page_id: '', destination_url: '', weight: '1', daily_cap: '', status: 'active', is_fallback: false };

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? 'Saving…' : label}
    </button>
  );
}

/** Calls onSuccess when a submission finishes (pending true → false) without an ?error=. */
function SettleWatcher({ error, onSuccess }: { error?: string; onSuccess: () => void }) {
  const { pending } = useFormStatus();
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !pending && !error) onSuccess();
    was.current = pending;
  }, [pending, error, onSuccess]);
  return null;
}

function ToggleSubmit({ paused, label }: { paused: boolean; label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`${ui.btn} ${ui.btnSm}`} disabled={pending} aria-label={`${paused ? 'Resume' : 'Pause'} ${label}`}>
      {pending ? '…' : paused ? 'Resume' : 'Pause'}
    </button>
  );
}

/** Pause / resume one destination: re-posts its current values with the status flipped. */
function StatusToggle({ rotatorId, row, action }: { rotatorId: string; row: DestinationRow; action: (formData: FormData) => Promise<void> }) {
  const paused = row.status !== 'active';
  return (
    <form action={action} className={styles.inline}>
      <input type="hidden" name="rotator_id" value={rotatorId} />
      <input type="hidden" name="destination_id" value={row.id} />
      <input type="hidden" name="landing_page_id" value={row.landing_page_id} />
      <input type="hidden" name="label" value={row.label} />
      <input type="hidden" name="destination_url" value={row.destination_url} />
      <input type="hidden" name="weight" value={String(row.weight)} />
      {row.daily_cap != null ? <input type="hidden" name="daily_cap" value={String(row.daily_cap)} /> : null}
      <input type="hidden" name="status" value={paused ? 'active' : 'paused'} />
      {row.is_fallback ? <input type="hidden" name="is_fallback" value="1" /> : null}
      <input type="hidden" name="sort_order" value={String(row.sort_order)} />
      <ToggleSubmit paused={paused} label={row.label} />
    </form>
  );
}

function CapCell({ row }: { row: DestinationRow }) {
  if (row.is_fallback) return <span className={ui.muted}>No cap</span>;
  if (row.daily_cap == null)
    return (
      <span className={styles.cellStack}>
        <b>∞</b>
        {row.accepted != null ? <span className={ui.sub}>{row.accepted} accepted</span> : null}
      </span>
    );
  const used = row.accepted ?? 0;
  const ratio = row.daily_cap === 0 ? 1 : Math.min(1, used / row.daily_cap);
  return (
    <span className={styles.cellStack}>
      <b>
        {row.accepted ?? '—'} / {row.daily_cap}
      </b>
      <span className={`${styles.meter} ${ratio >= 1 ? styles.meterFull : ''}`} aria-hidden="true">
        <span style={{ width: `${ratio * 100}%` }} />
      </span>
      {ratio >= 1 ? <span className={ui.sub}>Capped today</span> : null}
    </span>
  );
}

/**
 * Destinations of a rotator: weight bar, table, pause/resume and an add/edit editor.
 * Adding posts the same fields as before to createDestinationAction; editing posts
 * them plus destination_id to updateDestinationAction.
 */
export function RotatorDestinations({
  rotatorId,
  destinations,
  landingPages,
  createAction,
  updateAction,
  error: serverError,
}: {
  rotatorId: string;
  destinations: DestinationRow[];
  /** Landing pages offered in the picker (the rotator's campaigns, or all). */
  landingPages: LandingOption[];
  createAction: (formData: FormData) => Promise<void>;
  updateAction: (formData: FormData) => Promise<void>;
  /** Current ?error= value; the editor stays open when a save failed. */
  error?: string;
}) {
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [error, setError] = useState<string | null>(null);
  const [pageOther, setPageOther] = useState(false);
  const urlRef = useRef<HTMLInputElement>(null);
  const urlFocused = useRef(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const closeEditor = useCallback(() => setEditing(null), []);
  const shares = targetShares(destinations as never);
  const regular = destinations.filter((d) => !d.is_fallback && d.status === 'active');
  const totalWeight = regular.reduce((sum, d) => sum + d.weight, 0);
  const colorOf = new Map(destinations.map((d, i) => [d.id, swatch(i)]));
  const editRow = editing && editing !== 'new' ? destinations.find((d) => d.id === editing) ?? null : null;
  const pageOptions =
    editRow && editRow.landing_page_id && !landingPages.some((p) => p.id === editRow.landing_page_id)
      ? [{ id: editRow.landing_page_id, label: editRow.landingPageLabel ?? `${editRow.landing_page_id.slice(0, 8)}…`, destination_url: '', assignable: true }, ...landingPages]
      : landingPages;
  const pickedPage = pageOptions.find((p) => p.id === draft.landing_page_id);
  const set = (patch: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setError(null);
  };

  function open(row: DestinationRow | null) {
    setEditing(row ? row.id : 'new');
    setDraft(
      row
        ? {
            label: row.label,
            landing_page_id: row.landing_page_id,
            destination_url: row.destination_url,
            weight: String(row.weight),
            daily_cap: row.daily_cap == null ? '' : String(row.daily_cap),
            status: row.status,
            is_fallback: row.is_fallback,
          }
        : EMPTY_DRAFT,
    );
    setError(null);
    setPageOther(false);
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }

  function insertMacro(macro: string) {
    const token = `{${macro}}`;
    const input = urlRef.current;
    const value = draft.destination_url;
    const start = urlFocused.current ? input?.selectionStart ?? value.length : value.length;
    const end = urlFocused.current ? input?.selectionEnd ?? value.length : value.length;
    set({ destination_url: value.slice(0, start) + token + value.slice(end) });
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const payload = destinationPayloadFromForm(new FormData(event.currentTarget));
    const parsed = validateRotatorDestinationWrite(payload);
    const single = assertSingleFallback(destinations, { id: editRow?.id, is_fallback: payload.is_fallback });
    const problem = !parsed.ok ? parsed.error : !single.ok ? single.error : null;
    if (problem) {
      event.preventDefault();
      setError(problem);
    }
  }

  return (
    <section className={ui.card} aria-labelledby="rd-title">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="rd-title">
          Destinations <span className={ui.tabCount}>{destinations.length}</span>
        </h2>
        <button type="button" className={`${ui.btn} ${ui.btnSm} ${ui.pushRight}`} onClick={() => open(null)} aria-expanded={editing === 'new'}>
          + Add destination
        </button>
      </div>

      {destinations.length === 0 ? (
        <div className={ui.emptySm}>
          <b>No destinations</b>
          <p>Add weighted regular destinations and optional fallback.</p>
        </div>
      ) : (
        <>
          {totalWeight > 0 ? (
            <div>
              <div className={styles.weightHead}>
                <span>TARGET SHARE OF REGULAR TRAFFIC</span>
                <span>Total weight {totalWeight}</span>
              </div>
              <div className={styles.weightBar} role="img" aria-label={regular.map((d) => `${d.label} ${percent(shares.get(d.id))}`).join(', ')}>
                {regular.map((d) => (
                  <span key={d.id} title={`${d.label} · ${percent(shares.get(d.id))}`} style={{ width: `${(d.weight / totalWeight) * 100}%`, background: colorOf.get(d.id) }} />
                ))}
              </div>
            </div>
          ) : null}
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <caption className="afx-visually-hidden">Rotator destinations</caption>
              <colgroup>
                <col style={{ width: '36%' }} />
                <col style={{ width: '72px' }} />
                <col style={{ width: '96px' }} />
                <col style={{ width: '18%' }} />
                <col style={{ width: '96px' }} />
                <col style={{ width: '128px' }} />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">Destination</th>
                  <th scope="col">Weight</th>
                  <th scope="col">Share</th>
                  <th scope="col">Daily cap · accepted</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="afx-visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {destinations.map((row) => (
                  <tr key={row.id} className={editing === row.id ? ui.rowActive : undefined}>
                    <td>
                      <span className={styles.cellStack}>
                        <span className={styles.destName}>
                          <span className={styles.swatch} style={{ background: colorOf.get(row.id) }} aria-hidden="true" />
                          <b className={ui.ellipsis}>{row.label}</b>
                          {row.is_fallback ? <span className={styles.fbTag}>FALLBACK</span> : null}
                        </span>
                        <span className={`${ui.sub} ${ui.mono} ${ui.ellipsis}`} title={row.destination_url}>
                          {row.destination_url}
                        </span>
                        {row.short_code ? <span className={`${ui.sub} ${ui.mono}`}>Code {row.short_code}</span> : null}
                        {row.landingPageLabel ? <span className={`${ui.sub} ${ui.ellipsis}`}>LP · {row.landingPageLabel}</span> : null}
                      </span>
                    </td>
                    <td>
                      <b>{row.weight}</b>
                    </td>
                    <td>
                      <span className={styles.cellStack}>
                        <b>{row.is_fallback ? '—' : percent(shares.get(row.id) ?? null)}</b>
                        <span className={ui.sub}>{row.actualShare == null ? 'no clicks' : `${percent(row.actualShare)} actual`}</span>
                      </span>
                    </td>
                    <td>
                      <CapCell row={row} />
                    </td>
                    <td>
                      <span className={`${ui.pill} ${ui[DESTINATION_STATUS_TONE[row.status] ?? 'tone-archived']}`}>{cap(row.status)}</span>
                    </td>
                    <td>
                      <span className={styles.rowActions}>
                        <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={() => open(row)} aria-label={`Edit ${row.label}`}>
                          Edit
                        </button>
                        <StatusToggle rotatorId={rotatorId} row={row} action={updateAction} />
                        <DeleteRecordButton resource="rotator-destinations" id={row.id} name={row.label} kind="destination" />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className={ui.cards} aria-label="Rotator destinations">
            {destinations.map((row) => (
              <li key={row.id} className={ui.mCard}>
                <span className={ui.mCardTop}>
                  <span className={styles.destName}>
                    <span className={styles.swatch} style={{ background: colorOf.get(row.id) }} aria-hidden="true" />
                    <b className={ui.ellipsis}>{row.label}</b>
                    {row.is_fallback ? <span className={styles.fbTag}>FALLBACK</span> : null}
                  </span>
                  <span className={`${ui.pill} ${ui[DESTINATION_STATUS_TONE[row.status] ?? 'tone-archived']}`}>{cap(row.status)}</span>
                </span>
                <span className={ui.sub}>
                  Weight {row.weight}
                  {row.is_fallback ? '' : ` · ${percent(shares.get(row.id) ?? null)} target`} ·{' '}
                  {row.is_fallback ? 'no cap' : row.daily_cap == null ? 'no cap' : `${row.accepted ?? '—'} / ${row.daily_cap} today`}
                </span>
                <span className={`${ui.sub} ${ui.mono} ${ui.ellipsis}`}>{row.destination_url}</span>
                <span className={styles.rowActions} style={{ justifyContent: 'flex-start' }}>
                  <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={() => open(row)}>
                    Edit
                  </button>
                  <StatusToggle rotatorId={rotatorId} row={row} action={updateAction} />
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {editing ? (
        <div ref={panelRef} className={styles.addPanel}>
          <form action={editRow ? updateAction : createAction} onSubmit={onSubmit} onReset={keepControlledValues} aria-labelledby="rd-edit-title" className={ui.col}>
            <div className={ui.cardHead}>
              <h3 className={ui.cardTitle} id="rd-edit-title">
                {editRow ? `Edit ${editRow.label}` : 'Add destination'}
              </h3>
              <span className={ui.cardNote}>* required</span>
            </div>
            <SettleWatcher error={serverError} onSuccess={closeEditor} />
            <input type="hidden" name="rotator_id" value={rotatorId} />
            {editRow ? (
              <>
                <input type="hidden" name="destination_id" value={editRow.id} />
                <input type="hidden" name="sort_order" value={String(editRow.sort_order)} />
              </>
            ) : null}
            <div className={ui.grid2}>
              <label className={ui.field} htmlFor="rd-label">
                Label *
                <input
                  id="rd-label"
                  name="label"
                  required
                  maxLength={200}
                  value={draft.label}
                  onChange={(e) => set({ label: e.target.value })}
                  placeholder="Quiz · mobile"
                  className={ui.input}
                />
              </label>
              <label className={ui.field} htmlFor="rd-lp">
                Landing page *
                {pageOptions.length ? (
                  <SearchSelect
                    id="rd-lp"
                    name={pageOther ? undefined : 'landing_page_id'}
                    required
                    value={pageOther ? '__other' : draft.landing_page_id}
                    onChange={(e) => {
                      if (e.target.value === '__other') {
                        setPageOther(true);
                        set({ landing_page_id: '' });
                        return;
                      }
                      setPageOther(false);
                      const page = pageOptions.find((p) => p.id === e.target.value);
                      set({
                        landing_page_id: e.target.value,
                        destination_url: page?.destination_url || draft.destination_url,
                        label: draft.label || page?.label || '',
                      });
                    }}
                    className={ui.input}
                  >
                    <option value="" disabled>
                      Select landing page
                    </option>
                    {[
                      { label: 'This rotator’s campaigns', pages: pageOptions.filter((p) => p.inScope !== false) },
                      { label: 'Other campaigns', pages: pageOptions.filter((p) => p.inScope === false) },
                    ]
                      .filter((group) => group.pages.length)
                      .map((group, index, groups) => {
                        const options = group.pages.map((page) => (
                          <option key={page.id} value={page.id}>
                            {page.label}
                            {page.campaignName ? ` · ${page.campaignName}` : ''}
                            {page.assignable ? '' : ' (not assignable)'}
                          </option>
                        ));
                        return groups.length > 1 ? (
                          <optgroup key={group.label} label={group.label}>
                            {options}
                          </optgroup>
                        ) : (
                          options
                        );
                      })}
                    <option value="__other">Other landing page (enter ID)…</option>
                  </SearchSelect>
                ) : null}
                {!pageOptions.length || pageOther ? (
                  <input
                    id={pageOptions.length ? 'rd-lp-id' : 'rd-lp'}
                    name="landing_page_id"
                    required
                    aria-label={pageOptions.length ? 'Landing page ID' : undefined}
                    value={draft.landing_page_id}
                    onChange={(e) => set({ landing_page_id: e.target.value })}
                    placeholder="Landing page ID (UUID)"
                    className={`${ui.input} ${ui.inputMono}`}
                  />
                ) : null}
                {pickedPage && !pickedPage.assignable ? (
                  <span className={ui.fieldError}>This landing page isn’t approved/healthy, so it shouldn’t receive traffic.</span>
                ) : pageOptions.length ? (
                  <span className={ui.fieldHint}>Picking a page fills the destination URL.</span>
                ) : null}
              </label>
            </div>
            <label className={ui.field} htmlFor="rd-url">
              Destination URL (https) *
              <input
                id="rd-url"
                ref={urlRef}
                name="destination_url"
                required
                spellCheck={false}
                value={draft.destination_url}
                onFocus={() => {
                  urlFocused.current = true;
                }}
                onChange={(e) => set({ destination_url: e.target.value })}
                placeholder="https://offers.example.com/land?aff={affiliate_id}&clk={click_id}"
                className={`${ui.input} ${ui.inputMono}`}
              />
              <span className={ui.fieldHint}>https only; private hosts are rejected. Macros are filled per click.</span>
            </label>
            <div className={styles.fieldset}>
              <span className={styles.legend}>Destination macros · click to insert</span>
              <span className={styles.chips}>
                {APPROVED_ROTATOR_MACROS.map((macro) => (
                  <button key={macro} type="button" className={styles.macro} title={MACRO_NOTES[macro] ?? 'Sub-id'} onClick={() => insertMacro(macro)}>
                    {`{${macro}}`}
                  </button>
                ))}
              </span>
            </div>
            <div className={ui.grid2}>
              <label className={ui.field} htmlFor="rd-weight">
                Weight
                <input
                  id="rd-weight"
                  name="weight"
                  type="number"
                  min={1}
                  max={10000}
                  step={1}
                  value={draft.weight}
                  onChange={(e) => set({ weight: e.target.value })}
                  className={ui.input}
                />
                <span className={ui.fieldHint}>1–10000, relative to the other regular destinations.</span>
              </label>
              <label className={ui.field} htmlFor="rd-cap">
                Daily accepted-lead cap
                <input
                  id="rd-cap"
                  name="daily_cap"
                  type="number"
                  min={0}
                  step={1}
                  value={draft.is_fallback ? '' : draft.daily_cap}
                  disabled={draft.is_fallback}
                  onChange={(e) => set({ daily_cap: e.target.value })}
                  placeholder={draft.is_fallback ? 'Fallbacks have no cap' : 'Empty = no cap'}
                  className={ui.input}
                />
              </label>
            </div>
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>Status</legend>
              <div className={styles.segmented}>
                {['active', 'paused'].map((status) => (
                  <label key={status}>
                    <input type="radio" name="status" value={status} checked={draft.status === status} onChange={() => set({ status })} />
                    {cap(status)}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className={styles.check}>
              <input type="checkbox" name="is_fallback" value="1" checked={draft.is_fallback} onChange={(e) => set({ is_fallback: e.target.checked })} />
              Fallback destination
              <small>Takes traffic when every regular destination is capped. One per rotator; no daily cap.</small>
            </label>
            {error ? (
              <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
                <b>Fix before saving:</b>
                <span>{error}</span>
              </p>
            ) : null}
            <div className={ui.formFoot}>
              <Submit label={editRow ? 'Save destination' : 'Add destination'} />
              <button type="button" className={ui.btn} onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </section>
  );
}
