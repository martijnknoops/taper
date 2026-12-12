import type { NextConfig } from 'next';

// Docs: node_modules/next/dist/docs/app/api-reference/config/next-config-js (bundled with next@16.5)
const nextConfig: NextConfig = {
  // Only the end-to-end tests set this: a second dev server (tracking on) needs its own build folder.
  ...(process.env.TAPER_NEXT_DIST_DIR ? { distDir: process.env.TAPER_NEXT_DIST_DIR } : {}),
  // These packages read their own files (wasm, font metrics) at runtime and must not be bundled.
  serverExternalPackages: ['@electric-sql/pglite', 'pdfkit', 'fontkit', 'svg-to-pdfkit'],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
