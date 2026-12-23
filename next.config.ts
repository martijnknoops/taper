import type { NextConfig } from 'next';
import { parseEnv } from './lib/env';
import { NOINDEX, indexingAllowed } from './lib/seo';

// Evaluated at build time (and at `next start`). A change of SHOP_MODE/SITE_MODE needs a new deploy, like the other modes.
const indexable = indexingAllowed(parseEnv(process.env));

// Docs: node_modules/next/dist/docs/app/api-reference/config/next-config-js (bundled with next@16.5)
const nextConfig: NextConfig = {
  // Only the end-to-end tests set this: a second dev server (tracking on) needs its own build folder.
  ...(process.env.TAPER_NEXT_DIST_DIR ? { distDir: process.env.TAPER_NEXT_DIST_DIR } : {}),
  // These packages read their own files (wasm, font metrics, native code) at runtime and must not be bundled.
  serverExternalPackages: ['@electric-sql/pglite', 'pdfkit', 'fontkit', 'svg-to-pdfkit', '@resvg/resvg-js'],
  poweredByHeader: false,
  // `next dev` prints the arguments of server actions by default; the login code must never end up in a log.
  logging: { serverFunctions: false },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          // Not live yet: every response (pages, images, Open Graph image, files) says "do not index".
          // Docs: https://developers.google.com/search/docs/crawling-indexing/block-indexing
          ...(indexable ? [] : [{ key: 'X-Robots-Tag', value: NOINDEX }]),
        ],
      },
      // Web fonts have no hash in their name: a month in the browser, then a check in the background.
      { source: '/fonts/web/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000, stale-while-revalidate=31536000' }] },
    ];
  },
};

export default nextConfig;
