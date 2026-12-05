import type { ReactNode } from 'react';
import { DEFAULT_SYSTEM_SETTINGS, presentSettingsForHost, type HostBrand, type SystemSettings } from '@affluxa/shared';
import styles from '@/app/auth.module.css';
import { requestHostAssetUrl } from '@/lib/system/host-assets';
import { resolveRequestHostBrand } from '@/lib/system/host-brands';
import { getSystemSettings } from '@/lib/system/settings-service';
import { ClearTheme, ClearThemeToggle } from './clear-theme';

/**
 * Settings shown on the signed-out pages (brand name, tagline, support contact,
 * footer links, maintenance notice). Falls back to defaults when they can't be
 * read — e.g. Supabase is not configured or RLS hides them from anonymous users.
 */
export async function getAuthPageSettings(): Promise<SystemSettings> {
  let settings = DEFAULT_SYSTEM_SETTINGS;
  try {
    settings = await getSystemSettings();
  } catch {
    settings = DEFAULT_SYSTEM_SETTINGS;
  }
  let brand: HostBrand | null = null;
  try {
    brand = await resolveRequestHostBrand();
  } catch {
    brand = null;
  }
  return presentSettingsForHost(settings, brand);
}

export async function getAuthPageLogo(): Promise<string | null> {
  try {
    const uploaded = await requestHostAssetUrl('logo_login');
    if (uploaded) return uploaded;
    const brand = await resolveRequestHostBrand();
    return brand?.logo_url ?? null;
  } catch {
    return null;
  }
}

export function AuthLayout({
  settings,
  logoUrl,
  labelledBy,
  narrow,
  heroNote,
  aside,
  footerNote,
  children,
}: {
  settings: SystemSettings;
  logoUrl?: string | null;
  labelledBy: string;
  narrow?: boolean;
  /** Second line of the compact hero shown on small screens; omit to hide the hero. */
  heroNote?: string;
  aside: ReactNode;
  /** Optional prefix for the support contact in the footer, e.g. "Need help?". */
  footerNote?: string;
  children: ReactNode;
}) {
  const name = settings.system_name || DEFAULT_SYSTEM_SETTINGS.system_name;
  const tagline = settings.tagline;
  const copyright = settings.copyright_text || `© ${new Date().getFullYear()} ${name}`;

  return (
    <ClearTheme>
      <div className={styles.layout}>
        <main className={styles.main}>
          <div className={styles.brandRow}>
            {logoUrl ? <img className={styles.logo} src={logoUrl} alt="" /> : <span className={styles.mark} aria-hidden="true" />}
            {name}
            <span className={styles.brandPill}>ADMIN · PARTNER</span>
            <ClearThemeToggle />
          </div>
          {heroNote ? (
            <div className={styles.mobileHero}>
              <b>{tagline || name}</b>
              <span>{heroNote}</span>
            </div>
          ) : null}
          <section
            className={narrow ? `${styles.content} ${styles['content--narrow']}` : styles.content}
            aria-labelledby={labelledBy}
          >
            {children}
          </section>
          <footer className={styles.footer}>
            <span>
              {copyright}
              {tagline ? ` · ${tagline}` : null}
            </span>
            <span className={styles.footerLinks}>
              {settings.footer_links.map((link) => (
                <a key={`${link.label}-${link.href}`} href={link.href} rel="noreferrer">
                  {link.label}
                </a>
              ))}
              {settings.support_email ? (
                <span>
                  {footerNote ? `${footerNote} ` : null}
                  <a href={`mailto:${settings.support_email}`}>{settings.support_email}</a>
                </span>
              ) : null}
            </span>
          </footer>
        </main>
        <aside className={styles.aside}>{aside}</aside>
      </div>
    </ClearTheme>
  );
}
