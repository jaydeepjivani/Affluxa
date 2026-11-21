import type { ReactNode } from 'react';
import { DEFAULT_SYSTEM_SETTINGS, type SystemSettings } from '@affluxa/shared';
import styles from '@/app/auth.module.css';
import { getSystemSettings } from '@/lib/system/settings-service';
import { ClearTheme, ClearThemeToggle } from './clear-theme';

/**
 * Settings shown on the signed-out pages (brand name, tagline, support contact,
 * footer links, maintenance notice). Falls back to defaults when they can't be
 * read — e.g. Supabase is not configured or RLS hides them from anonymous users.
 */
export async function getAuthPageSettings(): Promise<SystemSettings> {
  try {
    return await getSystemSettings();
  } catch {
    return DEFAULT_SYSTEM_SETTINGS;
  }
}

export function AuthLayout({
  settings,
  labelledBy,
  narrow,
  heroNote,
  aside,
  footerNote,
  children,
}: {
  settings: SystemSettings;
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
            <span className={styles.mark} aria-hidden="true" />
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
