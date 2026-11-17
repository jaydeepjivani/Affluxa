import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TableHTMLAttributes } from 'react';

export function Button(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  const { style, ...rest } = props;
  return (
    <button
      {...rest}
      style={{
        font: 'inherit',
        border: 0,
        borderRadius: 'var(--affluxa-radius)',
        background: 'var(--affluxa-color-primary)',
        color: '#fff',
        padding: '0.65rem 1rem',
        cursor: 'pointer',
        ...style,
      }}
    />
  );
}

export function TextField(props: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const { label, id, style, ...rest } = props;
  const fieldId = id ?? rest.name;
  return (
    <label style={{ display: 'grid', gap: '0.35rem', ...style }} htmlFor={fieldId}>
      <span>{label}</span>
      <input
        id={fieldId}
        {...rest}
        style={{
          font: 'inherit',
          border: '1px solid var(--affluxa-color-border)',
          borderRadius: 'var(--affluxa-radius)',
          padding: '0.65rem 0.75rem',
        }}
      />
    </label>
  );
}

export function DataTable({
  caption,
  headers,
  children,
  ...rest
}: TableHTMLAttributes<HTMLTableElement> & {
  caption: string;
  headers: string[];
  children: ReactNode;
}) {
  return (
    <table {...rest} style={{ width: '100%', borderCollapse: 'collapse', ...(rest.style ?? {}) }}>
      <caption style={{ textAlign: 'left', marginBottom: '0.5rem' }}>{caption}</caption>
      <thead>
        <tr>
          {headers.map((header) => (
            <th
              key={header}
              scope="col"
              style={{ textAlign: 'left', borderBottom: '1px solid var(--affluxa-color-border)', padding: '0.5rem' }}
            >
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

export function DialogFrame({
  title,
  children,
  open,
}: {
  title: string;
  children: ReactNode;
  open: boolean;
}) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.4)',
        display: 'grid',
        placeItems: 'center',
        padding: '1rem',
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: 'var(--affluxa-radius)',
          padding: '1.25rem',
          width: 'min(28rem, 100%)',
          boxShadow: 'var(--affluxa-shadow)',
        }}
      >
        <h2 style={{ marginTop: 0 }}>{title}</h2>
        {children}
      </div>
    </div>
  );
}
