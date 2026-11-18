import type { ReactNode } from 'react';
import { ADMIN_NAV, AFFILIATE_NAV } from './nav';

export function AdminShell({
  brand = 'AFFLUXA',
  children,
}: {
  brand?: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(14rem, 18rem) 1fr',
        minHeight: '100vh',
        background: 'var(--affluxa-color-bg)',
        color: 'var(--affluxa-color-ink)',
      }}
    >
      <aside
        aria-label="Admin navigation"
        style={{
          background: 'var(--brand-sidebar, #0f1c17)',
          color: '#f4efe6',
          padding: '1.25rem',
        }}
      >
        <div style={{ fontFamily: 'var(--affluxa-font-display)', fontSize: '1.5rem', marginBottom: '1.5rem' }}>
          {brand}
        </div>
        <nav>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.35rem' }}>
            {ADMIN_NAV.map((item) => (
              <li key={item.href}>
                <a href={item.href} style={{ color: 'inherit', textDecoration: 'none' }}>
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <main style={{ padding: '1.5rem' }}>{children}</main>
    </div>
  );
}

/** Web/reference shell mirroring the Expo affiliate navigation contract. */
export function AffiliateShell({
  brand = 'AFFLUXA',
  children,
}: {
  brand?: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(12rem, 16rem) 1fr',
        minHeight: '100vh',
        background: 'var(--affluxa-color-bg)',
        color: 'var(--affluxa-color-ink)',
      }}
    >
      <aside
        aria-label="Affiliate navigation"
        style={{
          background: 'var(--brand-sidebar, #0f1c17)',
          color: '#f4efe6',
          padding: '1.25rem',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--affluxa-font-display)',
            fontSize: '1.5rem',
            marginBottom: '0.35rem',
          }}
        >
          {brand}
        </div>
        <p style={{ margin: '0 0 1.25rem', opacity: 0.8, fontSize: '0.9rem' }}>
          Affiliate portal
        </p>
        <nav>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.35rem' }}>
            {AFFILIATE_NAV.map((item) => (
              <li key={item.href}>
                <a href={item.href} style={{ color: 'inherit', textDecoration: 'none' }}>
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <main style={{ padding: '1.5rem' }}>{children}</main>
    </div>
  );
}
