'use client';

import { HOST_BRAND_HOSTS, BRANDING_ASSET_KEYS, type HostBrandHostname } from '@affluxa/shared';
import { saveHostAssetAction } from '@/app/system/host-asset-actions';
import { ASSET_LABELS, formatBytes, type SystemAssetView } from '@/lib/system/system-config-view';
import styles from '@/app/system/system.module.css';

const HOST_LABEL: Record<HostBrandHostname, string> = {
  'leads.adafftech.com': 'Adafftech',
  'crm.adtekneka.com': 'Adtekneka',
};

function assetFor(assets: SystemAssetView[], hostname: string, assetKey: string): SystemAssetView | undefined {
  return assets.find((asset) => asset.hostname === hostname && asset.asset_key === assetKey);
}

export function HostAssetEditor({
  assets,
  canManageBranding,
}: {
  assets: SystemAssetView[];
  canManageBranding: boolean;
}) {
  return (
    <div className={styles.hostGrid}>
      {HOST_BRAND_HOSTS.map((hostname) => (
        <section key={hostname} className={styles.card} aria-labelledby={`assets-${hostname}`}>
          <div className={styles.cardHead}>
            <h2 className={styles.cardTitle} id={`assets-${hostname}`}>
              {HOST_LABEL[hostname]}
            </h2>
            <span className={styles.cardNote}>{hostname}</span>
          </div>
          <ul className={styles.assetList}>
            {BRANDING_ASSET_KEYS.map((assetKey) => {
              const meta = ASSET_LABELS[assetKey];
              const stored = assetFor(assets, hostname, assetKey);
              return (
                <li key={assetKey} className={styles.assetRow}>
                  <span className={stored ? `${styles.assetThumb} ${styles.assetStored}` : `${styles.assetThumb} ${styles.assetEmpty}`} aria-hidden="true">
                    {stored ? 'stored' : 'empty'}
                  </span>
                  <span className={styles.assetText}>
                    <span className={styles.assetName}>
                      <b>{meta?.label ?? assetKey}</b>
                      <code className={styles.code}>{assetKey}</code>
                    </span>
                    <span className={stored ? styles.muted : styles.toneWarn}>
                      {stored
                        ? `${stored.content_type} · ${formatBytes(stored.byte_size)}`
                        : `Not assigned · ${meta?.hint ?? ''}`}
                    </span>
                    <form action={saveHostAssetAction} className={styles.hostAssetForm}>
                      <input type="hidden" name="hostname" value={hostname} />
                      <input type="hidden" name="asset_key" value={assetKey} />
                      <input
                        className={styles.input}
                        type="file"
                        name="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon,.ico"
                        disabled={!canManageBranding}
                        required
                      />
                      <button type="submit" className={styles.btnOutline} disabled={!canManageBranding}>
                        Assign to {HOST_LABEL[hostname]}
                      </button>
                    </form>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
