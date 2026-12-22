import { jsonLdString } from '@/lib/structured-data';

/**
 * Structured data as <script type="application/ld+json">, rendered in the page as the Next.js guide recommends.
 * Docs: node_modules/next/dist/docs/app/guides/json-ld.md
 */
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(data) }} />;
}
