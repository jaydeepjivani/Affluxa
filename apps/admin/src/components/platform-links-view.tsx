import { Badge, DataTable, EmptyState, SearchSelect } from '@affluxa/ui';
import {
  groupPlatformLinks,
  PLATFORM_MODULES,
  type PlatformLink,
  type PlatformModuleId,
} from '@/lib/platform-links/catalog';

export function PlatformLinksView({
  links,
  flag,
  query,
  moduleId,
  uiCount,
  apiCount,
}: {
  links: readonly PlatformLink[];
  flag: '' | 'UI' | 'API';
  query: string;
  moduleId: '' | PlatformModuleId;
  uiCount: number;
  apiCount: number;
}) {
  const sections = groupPlatformLinks(links);

  return (
    <>
      <p style={{ marginTop: 0 }}>
        <KindFlag kind="UI" /> {uiCount} screens
        {' · '}
        <KindFlag kind="API" /> {apiCount} route handlers
        {' · '}
        showing {links.length} across {sections.length}{' '}
        {sections.length === 1 ? 'module' : 'modules'}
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
          Module
          <SearchSelect
            name="module"
            defaultValue={moduleId}
            aria-label="Module"
            style={{ display: 'block', marginTop: '0.25rem' }}
          >
            <option value="">All modules</option>
            {PLATFORM_MODULES.map((module) => (
              <option key={module.id} value={module.id}>
                {module.id} {module.name}
              </option>
            ))}
          </SearchSelect>
        </label>
        <label>
          Flag
          <SearchSelect
            name="flag"
            defaultValue={flag}
            aria-label="Flag"
            style={{ display: 'block', marginTop: '0.25rem' }}
          >
            <option value="">All</option>
            <option value="UI">UI</option>
            <option value="API">API</option>
          </SearchSelect>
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

      {sections.length > 1 ? (
        <nav aria-label="Modules" style={{ marginBottom: '1.5rem' }}>
          <ul
            style={{
              listStyle: 'none',
              padding: 0,
              margin: 0,
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.5rem 0.75rem',
            }}
          >
            {sections.map((section) => (
              <li key={section.id}>
                <a href={`#module-${section.id}`}>
                  {section.id} {section.name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {sections.length === 0 ? (
        <EmptyState
          title="No links match"
          detail="Clear the module, flag, or search to see every platform URL."
        />
      ) : (
        sections.map((section) => {
          const ui = section.links.filter((link) => link.kind === 'UI').length;
          const api = section.links.length - ui;
          return (
            <section
              key={section.id}
              id={`module-${section.id}`}
              aria-labelledby={`module-${section.id}-title`}
              style={{ marginBottom: '2rem' }}
            >
              <h2
                id={`module-${section.id}-title`}
                style={{
                  margin: '0 0 0.25rem',
                  fontFamily: 'var(--affluxa-font-display)',
                }}
              >
                {section.id} · {section.name}
              </h2>
              <p style={{ margin: '0 0 0.75rem', color: 'var(--affluxa-color-muted)' }}>
                {section.summary} {ui} UI · {api} API.
              </p>
              <div style={{ overflowX: 'auto' }}>
                <DataTable
                  caption={`${section.id} ${section.name}`}
                  headers={['Path', 'Flag', 'Methods', 'Surface', 'Name']}
                >
                  {section.links.map((link) => (
                    <tr key={`${link.surface}:${link.kind}:${link.path}`}>
                      <td style={{ padding: '0.5rem', fontFamily: 'monospace' }}>
                        {canOpen(link) ? <a href={link.path}>{link.path}</a> : link.path}
                      </td>
                      <td style={{ padding: '0.5rem' }}>
                        <KindFlag kind={link.kind} />
                      </td>
                      <td style={{ padding: '0.5rem' }}>
                        {link.methods.length > 0 ? link.methods.join(', ') : '—'}
                      </td>
                      <td style={{ padding: '0.5rem' }}>{link.surface}</td>
                      <td style={{ padding: '0.5rem' }}>
                        {link.name}
                        {link.isNew ? (
                          <>
                            {' '}
                            <Badge tone="coral" data-badge="new">
                              New
                            </Badge>
                          </>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </DataTable>
              </div>
            </section>
          );
        })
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
