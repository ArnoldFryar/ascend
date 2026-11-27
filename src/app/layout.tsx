import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'ASCEND', template: '%s · ASCEND' },
  description: 'Personal Development OS. Continuous human development through disciplined execution and intelligent measurement.',
  manifest: '/manifest.webmanifest',
  applicationName: 'ASCEND',
  appleWebApp: { capable: true, title: 'ASCEND', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icons/icon.svg', apple: '/icons/icon-192.png' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#0a1222' }, { media: '(prefers-color-scheme: dark)', color: '#050a13' }],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased"><Providers>{children}</Providers></body>
    </html>
  );
}
