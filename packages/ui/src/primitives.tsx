import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  TableHTMLAttributes,
} from 'react';

/** Join class names, skipping empty values. */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

type ButtonOwnProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
};

function buttonClass(variant: ButtonVariant, size: ButtonSize, loading?: boolean, extra?: string) {
  return cx('afx-btn', `afx-btn--${variant}`, `afx-btn--${size}`, loading && 'is-loading', extra);
}

/** Primary actions are coral ("one sun per screen"); use secondary or ghost for the rest. */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & ButtonOwnProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass(variant, size, loading, className)}
    >
      {loading ? <span className="afx-spinner" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

/** A link styled as a button — for navigation and downloads (e.g. CSV exports). */
export function ButtonLink({
  variant = 'secondary',
  size = 'md',
  className,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & Omit<ButtonOwnProps, 'loading'>) {
  return <a {...rest} className={buttonClass(variant, size, false, className)} />;
}

export type BadgeTone = 'neutral' | 'coral' | 'amber' | 'success' | 'danger' | 'plum';

export function Badge({
  tone = 'neutral',
  dot = false,
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone; dot?: boolean }) {
  return (
    <span {...rest} className={cx('afx-badge', tone !== 'neutral' && `afx-badge--${tone}`, className)}>
      {dot ? <span className="afx-badge-dot" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export function TextField(
  props: InputHTMLAttributes<HTMLInputElement> & {
    label: string;
    description?: string;
    error?: string;
  },
) {
  const { label, description, error, id, style, className, ...rest } = props;
  const fieldId = id ?? rest.name;
  const descId = fieldId && (error || description) ? `${fieldId}-desc` : undefined;
  return (
    <label className={cx('afx-field', error && 'has-error', className)} style={style} htmlFor={fieldId}>
      <span className="afx-field-label">{label}</span>
      <input
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={descId}
        {...rest}
        className="afx-input"
      />
      {error || description ? (
        <span id={descId} className="afx-field-desc">
          {error ?? description}
        </span>
      ) : null}
    </label>
  );
}

/** A surface card with an optional serif heading. */
export function Card({
  title,
  description,
  actions,
  className,
  children,
  ...rest
}: Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section {...rest} className={cx('afx-card', className)}>
      {title || actions ? (
        <div className="afx-card-head">
          <div>
            {title ? <h2 className="afx-card-title">{title}</h2> : null}
            {description ? <p className="afx-card-desc">{description}</p> : null}
          </div>
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Label/value rows for compact summaries inside a Card. */
export function KeyValueList({ items }: { items: Array<{ label: ReactNode; value: ReactNode }> }) {
  return (
    <dl className="afx-kv">
      {items.map((item, index) => (
        <div className="afx-kv-row" key={index}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export type StatDelta = { direction: 'up' | 'down' | 'flat'; label: string };

/** Numbers are the hero. `highlight` (plum + sun) marks the single most important metric. */
export function StatCard({
  label,
  value,
  hint,
  delta,
  highlight = false,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  delta?: StatDelta;
  highlight?: boolean;
  className?: string;
}) {
  return (
    <div className={cx('afx-stat', highlight && 'afx-stat--highlight', className)}>
      <span className="afx-stat-label">{label}</span>
      <span className="afx-stat-value">{value}</span>
      {delta ? (
        <span className={`afx-stat-delta afx-stat-delta--${delta.direction}`}>{delta.label}</span>
      ) : null}
      {hint ? <span className="afx-stat-hint">{hint}</span> : null}
    </div>
  );
}

export type DataTableHeader = string | { label: string; numeric?: boolean };

export function DataTable({
  caption,
  description,
  headers,
  actions,
  children,
  className,
  ...rest
}: TableHTMLAttributes<HTMLTableElement> & {
  caption: string;
  description?: ReactNode;
  headers: DataTableHeader[];
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="afx-table-card">
      <div className="afx-table-head">
        <div aria-hidden="true">
          <span className="afx-table-title">{caption}</span>
          {description ? <span className="afx-table-desc">{description}</span> : null}
        </div>
        {actions}
      </div>
      <div className="afx-table-scroll">
        <table {...rest} className={cx('afx-table', className)}>
          <caption className="afx-visually-hidden">
            {caption}
            {typeof description === 'string' ? ` — ${description}` : null}
          </caption>
          <thead>
            <tr>
              {headers.map((header) => {
                const label = typeof header === 'string' ? header : header.label;
                const numeric = typeof header === 'string' ? false : Boolean(header.numeric);
                return (
                  <th key={label} scope="col" className={numeric ? 'is-num' : undefined}>
                    {label}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </section>
  );
}

export function DialogFrame({
  title,
  children,
  open,
  tone = 'default',
}: {
  title: string;
  children: ReactNode;
  open: boolean;
  tone?: 'default' | 'danger';
}) {
  if (!open) return null;
  return (
    <div className="afx-scrim">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx('afx-dialog', tone === 'danger' && 'afx-dialog--danger')}
      >
        <h2 className="afx-dialog-title">{title}</h2>
        <div className="afx-dialog-body">{children}</div>
      </div>
    </div>
  );
}

/** The sunset mark: a coral sun rising over an amber horizon, underlined in plum. */
export function Mark({ size = 32, title }: { size?: number; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <circle className="afx-mark-sun" cx="16" cy="15" r="9" />
      <path className="afx-mark-ground" d="M3 18h26a0 0 0 0 1 0 0v3a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-3z" />
      <rect className="afx-mark-line" x="7" y="26.5" width="18" height="2.5" rx="1.25" />
    </svg>
  );
}
