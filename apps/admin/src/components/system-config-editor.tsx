'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import {
  DEFAULT_BRANDING_THEME,
  SYSTEM_THEME_MODES,
  type BrandingThemeColors,
  type SystemSettings,
  type SystemThemeMode,
} from '@affluxa/shared';
import { saveBrandingThemeAction, saveSystemSettingsAction } from '@/app/system/actions';
import styles from '@/app/system/system.module.css';
import {
  ASSET_LABELS,
  BRANDING_COLOR_FIELDS,
  FIELD_TAB,
  HEX_COLOR,
  SYSTEM_TABS,
  contrastLabel,
  contrastRatio,
  diffDrafts,
  formatBytes,
  formatDateExample,
  formatMoneyExample,
  formatTimestamp,
  hasDraftErrors,
  newFooterRow,
  serializeFooterRows,
  summarizeHistory,
  textOn,
  toDraft,
  validateDraft,
  type DraftTextField,
  type SettingsDraft,
  type SystemAssetView,
  type SystemHistoryEntry,
  type SystemTab,
} from '@/lib/system/system-config-view';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';

const SETTINGS_FORM_ID = 'afx-system-settings';
const BRANDING_FORM_ID = 'afx-system-branding';
const TAB_STORAGE_KEY = 'afx-system-tab';

const TIMEZONES = ['Europe/Amsterdam', 'UTC', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'Asia/Kolkata'].map(
  (zone) => ({ value: zone, label: zone }),
);
const DATE_FORMATS = ['YYYY-MM-DD', 'DD-MM-YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY'].map((format) => ({
  value: format,
  label: format,
}));
const NUMBER_FORMATS = [
  { value: 'en-US', label: 'en-US · 1,234.56' },
  { value: 'en-GB', label: 'en-GB · 1,234.56' },
  { value: 'nl-NL', label: 'nl-NL · 1.234,56' },
  { value: 'de-DE', label: 'de-DE · 1.234,56' },
];
const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'nl', label: 'Nederlands' },
  { value: 'de', label: 'Deutsch' },
  { value: 'fr', label: 'Français' },
  { value: 'es', label: 'Español' },
];
const THEME_MODE_LABEL: Record<SystemThemeMode, string> = { light: 'Light', dark: 'Dark', system: 'System' };

