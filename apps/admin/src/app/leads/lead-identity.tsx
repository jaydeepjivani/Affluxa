import Link from 'next/link';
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

/** Name, UUID, then the 9-digit public code. A missing record is a single dash. */
export function IdentityLines({ entity }: { entity: NamedCode | null }) {
  if (!entity) return <span className={styles.full}>-</span>;
  return (
    <span className={styles.cellStack}>
      <span className={styles.full}>{entity.name || '-'}</span>
      <span className={`${ui.sub} ${ui.mono} ${styles.full}`}>{entity.id}</span>
      <span className={`${ui.sub} ${ui.mono} ${styles.full}`}>{entity.shortCode ?? '-'}</span>
    </span>
  );
}

export function PlainValue({ value }: { value: string | null | undefined }) {
  const text = value?.trim();
  return <span className={`${ui.mono} ${styles.full}`}>{text || '-'}</span>;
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
          <span className={`${ui.mono} ${styles.full}`}>{entity.id}</span>
          <span className={styles.codeLine}>{entity.shortCode ?? '-'}</span>
        </>
      ) : (
        <span className={styles.attribName}>-</span>
      )}
    </div>
  );
}

export function TextBlock({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className={styles.attribBlock}>
      <span className={styles.attribLabel}>{label}</span>
      <span className={`${ui.mono} ${styles.attribName}`}>{value?.trim() || '-'}</span>
    </div>
  );
}
