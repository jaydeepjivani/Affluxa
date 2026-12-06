import Link from 'next/link';
import { CopyButton } from '@/components/copy-button';
import type { ClickAttribution, NamedCode } from '@/lib/leads/lead-attribution';
import { EMPTY_ATTRIBUTION } from '@/lib/leads/lead-attribution';
import ui from '../clear-ui.module.css';
import styles from './leads.module.css';

export function attributionFor(
  clickId: string | null | undefined,
  attributions: Record<string, ClickAttribution>,
): ClickAttribution {
  if (!clickId) return EMPTY_ATTRIBUTION;
  return attributions[clickId] ?? EMPTY_ATTRIBUTION;
}

export function CopyIcon({ value, label }: { value: string; label: string }) {
  return <CopyButton value={value} icon label="" ariaLabel={label} className={styles.copyId} />;
}

export function CopyId({ value, label }: { value: string; label: string }) {
  return (
    <span className={styles.idRow}>
      <span className={styles.idText}>{value}</span>
      <CopyIcon value={value} label={label} />
    </span>
  );
}

/** Name, then the UUID, then the 9-digit public code. A missing record is a dash. */
export function IdentityLines({ entity, kind }: { entity: NamedCode | null; kind: string }) {
  if (!entity) return <span>-</span>;
  return (
    <span className={styles.cellStack}>
      <span className={styles.entityName}>{entity.name || '-'}</span>
      <CopyId value={entity.id} label={`Copy ${kind} id`} />
      {entity.shortCode ? <CopyId value={entity.shortCode} label={`Copy ${kind} public code`} /> : <span className={styles.idText}>-</span>}
    </span>
  );
}

export function IdOrDash({ value, label }: { value: string | null | undefined; label: string }) {
  const text = value?.trim();
  if (!text) return <span className={styles.idText}>-</span>;
  return <CopyId value={text} label={label} />;
}

export function AttributionBlock({
  label,
  entity,
  href,
}: {
  label: string;
  entity: NamedCode | null;
  href?: string;
}) {
  const name = entity?.name || '-';
  const kind = label.toLowerCase();
  return (
    <div className={styles.attribBlock}>
      <span className={styles.attribLabel}>{label}</span>
      {entity ? (
        <>
          {href ? (
            <Link href={href} className={styles.attribName}>
              {name}
            </Link>
          ) : (
            <span className={styles.attribName}>{name}</span>
          )}
          <CopyId value={entity.id} label={`Copy ${kind} id`} />
          {entity.shortCode ? (
            <CopyId value={entity.shortCode} label={`Copy ${kind} public code`} />
          ) : (
            <span className={styles.idText}>-</span>
          )}
        </>
      ) : (
        <span className={styles.attribName}>-</span>
      )}
    </div>
  );
}

export function TextBlock({ label, value, copyLabel }: { label: string; value: string | null | undefined; copyLabel: string }) {
  return (
    <div className={styles.attribBlock}>
      <span className={styles.attribLabel}>{label}</span>
      <IdOrDash value={value} label={copyLabel} />
    </div>
  );
}

export function TrackingStack({ entries }: { entries: Array<{ key: string; value: string }> }) {
  if (!entries.length) return <span className={ui.muted}>-</span>;
  return (
    <span className={styles.trackStack}>
      {entries.map((entry) => (
        <span key={entry.key} className={styles.trackLine}>
          <span className={styles.trackKey}>{entry.key}</span>
          <CopyId value={entry.value} label={`Copy ${entry.key}`} />
        </span>
      ))}
    </span>
  );
}
