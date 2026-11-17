import type { ReactNode } from 'react';

export function LoadingState({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" style={{ padding: '1rem', color: 'var(--affluxa-color-muted)' }}>
      {label}…
    </div>
  );
}

export function ErrorState({ title = 'Something went wrong', detail }: { title?: string; detail?: string }) {
  return (
    <div role="alert" style={{ padding: '1rem', color: 'var(--affluxa-color-danger)' }}>
      <strong>{title}</strong>
      {detail ? <p>{detail}</p> : null}
    </div>
  );
}

export function EmptyState({ title, detail }: { title: string; detail?: string }) {
  return (
    <div style={{ padding: '1rem', color: 'var(--affluxa-color-muted)' }}>
      <strong>{title}</strong>
      {detail ? <p>{detail}</p> : null}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: '1rem',
        alignItems: 'end',
        marginBottom: '1.25rem',
      }}
    >
      <div>
        <h1 style={{ margin: 0, fontFamily: 'var(--affluxa-font-display)' }}>{title}</h1>
        {description ? (
          <p style={{ margin: '0.35rem 0 0', color: 'var(--affluxa-color-muted)' }}>{description}</p>
        ) : null}
      </div>
      {actions}
    </header>
  );
}
