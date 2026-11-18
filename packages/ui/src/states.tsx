import type { ReactNode } from 'react';

export function LoadingState({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="afx-state afx-state--loading">
      <span className="afx-state-label">
        <span className="afx-spinner" aria-hidden="true" />
        {label}…
      </span>
      <span className="afx-skel-stack" aria-hidden="true">
        <span className="afx-skel" style={{ width: '72%' }} />
        <span className="afx-skel" style={{ width: '48%' }} />
        <span className="afx-skel" style={{ width: '60%' }} />
      </span>
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  detail,
  action,
}: {
  title?: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div role="alert" className="afx-state afx-state--error">
      <span className="afx-state-icon" aria-hidden="true">
        !
      </span>
      <div>
        <strong className="afx-state-title">{title}</strong>
        {detail ? <p className="afx-state-detail">{detail}</p> : null}
        {action ? <div className="afx-state-action">{action}</div> : null}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className="afx-state afx-state--empty">
      <svg className="afx-empty-art" width="96" height="64" viewBox="0 0 96 64" aria-hidden="true">
        <circle className="afx-empty-a3" cx="48" cy="40" r="32" />
        <circle className="afx-empty-a1" cx="48" cy="36" r="14" />
        <rect className="afx-empty-a2" x="12" y="40" width="72" height="12" rx="6" />
        <rect className="afx-empty-line" x="28" y="56" width="40" height="4" rx="2" />
      </svg>
      <strong className="afx-state-title">{title}</strong>
      {detail ? <p className="afx-state-detail">{detail}</p> : null}
      {action ? <div className="afx-state-action">{action}</div> : null}
    </div>
  );
}

export function PageHeader({
  title,
  eyebrow,
  description,
  actions,
}: {
  title: ReactNode;
  eyebrow?: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="afx-page-header">
      <div>
        {eyebrow ? <span className="afx-eyebrow">{eyebrow}</span> : null}
        <h1 className="afx-page-title">{title}</h1>
        {description ? <p className="afx-page-desc">{description}</p> : null}
      </div>
      {actions ? <div className="afx-page-actions">{actions}</div> : null}
    </header>
  );
}
