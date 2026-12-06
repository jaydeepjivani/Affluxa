'use client';

import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import styles from './leads.module.css';

function isControl(target: EventTarget | null, current: EventTarget) {
  if (!(target instanceof Element)) return false;
  const control = target.closest('a, button, input, select, textarea');
  return Boolean(control && control !== current);
}

function go(href: string) {
  window.location.assign(href);
}

function openProps(href: string, label: string) {
  return {
    'data-lead-href': href,
    tabIndex: 0,
    'aria-label': label,
    onClick(event: MouseEvent<HTMLElement>) {
      if (isControl(event.target, event.currentTarget)) return;
      go(href);
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (event.key !== 'Enter') return;
      if (isControl(event.target, event.currentTarget)) return;
      event.preventDefault();
      go(href);
    },
  };
}

/** Opens the lead unless the click is on a link or button inside the row. */
export function LeadTableRow({ href, label, children }: { href: string; label: string; children: ReactNode }) {
  return (
    <tr className={styles.clickRow} {...openProps(href, label)}>
      {children}
    </tr>
  );
}

export function LeadCard({ href, label, className, children }: { href: string; label: string; className?: string; children: ReactNode }) {
  return (
    <li className={className} {...openProps(href, label)}>
      {children}
    </li>
  );
}
