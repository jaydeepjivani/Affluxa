import { DataTable, EmptyState } from '@affluxa/ui';
import type { PlatformLink } from '@/lib/platform-links/catalog';

export function PlatformLinksView({
  links,
  flag,
  query,
  uiCount,
  apiCount,
}: {
  links: readonly PlatformLink[];
  flag: '' | 'UI' | 'API';
  query: string;
  uiCount: number;
  apiCount: number;
}) {
  return (
    <>
      <p style={{ marginTop: 0 }}>
        <KindFlag kind="UI" /> {uiCount} screens
        {' · '}
        <KindFlag kind="API" /> {apiCount} route handlers
        {' · '}
        showing {links.length}
      </p>

      <form
        method="get"
        role="search"
        style={{
          display: 'flex',
          gap: '0.75rem',
          flexWrap: 'wrap',
          alignItems: 'end',
          marginBottom: '1rem',
        }}
      >
        <label>
          Flag
          <select
            name="flag"
            defaultValue={flag}
            aria-label="Flag"
            style={{ display: 'block', marginTop: '0.25rem' }}
          >
            <option value="">All</option>
            <option value="UI">UI</option>
            <option value="API">API</option>
          </select>
        </label>
        <label>
          Search
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Path, name, or method"
            aria-label="Search links"
            style={{ display: 'block', marginTop: '0.25rem', minWidth: '16rem' }}
          />
        </label>
        <button type="submit">Apply</button>
      </form>

      {links.length === 0 ? (
        <EmptyState
          title="No links match"
          detail="Clear the flag or search to see every platform URL."
        />
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <DataTable
            caption="Platform URLs"
            headers={['Path', 'Flag', 'Methods', 'Surface', 'Name']}
          >
            {links.map((link) => (
              <tr key={`${link.surface}:${link.kind}:${link.path}`}>
                <td style={{ padding: '0.5rem', fontFamily: 'monospace' }}>
                  {canOpen(link) ? (
                    <a href={link.path}>{link.path}</a>
                  ) : (
                    link.path
                  )}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  <KindFlag kind={link.kind} />
                </td>
                <td style={{ padding: '0.5rem' }}>
                  {link.methods.length > 0 ? link.methods.join(', ') : '—'}
                </td>
                <td style={{ padding: '0.5rem' }}>{link.surface}</td>
                <td style={{ padding: '0.5rem' }}>{link.name}</td>
              </tr>
            ))}
          </DataTable>
        </div>
      )}
    </>
  );
}

function canOpen(link: PlatformLink): boolean {
  return link.navigable;
}

export function KindFlag({ kind }: { kind: 'UI' | 'API' }) {
  const isUi = kind === 'UI';
  return (
    <span
      data-flag={kind}
      style={{
        display: 'inline-block',
        fontSize: '0.75rem',
        fontWeight: 700,
        letterSpacing: '0.04em',
        lineHeight: 1.4,
        padding: '0.1rem 0.45rem',
        borderRadius: '999px',
        background: isUi ? '#2f6b4f' : '#1d3d5c',
        color: '#fff',
      }}
    >
      {kind}
    </span>
  );
}