function cls(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

function isTab(value: string | null): value is SystemTab {
  return SYSTEM_TABS.some((tab) => tab.key === value);
}

const noopSubscribe = () => () => {};

function readStoredTab(): SystemTab | null {
  try {
    const value = window.sessionStorage.getItem(TAB_STORAGE_KEY);
    return isTab(value) ? value : null;
  } catch {
    return null;
  }
}

const EDITS_STORAGE_KEY = 'afx-system-pending-edits';

type PendingEdits = { draft: SettingsDraft; colors: BrandingThemeColors };

/** Raw JSON string (stable snapshot for useSyncExternalStore), or null. */
function readPendingEdits(): string | null {
  try {
    return window.sessionStorage.getItem(EDITS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function storePendingEdits(edits: PendingEdits) {
  try {
    window.sessionStorage.setItem(EDITS_STORAGE_KEY, JSON.stringify(edits));
  } catch {
    // Storage unavailable; edits are not restored after a failed save.
  }
}

function clearPendingEdits() {
  try {
    window.sessionStorage.removeItem(EDITS_STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}

function storeTab(tab: SystemTab) {
  try {
    window.sessionStorage.setItem(TAB_STORAGE_KEY, tab);
  } catch {
    // Storage unavailable; the tab simply isn't remembered across saves.
  }
}

function Card({
  title,
  note,
  children,
  className,
}: {
  title: ReactNode;
  note?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cls(styles.card, className)}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}>{title}</h2>
        {note ? <span className={styles.cardNote}>{note}</span> : null}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  htmlFor,
  error,
  hint,
  aside,
  className,
  children,
}: {
  label: ReactNode;
  htmlFor: string;
  error?: string;
  hint?: ReactNode;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cls(styles.field, className)}>
      <span className={styles.fieldHead}>
        <label htmlFor={htmlFor}>{label}</label>
        {aside}
      </span>
      {children}
      {error ? (
        <span id={`${htmlFor}-error`} className={styles.fieldError}>
          {error}
        </span>
      ) : null}
      {hint ? <span className={styles.fieldHint}>{hint}</span> : null}
    </div>
  );
}

export type SystemConfigEditorProps = {
  settings: SystemSettings;
  branding: { colors: BrandingThemeColors; status: string };
  assets: SystemAssetView[];
  history: SystemHistoryEntry[];
  currentUserId?: string;
  canManageSettings: boolean;
  canManageBranding: boolean;
  error?: string;
  settingsNote: string | null;
  /** Success message for the last save. */
  saved?: string;
  /** Which form the last successful save came from. */
  savedKey?: 'settings' | 'branding';
};

export function SystemConfigEditor({
  settings,
  branding,
  assets,
  history,
  currentUserId,
  canManageSettings,
  canManageBranding,
  error,
  settingsNote,
  saved,
  savedKey,
}: SystemConfigEditorProps) {
  const savedDraft = useMemo(() => toDraft(settings), [settings]);
  const [draft, setDraft] = useState<SettingsDraft>(savedDraft);
  const [colors, setColors] = useState<BrandingThemeColors>(branding.colors);
  // The tab is remembered per browser tab so a save (which reloads the page) returns to it.
  const storedTab = useSyncExternalStore(noopSubscribe, readStoredTab, () => null);
  const [chosenTab, setTab] = useState<SystemTab | null>(null);
  const tab: SystemTab = chosenTab ?? storedTab ?? 'general';
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [tried, setTried] = useState(false);
  const [triedBranding, setTriedBranding] = useState(false);
  const [submitting, setSubmitting] = useState<'settings' | 'branding' | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [openEntry, setOpenEntry] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // A save redirects and remounts this page, so edits are stashed in sessionStorage
  // right before submitting. On return, restore what was not saved: everything after
  // an error, or the other form's unsaved edits after a successful save.
  const pendingEdits = useSyncExternalStore(noopSubscribe, readPendingEdits, () => null);
  const [appliedEdits, setAppliedEdits] = useState<string | null>(null);
  if (pendingEdits && pendingEdits !== appliedEdits) {
    setAppliedEdits(pendingEdits);
    try {
      const edits = JSON.parse(pendingEdits) as PendingEdits;
      if (error || savedKey === 'branding') setDraft(edits.draft);
      if (error || savedKey === 'settings') setColors(edits.colors);
    } catch {
      // Corrupt stash; keep the saved values.
    }
  }
  useEffect(() => {
    if (pendingEdits) clearPendingEdits();
  }, [pendingEdits]);

  // Fresh props without a remount (e.g. router.refresh): re-sync from the saved values.
  const [syncedFrom, setSyncedFrom] = useState({ settings, branding, error, saved });
  if (
    syncedFrom.settings !== settings ||
    syncedFrom.branding !== branding ||
    syncedFrom.error !== error ||
    syncedFrom.saved !== saved
  ) {
    setSyncedFrom({ settings, branding, error, saved });
    setSubmitting(null);
    setDismissed(false);
    // Only reset the part that was saved, so unsaved edits in the other form survive.
    if (!error && savedKey !== 'branding') {
      setDraft(toDraft(settings));
      setTried(false);
    }
    if (!error && savedKey !== 'settings') {
      setColors(branding.colors);
      setTriedBranding(false);
    }
  }

  useEffect(() => {
    if (!openEntry) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenEntry(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openEntry]);

  const changes = useMemo(() => diffDrafts(savedDraft, draft), [savedDraft, draft]);
  const errors = useMemo(() => validateDraft(draft), [draft]);
  const shownErrors: typeof errors = tried
    ? errors
    : draft.currency.length === 3 && errors.currency
      ? { currency: errors.currency }
      : {};
  const brandingDirty = BRANDING_COLOR_FIELDS.some(
    ({ key }) => colors[key].toUpperCase() !== branding.colors[key].toUpperCase(),
  );
  const invalidColor = BRANDING_COLOR_FIELDS.find(({ key }) => !HEX_COLOR.test(colors[key]));
  const readOnly = !canManageSettings;
  const brandingReadOnly = !canManageBranding;

  const tabDots = useMemo(() => {
    const dots = new Set<SystemTab>(changes.map((change) => FIELD_TAB[change.key]));
    if (brandingDirty) dots.add('branding');
    return dots;
  }, [changes, brandingDirty]);

  function selectTab(next: SystemTab) {
    setTab(next);
    setOpenEntry(null);
    storeTab(next);
  }

  function setText(key: DraftTextField, value: string) {
    setDraft((current) => ({ ...current, [key]: key === 'currency' ? value.toUpperCase() : value }));
  }

  function onSettingsSubmit(event: FormEvent<HTMLFormElement>) {
    if (readOnly || !changes.length) {
      event.preventDefault();
      return;
    }
    if (hasDraftErrors(errors)) {
      event.preventDefault();
      setTried(true);
      const first = (Object.keys(errors) as Array<keyof typeof errors>).find((key) => key !== 'footerRows');
      if (first && first in FIELD_TAB) selectTab(FIELD_TAB[first as keyof SettingsDraft]);
      return;
    }
    storeTab(tab);
    storePendingEdits({ draft, colors });
    setSubmitting('settings');
  }

  function onBrandingSubmit(event: FormEvent<HTMLFormElement>) {
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const action = submitter?.value ?? 'save';
    if (brandingReadOnly) {
      event.preventDefault();
      return;
    }
    if (action === 'reset') {
      if (!window.confirm('Reset brand colors to the AFFLUXA defaults?')) {
        event.preventDefault();
        return;
      }
    } else if (invalidColor) {
      event.preventDefault();
      setTriedBranding(true);
      return;
    }
    storeTab(tab);
    storePendingEdits({ draft, colors });
    setSubmitting('branding');
  }

  function discard() {
    setDraft(savedDraft);
    setTried(false);
  }

  const banner = dismissed
    ? null
    : error
      ? { tone: 'bad' as const, title: 'Could not save', text: error, role: 'alert' as const }
      : saved
        ? { tone: 'ok' as const, title: saved, text: 'Previous version kept in history.', role: 'status' as const }
        : null;

  const today = mounted ? new Date() : null;
  const stamp = (iso: string, zone: string) => (mounted ? formatTimestamp(iso, zone) : '…');
  const money = mounted ? formatMoneyExample(draft.number_format, draft.currency) : '—';
  const dateExample = today ? formatDateExample(draft.date_format, today) : '—';
  const previewColor = (key: keyof BrandingThemeColors) =>
    HEX_COLOR.test(colors[key]) ? colors[key] : DEFAULT_BRANDING_THEME[key];
  const buttonContrast = contrastRatio(colors.button_color, '#FFFFFF');
  const textContrast = contrastRatio(colors.text_color, colors.background_color);
  const buttonCheck = contrastLabel(buttonContrast);
  const textCheck = contrastLabel(textContrast);
  const selectedEntry = history.find((entry) => entry.id === openEntry) ?? null;
  const assetByKey = new Map(assets.map((asset) => [asset.asset_key, asset]));
  const brandingStatus = brandingDirty ? 'Unsaved color changes' : branding.status === 'published' ? 'Published' : 'Draft';
  const brandingTone = brandingDirty || branding.status !== 'published' ? 'warn' : 'ok';

  const textInput = (key: DraftTextField, extra?: { type?: string; placeholder?: string; mono?: boolean; maxLength?: number }) => (
    <input
      id={`sys-${key}`}
      form={SETTINGS_FORM_ID}
      name={key}
      type={extra?.type ?? 'text'}
      className={cls(styles.input, extra?.mono && styles.mono)}
      value={draft[key]}
      onChange={(event) => setText(key, event.target.value)}
      placeholder={extra?.placeholder}
      maxLength={extra?.maxLength}
      disabled={readOnly}
      aria-invalid={shownErrors[key] ? true : undefined}
      aria-describedby={shownErrors[key] ? `sys-${key}-error` : undefined}
    />
  );

  // Free text (any value the server accepts) with common choices suggested.
  const suggestInput = (key: DraftTextField, options: Array<{ value: string; label: string }>) => (
    <>
      <input
        id={`sys-${key}`}
        form={SETTINGS_FORM_ID}
        name={key}
        type="text"
        list={`sys-${key}-options`}
        autoComplete="off"
        className={styles.input}
        value={draft[key]}
        onChange={(event) => setText(key, event.target.value)}
        disabled={readOnly}
      />
      <datalist id={`sys-${key}-options`}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </datalist>
    </>
  );

  return (
    <>
      <form id={SETTINGS_FORM_ID} action={saveSystemSettingsAction} onSubmit={onSettingsSubmit} onReset={keepControlledValues} noValidate>
        <input type="hidden" name="footer_links" value={serializeFooterRows(draft.footer_links)} />
      </form>

      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1 className={styles.title}>System Configuration</h1>
          <p className={styles.lede}>
            Platform identity, regional formats, branding and maintenance. Every change is versioned and audited.
          </p>
        </div>
        <div className={styles.headerChips}>
          <span className={styles.chip}>
            <span className={styles.chipLabel}>Settings</span>
            <span className={cls(styles.chipValue, changes.length ? styles.toneWarn : styles.toneOk)}>
              <span className={styles.dot} aria-hidden="true" />
              {changes.length ? `${changes.length} unsaved` : 'All saved'}
            </span>
          </span>
          <span className={styles.chip}>
            <span className={styles.chipLabel}>Branding</span>
            <span className={cls(styles.chipValue, brandingTone === 'ok' ? styles.toneOk : styles.toneWarn)}>
              <span className={styles.dot} aria-hidden="true" />
              {brandingStatus}
            </span>
          </span>
        </div>
      </header>

      {readOnly || brandingReadOnly ? (
        <div className={cls(styles.banner, styles.bannerInfo)} role="status">
          <b>View only</b>
          <span>
            {readOnly ? (
              <>
                Changing settings needs <code className={styles.code}>system.settings.manage</code>
                {brandingReadOnly ? '; ' : '. '}
              </>
            ) : null}
            {brandingReadOnly ? (
              <>
                Branding needs <code className={styles.code}>branding.manage</code>.
              </>
            ) : null}
          </span>
        </div>
      ) : null}

      {settingsNote ? (
        <div className={cls(styles.banner, styles.bannerWarn)} role="alert">
          <b>Using default settings</b>
          <span>{settingsNote}</span>
        </div>
      ) : null}

      {banner ? (
        <div className={cls(styles.banner, banner.tone === 'ok' ? styles.bannerOk : styles.bannerBad)} role={banner.role}>
          <b>{banner.title}</b>
          <span>{banner.text}</span>
          <button type="button" className={styles.bannerDismiss} onClick={() => setDismissed(true)}>
            Dismiss
          </button>
        </div>
      ) : null}

      <div className={styles.tabs} role="tablist" aria-label="Configuration sections">
        {SYSTEM_TABS.map((item) => {
          const active = item.key === tab;
          const dot = tabDots.has(item.key) || (item.key === 'maintenance' && draft.maintenance_mode);
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              id={`sys-tab-${item.key}`}
              aria-selected={active}
              aria-controls={`sys-panel-${item.key}`}
              tabIndex={active ? 0 : -1}
              className={cls(styles.tab, active && styles.tabActive)}
              onClick={() => selectTab(item.key)}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
                event.preventDefault();
                const index = SYSTEM_TABS.findIndex((entry) => entry.key === tab);
                const step = event.key === 'ArrowRight' ? 1 : -1;
                const next = SYSTEM_TABS[(index + step + SYSTEM_TABS.length) % SYSTEM_TABS.length].key;
                selectTab(next);
                document.getElementById(`sys-tab-${next}`)?.focus();
              }}
            >
              {item.label}
              {dot ? (
                <span className={styles.tabDot} aria-label={item.key === 'maintenance' ? 'maintenance on' : 'unsaved changes'} />
              ) : null}
            </button>
          );
        })}
      </div>

      <div className={styles.layout}>
        <div className={styles.mainCol}>
          {/* General */}
          <div role="tabpanel" id="sys-panel-general" aria-labelledby="sys-tab-general" hidden={tab !== 'general'} className={styles.panel}>
            <Card title="Identity" note="Shown in navigation, login, emails and the affiliate app">
              <Field label="System name *" htmlFor="sys-system_name" error={shownErrors.system_name}>
                {textInput('system_name')}
              </Field>
              <Field label="Tagline" htmlFor="sys-tagline">
                {textInput('tagline')}
              </Field>
              <Field
                label="Description"
                htmlFor="sys-description"
                aside={<span className={styles.counter}>{draft.description.length} characters</span>}
              >
                <textarea
                  id="sys-description"
                  form={SETTINGS_FORM_ID}
                  name="description"
                  rows={3}
                  className={cls(styles.input, styles.textarea)}
                  value={draft.description}
                  onChange={(event) => setText('description', event.target.value)}
                  disabled={readOnly}
                />
              </Field>
            </Card>
          </div>

          {/* Contact & footer */}
          <div role="tabpanel" id="sys-panel-contact" aria-labelledby="sys-tab-contact" hidden={tab !== 'contact'} className={styles.panel}>
            <Card title="Support contacts">
              <div className={styles.grid2}>
                <Field label="Support email" htmlFor="sys-support_email" error={shownErrors.support_email}>
                  {textInput('support_email', { type: 'email', placeholder: 'Not set' })}
                </Field>
                <Field label="Support phone" htmlFor="sys-support_phone">
                  {textInput('support_phone', { placeholder: 'Not set' })}
                </Field>
                <Field label="Website URL" htmlFor="sys-website_url" className={styles.span2}>
                  {textInput('website_url', { placeholder: 'https://', mono: true })}
                </Field>
              </div>
            </Card>
            <Card title="Footer" note="Links must use https://">
              <Field label="Copyright text" htmlFor="sys-copyright_text">
                {textInput('copyright_text')}
              </Field>
              <fieldset className={styles.linkSet} disabled={readOnly}>
                <legend className={styles.linkLegend}>Footer links</legend>
                {draft.footer_links.length ? (
                  <div className={styles.linkHead} aria-hidden="true">
                    <span>Label</span>
                    <span>URL</span>
                    <span />
                  </div>
                ) : (
                  <p className={styles.muted}>No footer links yet.</p>
                )}
                {draft.footer_links.map((row, index) => {
                  const rowError = shownErrors.footerRows?.[row.id] ??
                    (row.href.trim() && !row.href.trim().startsWith('https://') ? 'Use an https:// URL.' : undefined);
                  return (
                    <div key={row.id} className={styles.linkRowWrap}>
                      <div className={styles.linkRow}>
                        <input
                          className={styles.input}
                          aria-label={`Footer link ${index + 1} label`}
                          value={row.label}
                          onChange={(event) =>
                            setDraft((current) => ({
                              ...current,
                              footer_links: current.footer_links.map((item) =>
                                item.id === row.id ? { ...item, label: event.target.value } : item,
                              ),
                            }))
                          }
                        />
                        <input
                          className={cls(styles.input, styles.mono)}
                          aria-label={`Footer link ${index + 1} URL`}
                          placeholder="https://"
                          value={row.href}
                          aria-invalid={rowError ? true : undefined}
                          aria-describedby={rowError ? `${row.id}-error` : undefined}
                          onChange={(event) =>
                            setDraft((current) => ({
                              ...current,
                              footer_links: current.footer_links.map((item) =>
                                item.id === row.id ? { ...item, href: event.target.value } : item,
                              ),
                            }))
                          }
                        />
                        <button
                          type="button"
                          className={styles.btnOutline}
                          aria-label={`Remove footer link ${index + 1}`}
                          onClick={() =>
                            setDraft((current) => ({
                              ...current,
                              footer_links: current.footer_links.filter((item) => item.id !== row.id),
                            }))
                          }
                        >
                          Remove
                        </button>
                      </div>
                      {rowError ? (
                        <span id={`${row.id}-error`} className={styles.fieldError}>
                          {rowError}
                        </span>
                      ) : null}
                    </div>
                  );
                })}
                <button
                  type="button"
                  className={styles.btnDashed}
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      footer_links: [...current.footer_links, newFooterRow()],
                    }))
                  }
                >
                  + Add footer link
                </button>
              </fieldset>
            </Card>
          </div>

          {/* Regional */}
          <div role="tabpanel" id="sys-panel-regional" aria-labelledby="sys-tab-regional" hidden={tab !== 'regional'} className={styles.panel}>
            <Card title="Regional formats" note="Drives reporting periods, exports and all displayed figures">
              <div className={styles.grid2}>
                <Field label="Timezone" htmlFor="sys-timezone" hint="Calendar-day boundaries for reporting">
                  {suggestInput('timezone', TIMEZONES)}
                </Field>
                <Field label="Currency" htmlFor="sys-currency" error={shownErrors.currency} hint="ISO 4217 code, e.g. EUR">
                  {textInput('currency', { mono: true, maxLength: 3 })}
                </Field>
                <Field label="Date format" htmlFor="sys-date_format">
                  {suggestInput('date_format', DATE_FORMATS)}
                </Field>
                <Field label="Number format" htmlFor="sys-number_format">
                  {suggestInput('number_format', NUMBER_FORMATS)}
                </Field>
                <Field label="Language" htmlFor="sys-language">
                  {suggestInput('language', LANGUAGES)}
                </Field>
              </div>
              <div className={styles.examples}>
                <div className={styles.example}>
                  <span>Date</span>
                  <b>{dateExample}</b>
                </div>
                <div className={styles.example}>
                  <span>Amount</span>
                  <b>{money}</b>
                </div>
                <div className={styles.example}>
                  <span>Timezone</span>
                  <b>{draft.timezone || 'UTC'}</b>
                </div>
              </div>
            </Card>
          </div>

          {/* Branding */}
          <div role="tabpanel" id="sys-panel-branding" aria-labelledby="sys-tab-branding" hidden={tab !== 'branding'} className={styles.panel}>
            <form id={BRANDING_FORM_ID} action={saveBrandingThemeAction} onSubmit={onBrandingSubmit} onReset={keepControlledValues} noValidate>
              <Card
                title="Brand colors"
                note={`Current status: ${branding.status}. Publish makes these colors the live theme. Enter #RRGGBB values.`}
              >
                <div className={styles.grid2}>
                  {BRANDING_COLOR_FIELDS.map((field) => {
                    const value = colors[field.key];
                    const valid = HEX_COLOR.test(value);
                    const changed = value.toUpperCase() !== branding.colors[field.key].toUpperCase();
                    const showError = !valid && (triedBranding || value.length >= 7);
                    return (
                      <Field
                        key={field.key}
                        label={field.label}
                        htmlFor={`brand-${field.key}`}
                        aside={changed ? <span className={styles.changed}>changed</span> : null}
                        error={showError ? 'Must be a #RRGGBB hex color.' : undefined}
                        hint={<>Default {DEFAULT_BRANDING_THEME[field.key]}</>}
                      >
                        <span className={cls(styles.colorWrap, showError && styles.isInvalid)}>
                          <input
                            type="color"
                            className={styles.colorSwatch}
                            aria-label={`${field.label} color picker`}
                            value={valid ? value.toLowerCase() : '#000000'}
                            onChange={(event) => setColors((current) => ({ ...current, [field.key]: event.target.value.toUpperCase() }))}
                            disabled={brandingReadOnly}
                          />
                          <input
                            id={`brand-${field.key}`}
                            name={field.key}
                            className={cls(styles.colorText, styles.mono)}
                            value={value}
                            onChange={(event) => setColors((current) => ({ ...current, [field.key]: event.target.value }))}
                            maxLength={7}
                            spellCheck={false}
                            disabled={brandingReadOnly}
                            aria-invalid={showError || undefined}
                          />
                          <span className={styles.colorKey}>{field.key}</span>
                        </span>
                      </Field>
                    );
                  })}
                </div>
                <div className={styles.contrast}>
                  <span className={styles.contrastItem}>
                    <span className={cls(styles.dot, styles[`tone${buttonCheck.tone === 'ok' ? 'Ok' : buttonCheck.tone === 'warn' ? 'Warn' : 'Bad'}`])} aria-hidden="true" />
                    <b>{buttonContrast ? `${buttonContrast.toFixed(1)}:1` : '—'}</b> white text on button · {buttonCheck.label}
                  </span>
                  <span className={styles.contrastItem}>
                    <span className={cls(styles.dot, styles[`tone${textCheck.tone === 'ok' ? 'Ok' : textCheck.tone === 'warn' ? 'Warn' : 'Bad'}`])} aria-hidden="true" />
                    <b>{textContrast ? `${textContrast.toFixed(1)}:1` : '—'}</b> text on background · {textCheck.label}
                  </span>
                </div>
                <div className={styles.actions}>
                  <button type="submit" name="action" value="save" className={styles.btnOutline} disabled={brandingReadOnly || submitting !== null}>
                    Save draft
                  </button>
                  <button type="submit" name="action" value="publish" className={styles.btnPrimary} disabled={brandingReadOnly || submitting !== null}>
                    {submitting === 'branding' ? 'Working…' : 'Publish'}
                  </button>
                  <button type="submit" name="action" value="reset" className={cls(styles.btnText, styles.btnDanger, styles.pushRight)} disabled={brandingReadOnly || submitting !== null}>
                    Reset to default
                  </button>
                </div>
              </Card>
            </form>
            <Card title="Theme mode" note="Default for users who haven't chosen">
              <fieldset className={styles.modes} disabled={readOnly}>
                <legend className="afx-visually-hidden">Theme mode</legend>
                {SYSTEM_THEME_MODES.map((mode) => (
                  <label key={mode} className={cls(styles.mode, draft.theme_mode === mode && styles.modeActive)}>
                    <input
                      type="radio"
                      form={SETTINGS_FORM_ID}
                      name="theme_mode"
                      value={mode}
                      checked={draft.theme_mode === mode}
                      onChange={() => setDraft((current) => ({ ...current, theme_mode: mode }))}
                      className="afx-visually-hidden"
                    />
                    <span className={cls(styles.modeSwatch, styles[`mode-${mode}`])} aria-hidden="true" />
                    <b>{THEME_MODE_LABEL[mode]}</b>
                  </label>
                ))}
              </fieldset>
              <span className={styles.muted}>Saved with settings, not with the branding draft.</span>
            </Card>
          </div>

          {/* Assets */}
          <div role="tabpanel" id="sys-panel-assets" aria-labelledby="sys-tab-assets" hidden={tab !== 'assets'} className={styles.panel}>
            <Card title="Brand assets" note="PNG, JPEG, WebP, SVG or ICO · max 5 MB · stored privately">
              <ul className={styles.assetList}>
                {Object.entries(ASSET_LABELS).map(([key, meta]) => {
                  const asset = assetByKey.get(key);
                  return (
                    <li key={key} className={styles.assetRow}>
                      <span className={cls(styles.assetThumb, asset ? styles.assetStored : styles.assetEmpty)} aria-hidden="true">
                        {asset ? 'stored' : 'empty'}
                      </span>
                      <span className={styles.assetText}>
                        <span className={styles.assetName}>
                          <b>{meta.label}</b>
                          <code className={styles.code}>{key}</code>
                        </span>
                        <span className={asset ? styles.muted : styles.toneWarn}>
                          {asset
                            ? `${asset.content_type} · ${formatBytes(asset.byte_size)}${asset.updated_at ? ` · updated ${stamp(asset.updated_at, draft.timezone)}` : ''}`
                            : `Not uploaded · ${meta.hint}`}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
              <span className={styles.muted}>
                Files live in the private <code className={styles.code}>branding-private</code> bucket and are served via signed URLs —
                never public by default.
              </span>
            </Card>
          </div>

          {/* Maintenance */}
          <div role="tabpanel" id="sys-panel-maintenance" aria-labelledby="sys-tab-maintenance" hidden={tab !== 'maintenance'} className={styles.panel}>
            <section className={cls(styles.card, draft.maintenance_mode && styles.cardWarn)}>
              <div className={styles.maintRow}>
                <div className={styles.maintText}>
                  <h2 className={styles.cardTitle} id="sys-maint-title">
                    Maintenance mode
                  </h2>
                  <span className={styles.muted} id="sys-maint-desc">
                    Operators can still sign in. Use this when the platform should show as under maintenance. CI4 lead processing is not
                    affected.
                  </span>
                </div>
                <input
                  type="checkbox"
                  role="switch"
                  form={SETTINGS_FORM_ID}
                  name="maintenance_mode"
                  className={styles.switch}
                  checked={draft.maintenance_mode}
                  onChange={(event) => setDraft((current) => ({ ...current, maintenance_mode: event.target.checked }))}
                  disabled={readOnly}
                  aria-labelledby="sys-maint-title"
                  aria-describedby="sys-maint-desc"
                />
              </div>
              <div className={cls(styles.maintState, draft.maintenance_mode ? styles.maintOn : styles.maintOff)}>
                <span className={styles.dot} aria-hidden="true" />
                <b>{draft.maintenance_mode ? 'Maintenance mode is ON' : 'Platform is live'}</b>
                <span className={styles.muted}>
                  {draft.maintenance_mode !== settings.maintenance_mode ? 'Takes effect when you save settings' : 'Saved'}
                </span>
              </div>
            </section>
          </div>

          {/* History */}
          <div role="tabpanel" id="sys-panel-history" aria-labelledby="sys-tab-history" hidden={tab !== 'history'} className={styles.panel}>
            <Card title="Change history" note={`Audit log · ${draft.timezone || 'UTC'} · select a row for details`}>
              {history.length ? (
                <div className={styles.historyTable}>
                  <div className={styles.historyHead} aria-hidden="true">
                    <span>When</span>
                    <span>Action</span>
                    <span>Changed</span>
                    <span>By</span>
                  </div>
                  <ul className={styles.historyList}>
                    {history.map((entry) => (
                      <li key={entry.id}>
                        <button
                          type="button"
                          className={cls(styles.historyRow, openEntry === entry.id && styles.historyRowActive)}
                          onClick={() => setOpenEntry(entry.id)}
                          aria-haspopup="dialog"
                        >
                          <span className={styles.muted}>{stamp(entry.created_at, settings.timezone)}</span>
                          <span className={styles.historyAction}>{entry.action}</span>
                          <span className={styles.ellipsis}>{summarizeHistory(entry)}</span>
                          <span className={styles.muted}>
                            {entry.actor_id ? (entry.actor_id === currentUserId ? 'You' : entry.actor_id.slice(0, 8)) : 'System'}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className={styles.muted}>No recorded changes yet. Saves to settings and branding appear here.</p>
              )}
            </Card>
          </div>
        </div>

        <div className={styles.sideCol}>
          <section className={styles.card} aria-labelledby="sys-preview-title">
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle} id="sys-preview-title">
                Live preview
              </h2>
              <span className={styles.cardNote}>{brandingDirty ? 'showing unsaved colors' : `${branding.status} colors`}</span>
            </div>
            <div
              className={styles.preview}
              style={{ background: previewColor('background_color'), color: previewColor('text_color') }}
              aria-hidden="true"
            >
              <div className={styles.previewSide} style={{ background: previewColor('sidebar_color'), color: textOn(previewColor('sidebar_color')) }}>
                <span className={styles.previewBrand}>
                  <span style={{ background: previewColor('primary_color') }} />
                  {draft.system_name || '—'}
                </span>
                <span className={styles.previewNavActive} style={{ background: previewColor('primary_color'), color: textOn(previewColor('primary_color')) }}>
                  Dashboard
                </span>
                <span className={styles.previewNav}>Affiliates</span>
                <span className={styles.previewNav}>Leads</span>
                <span className={styles.previewNav}>Invoices</span>
              </div>
              <div className={styles.previewBody}>
                {draft.maintenance_mode ? (
                  <span className={styles.previewMaint} style={{ background: previewColor('accent_color'), color: textOn(previewColor('accent_color')) }}>
                    Scheduled maintenance in progress
                  </span>
                ) : null}
                <b className={styles.previewTitle}>{draft.system_name || '—'}</b>
                <span className={styles.previewTagline}>{draft.tagline || 'No tagline'}</span>
                <span className={styles.previewButtons}>
                  <span style={{ background: previewColor('button_color'), color: '#FFFFFF' }}>Primary action</span>
                  <span style={{ border: `1px solid ${previewColor('secondary_color')}`, color: previewColor('secondary_color') }}>Secondary</span>
                  <span className={styles.previewPill} style={{ background: previewColor('accent_color'), color: textOn(previewColor('accent_color')) }}>
                    Accent
                  </span>
                </span>
                <span>
                  Read the <span style={{ color: previewColor('link_color'), textDecoration: 'underline' }}>payout policy</span> · {money} ·{' '}
                  {dateExample}
                </span>
                <span className={styles.previewFooter}>
                  {draft.copyright_text ? <span>{draft.copyright_text}</span> : null}
                  {draft.footer_links
                    .filter((row) => row.label.trim())
                    .map((row) => (
                      <span key={row.id} style={{ color: previewColor('link_color') }}>
                        {row.label}
                      </span>
                    ))}
                  {draft.support_email ? <span>{draft.support_email}</span> : null}
                </span>
              </div>
            </div>
            <div className={styles.swatches}>
              {BRANDING_COLOR_FIELDS.map((field) => (
                <span key={field.key} title={field.label} style={{ background: previewColor(field.key) }} />
              ))}
            </div>
          </section>

          <section className={styles.card} aria-labelledby="sys-changes-title">
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle} id="sys-changes-title">
                Settings changes
              </h2>
              {changes.length ? (
                <span className={cls(styles.cardNote, styles.toneWarn, styles.strong)}>
                  <span className={styles.dot} aria-hidden="true" /> {changes.length} unsaved
                </span>
              ) : (
                <span className={styles.cardNote}>All saved</span>
              )}
            </div>
            {changes.length ? (
              <ul className={styles.diffList}>
                {changes.slice(0, 6).map((change) => (
                  <li key={change.key} className={styles.diffRow}>
                    <code className={styles.code}>{change.key}</code>
                    <span className={styles.ellipsis}>
                      <s className={styles.muted}>{change.before}</s> → <b>{change.after}</b>
                    </span>
                  </li>
                ))}
                {changes.length > 6 ? <li className={styles.muted}>and {changes.length - 6} more</li> : null}
              </ul>
            ) : null}
            {tried && hasDraftErrors(errors) ? (
              <p className={styles.fieldError} role="alert">
                Fix the highlighted fields before saving.
              </p>
            ) : null}
            <div className={styles.actions}>
              <button
                type="submit"
                form={SETTINGS_FORM_ID}
                className={cls(styles.btnPrimary, styles.grow)}
                disabled={readOnly || !changes.length || submitting !== null}
              >
                {submitting === 'settings' ? 'Working…' : 'Save settings'}
              </button>
              <button type="button" className={styles.btnOutline} onClick={discard} disabled={readOnly || !changes.length || submitting !== null}>
                Discard
              </button>
            </div>
            <span className={styles.muted}>
              Saving snapshots the current version to history and writes <code className={styles.code}>system_settings.update</code>.
            </span>
          </section>
        </div>
      </div>

      {selectedEntry ? (
        <>
          <div className={styles.scrim} onClick={() => setOpenEntry(null)} aria-hidden="true" />
          <aside className={styles.drawer} role="dialog" aria-modal="true" aria-labelledby="sys-drawer-title">
            <div className={styles.drawerHead}>
              <div className={styles.drawerTitleWrap}>
                <span className={styles.chipLabel}>Change · {stamp(selectedEntry.created_at, settings.timezone)}</span>
                <h2 className={styles.drawerTitle} id="sys-drawer-title">
                  {selectedEntry.action}
                </h2>
                <span className={styles.muted}>
                  by{' '}
                  {selectedEntry.actor_id
                    ? selectedEntry.actor_id === currentUserId
                      ? 'you'
                      : selectedEntry.actor_id
                    : 'system'}{' '}
                  · resource {selectedEntry.resource_type}/{selectedEntry.resource_id ?? '—'}
                </span>
              </div>
              <button ref={closeRef} type="button" className={styles.btnOutline} onClick={() => setOpenEntry(null)}>
                Close
              </button>
            </div>
            {Object.keys(selectedEntry.metadata).length ? (
              <dl className={styles.metaList}>
                {Object.entries(selectedEntry.metadata).map(([key, value]) => (
                  <div key={key} className={styles.metaRow}>
                    <dt className={styles.code}>{key}</dt>
                    <dd>{Array.isArray(value) ? value.map(String).join(', ') : typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className={styles.muted}>No field details recorded.</p>
            )}
            <span className={styles.muted}>
              Entries are read-only. To roll back, copy values into the form and save — that creates a new version.
            </span>
          </aside>
        </>
      ) : null}
    </>
  );
}
