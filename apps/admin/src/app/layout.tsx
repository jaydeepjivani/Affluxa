import type { CSSProperties } from 'react';
import type { Metadata } from 'next';
import { Fraunces, JetBrains_Mono, Manrope } from 'next/font/google';
import { TopLoader } from '@affluxa/ui';
import { themeToCssVariables } from '@affluxa/shared';
import { requestHostAssetUrl } from '@/lib/system/host-assets';
import { resolveRequestHostBrand } from '@/lib/system/host-brands';
import '@affluxa/ui/tokens.css';
import '@affluxa/ui/styles.css';
import 'sweetalert2/dist/sweetalert2.min.css';
import './globals.css';

const sans = Manrope({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const display = Fraunces({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
  axes: ['opsz'],
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const [brand, favicon] = await Promise.all([resolveRequestHostBrand(), requestHostAssetUrl('favicon')]);
  if (!brand) {
    return {
      title: 'AFFLUXA Admin',
      description: 'AFFLUXA affiliate performance and lead distribution admin',
    };
  }
  return {
    title: brand.system_name,
    description: brand.description || brand.tagline,
    icons: favicon ? { icon: favicon } : brand.favicon_url ? { icon: brand.favicon_url } : undefined,
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const brand = await resolveRequestHostBrand();
  const style = brand ? (themeToCssVariables(brand.colors) as CSSProperties) : undefined;
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${mono.variable}`} style={style}>
      <body>
        <TopLoader />
        {children}
      </body>
    </html>
  );
}
