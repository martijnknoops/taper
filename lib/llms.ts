import { PUBLIC_PAGES } from '@/components/site/nav';
import { PAGE_META, type MetaPath } from '@/lib/page-meta';
import { absoluteUrl } from '@/lib/site';
import { shortFactsText } from '@/lib/structured-data';

/**
 * Contents of /llms.txt (phase 13, optional): a short description and links for AI assistants, following the
 * proposal at https://llmstxt.org/. Its use is uncertain (not every AI service reads it). Generated from the same page
 * titles, descriptions and prices as the site, so it costs no upkeep (docs/beslissingen.md, 2026-12-15).
 */
export function llmsText(): string {
  const links = PUBLIC_PAGES.filter((p): p is MetaPath => p in PAGE_META).map((p) => `- [${PAGE_META[p].title}](${absoluteUrl(p)}): ${PAGE_META[p].description}`);
  return `# Taper\n\n> ${shortFactsText().replace(/ /g, ' ')}\n\n## Pagina's\n\n${links.join('\n')}\n`;
}
