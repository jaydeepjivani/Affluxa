'use client';

import styles from '@/app/rotators/rotators.module.css';
import { CopyButton } from '@/components/copy-button';

/** "/r/{slug}" with a button that copies the absolute public URL. */
export function RotatorLinkCopy({ slug, label = 'Copy' }: { slug: string; label?: string }) {
  return (
    <span className={styles.linkCell}>
      <code className={styles.slug}>/r/{slug}</code>
      <CopyButton
        value={() => `${window.location.origin}/r/${slug}`}
        label={label}
        className={styles.copy}
        ariaLabel={`Copy public link /r/${slug}`}
      />
    </span>
  );
}
