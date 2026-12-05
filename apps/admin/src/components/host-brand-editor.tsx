'use client';

import { useState } from 'react';
import { type BrandingThemeColors, type HostBrandDraft } from '@affluxa/shared';
import { BRANDING_COLOR_FIELDS } from '@/lib/system/system-config-view';
import { saveHostBrandAction } from '@/app/system/host-brand-actions';
import styles from '@/app/system/system.module.css';

function cls(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

function statusCopy(brand: HostBrandDraft): string {
  if (brand.status === 'published') return 'Live on this hostname.';
  if (brand.live) return 'Unpublished edits. The live site still uses the last publish.';
  return 'Built-in skin. Publish stores it for this hostname.';
}

function HostBrandCard({
  brand,
  canManageSettings,
  canManageBranding,
}: {
  brand: HostBrandDraft;
  canManageSettings: boolean;
  canManageBranding: boolean;
}) {
  const [name, setName] = useState(brand.system_name);
  const [tagline, setTagline] = useState(brand.tagline);
  const [description, setDescription] = useState(brand.description);
  const [supportEmail, setSupportEmail] = useState(brand.support_email ?? '');
  const [supportPhone, setSupportPhone] = useState(brand.support_phone ?? '');
  const [copyright, setCopyright] = useState(brand.copyright_text);
  const [logoUrl, setLogoUrl] = useState(brand.logo_url ?? '');
  const [faviconUrl, setFaviconUrl] = useState(brand.favicon_url ?? '');
  const [colors, setColors] = useState<BrandingThemeColors>(brand.colors);
  const locked = !canManageSettings && !canManageBranding;

  return (
    <section className={styles.card} aria-labelledby={`host-${brand.hostname}-title`}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle} id={`host-${brand.hostname}-title`}>
          {brand.label}
        </h2>
        <span className={styles.cardNote}>{brand.hostname}</span>
      </div>
      <p className={styles.muted}>{statusCopy(brand)}</p>
      <form action={saveHostBrandAction} className={styles.hostForm}>
        <input type="hidden" name="hostname" value={brand.hostname} />
        <div className={styles.grid2}>
          <label className={styles.field}>
            <span className={styles.fieldHead}>System name</span>
            <input className={styles.input} name="system_name" value={name} onChange={(event) => setName(event.target.value)} disabled={!canManageSettings} maxLength={80} />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldHead}>Tagline</span>
            <input className={styles.input} name="tagline" value={tagline} onChange={(event) => setTagline(event.target.value)} disabled={!canManageSettings} maxLength={160} />
          </label>
          <label className={cls(styles.field, styles.span2)}>
            <span className={styles.fieldHead}>Description</span>
            <input className={styles.input} name="description" value={description} onChange={(event) => setDescription(event.target.value)} disabled={!canManageSettings} maxLength={400} />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldHead}>Support email</span>
            <input className={styles.input} name="support_email" value={supportEmail} onChange={(event) => setSupportEmail(event.target.value)} disabled={!canManageSettings} />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldHead}>Support phone</span>
            <input className={styles.input} name="support_phone" value={supportPhone} onChange={(event) => setSupportPhone(event.target.value)} disabled={!canManageSettings} maxLength={40} />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldHead}>Copyright</span>
            <input className={styles.input} name="copyright_text" value={copyright} onChange={(event) => setCopyright(event.target.value)} disabled={!canManageSettings} maxLength={160} />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldHead}>Logo URL</span>
            <input className={styles.input} name="logo_url" value={logoUrl} onChange={(event) => setLogoUrl(event.target.value)} disabled={!canManageSettings} placeholder="https://" spellCheck={false} />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldHead}>Favicon URL</span>
            <input className={styles.input} name="favicon_url" value={faviconUrl} onChange={(event) => setFaviconUrl(event.target.value)} disabled={!canManageSettings} placeholder="https://" spellCheck={false} />
          </label>
        </div>
        <div className={styles.grid2}>
          {BRANDING_COLOR_FIELDS.map((field) => {
            const value = colors[field.key];
            const valid = /^#[0-9A-Fa-f]{6}$/.test(value);
            return (
              <label key={field.key} className={styles.field}>
                <span className={styles.fieldHead}>{field.label}</span>
                <span className={styles.colorWrap}>
                  <input
                    type="color"
                    className={styles.colorSwatch}
                    aria-label={`${brand.label} ${field.label}`}
                    value={valid ? value.toLowerCase() : '#000000'}
                    onChange={(event) => setColors((current) => ({ ...current, [field.key]: event.target.value.toUpperCase() }))}
                    disabled={!canManageBranding}
                  />
                  <input
                    name={field.key}
                    className={cls(styles.colorText, styles.mono)}
                    value={value}
                    onChange={(event) => setColors((current) => ({ ...current, [field.key]: event.target.value }))}
                    disabled={!canManageBranding}
                    maxLength={7}
                    spellCheck={false}
                  />
                </span>
              </label>
            );
          })}
        </div>
        <div className={styles.actions}>
          <button type="submit" name="action" value="save" className={styles.btnOutline} disabled={locked}>
            Save draft
          </button>
          <button type="submit" name="action" value="publish" className={styles.btnPrimary} disabled={locked}>
            Publish
          </button>
        </div>
      </form>
      <form action={saveHostBrandAction}>
        <input type="hidden" name="hostname" value={brand.hostname} />
        <button type="submit" name="action" value="reset" className={cls(styles.btnText, styles.btnDanger)} disabled={locked}>
          Reset draft to built-in skin
        </button>
      </form>
    </section>
  );
}

export function HostBrandEditor({
  brands,
  canManageSettings,
  canManageBranding,
}: {
  brands: HostBrandDraft[];
  canManageSettings: boolean;
  canManageBranding: boolean;
}) {
  return (
    <div className={styles.hostGrid}>
      {brands.map((brand) => (
        <HostBrandCard
          key={brand.hostname}
          brand={brand}
          canManageSettings={canManageSettings}
          canManageBranding={canManageBranding}
        />
      ))}
    </div>
  );
}
