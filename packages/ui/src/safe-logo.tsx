'use client';

import { useEffect, useState, type ReactNode } from 'react';

const LIGHT = ['/brand-asset/logo_light', '/brand-asset/logo_navigation'];
const DARK = ['/brand-asset/logo_dark', '/brand-asset/logo_navigation'];

function probe(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = src;
  });
}

/**
 * Shows the host's uploaded logo when `/brand-asset/...` has a file for this domain.
 * Until that probe succeeds, the fallback mark stays so a missing file never flashes a broken image.
 */
export function SafeLogo({
  width,
  height,
  fallback,
}: {
  width: number;
  height: number;
  fallback: ReactNode;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const dark = document.querySelector('[data-theme="dark"]') !== null;
    const candidates = dark ? DARK : LIGHT;
    void (async () => {
      for (const candidate of candidates) {
        if (await probe(candidate)) {
          if (!cancelled) setSrc(candidate);
          return;
        }
      }
      if (!cancelled) setSrc(null);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!src) return fallback;
  return <img src={src} alt="" width={width} height={height} style={{ objectFit: 'contain' }} />;
}
