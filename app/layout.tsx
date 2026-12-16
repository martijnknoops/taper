import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { env } from '@/lib/env';
import { TestBanner } from '@/components/site/TestBanner';
import { indexingAllowed } from '@/lib/seo';
import { SLOGAN } from '@/lib/site';
import './globals.css';

// Self-hosted fonts (no request to Google from the visitor's browser).
// Docs: node_modules/next/dist/docs/app/api-reference/components/font.md
const inter = localFont({
  src: [
    { path: '../public/fonts/Inter-400.ttf', weight: '400' },
    { path: '../public/fonts/Inter-500.ttf', weight: '500' },
    { path: '../public/fonts/Inter-600.ttf', weight: '600' },
    { path: '../public/fonts/Inter-700.ttf', weight: '700' },
  ],
  variable: '--font-inter',
  display: 'swap',
});
const montserrat = localFont({
  src: [
    { path: '../public/fonts/Montserrat-600.ttf', weight: '600' },
    { path: '../public/fonts/Montserrat-700.ttf', weight: '700' },
    { path: '../public/fonts/Montserrat-800.ttf', weight: '800' },
    { path: '../public/fonts/Montserrat-700-italic.ttf', weight: '700', style: 'italic' },
  ],
  variable: '--font-montserrat',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(env().NEXT_PUBLIC_SITE_URL),
  title: { default: 'Taper: jouw race, aan de muur', template: '%s · Taper' },
  description:
    `Taper maakt van je eigen route een poster, met je cijfers en een kort verhaal over jouw race, rit of wandeltocht. Collectie Zone 2. ${SLOGAN}`,
  openGraph: { type: 'website', locale: 'nl_BE', siteName: 'Taper' },
  // <meta name="robots" content="noindex, nofollow"> until the shop is live (lib/seo.ts).
  ...(indexingAllowed(env()) ? {} : { robots: { index: false, follow: false } }),
};

// viewport-fit=cover + env(safe-area-inset-*) in the CSS: nothing hides behind the notch or home bar on iPhones (phase 12).
export const viewport: Viewport = { themeColor: '#ffd400', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const shopLive = env().modes.shop === 'live';
  return (
    <html lang="nl" className={`${inter.variable} ${montserrat.variable}`}>
      <body>
        <a href="#inhoud" className="sr-only-focusable btn btn-sm" style={{ position: 'absolute', zIndex: 50, left: 8, top: 8 }}>
          Naar de inhoud
        </a>
        {!shopLive && <TestBanner />}
        {children}
      </body>
    </html>
  );
}
