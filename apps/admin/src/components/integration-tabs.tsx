'use client';

import { useEffect, useState, type ReactNode } from 'react';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/integrations/integrations.module.css';

export type IntegrationTab = { id: string; label: string; count?: number | null; panel: ReactNode };

/**
 * Client-side section tabs. Every panel is server-rendered (inactive ones are `hidden`),
 * so nothing depends on JS to exist in the page; a matching #hash selects a tab.
 */
export function IntegrationTabs({ tabs, initial, label }: { tabs: IntegrationTab[]; initial?: string; label: string }) {
  const [active, setActive] = useState(initial && tabs.some((t) => t.id === initial) ? initial : tabs[0]?.id);

  const ids = tabs.map((t) => t.id).join(' ');

  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.slice(1);
      if (id && ids.split(' ').includes(id)) setActive(id);
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, [ids]);

  return (
    <>
      <div className={ui.tabs} role="tablist" aria-label={label}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={active === tab.id}
            aria-controls={`panel-${tab.id}`}
            className={`${ui.tab} ${styles.sectionTabs}`}
            onClick={() => {
              setActive(tab.id);
              window.history.replaceState(null, '', `#${tab.id}`);
            }}
          >
            {tab.label}
            {tab.count != null ? <span className={ui.tabCount}>{tab.count}</span> : null}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={`panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`tab-${tab.id}`}
          hidden={active !== tab.id}
          className={`${ui.col} ${styles.panel}`}
        >
          {tab.panel}
        </div>
      ))}
    </>
  );
}
