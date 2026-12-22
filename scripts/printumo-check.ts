/**
 * Shows the size and frame codes of Printumo next to the codes in our code. Read-only: GET requests only, no order.
 * Martijn runs it on his own computer, with the SANDBOX key in .env.local (PRINTUMO_API_KEY). The key is never printed.
 * Usage: npx tsx scripts/printumo-check.ts            tries the likely addresses
 *        npx tsx scripts/printumo-check.ts --pad=/... another address from https://printumo.com/api-docs
 */
import nextEnv from '@next/env';
import { FRAME_LABELS } from '@/lib/frame-labels';
import { printumoCodes } from '@/lib/integrations/print/printumo-body';
import { CATALOG_PATHS, readCatalog, type FoundCode } from '@/lib/integrations/print/printumo-catalog';
import { productKey } from '@/lib/integrations/print/products';
import { FORMATS, FRAMES, PAPER, type Format, type Frame } from '@/lib/pricing';

function ourCodes(): { choice: string; kind: FoundCode['kind']; id: string }[] {
  const codes = (format: Format, frame: Frame) => {
    const c = printumoCodes(productKey(format, PAPER, frame));
    if ('error' in c) throw new Error(c.error);
    return c;
  };
  return [
    ...(Object.keys(FORMATS) as Format[]).map((f) => ({ choice: FORMATS[f].label, kind: 'size_id' as const, id: String(codes(f, 'geen').size_id) })),
    ...(Object.keys(FRAMES) as Frame[]).map((f) => ({ choice: FRAME_LABELS[f], kind: 'framing_id' as const, id: String(codes('30x40', f).framing_id) })),
  ];
}

async function main() {
  nextEnv.loadEnvConfig(process.cwd());
  const key = process.env.PRINTUMO_API_KEY?.trim();
  if (!key) throw new Error('PRINTUMO_API_KEY staat niet in .env.local.');
  const extra = process.argv.filter((a) => a.startsWith('--pad=')).map((a) => a.slice(6));
  if (extra.some((p) => !/^\/[\w\-/?=&.]*$/.test(p))) throw new Error('Geef een pad dat met / begint, bv. --pad=/sizes');

  const found: FoundCode[] = [];
  for (const path of extra.length ? extra : CATALOG_PATHS) {
    const r = await readCatalog(key, path);
    console.log(`GET ${path}: ${r.status ?? 'geen antwoord'}, ${r.codes.length} codes`);
    if (r.status === 401 || r.status === 403) throw new Error('Printumo weigert de sleutel.');
    // Something came back that this script does not understand: show it, so the right field can be found.
    if (extra.length && !r.codes.length) console.log(r.text);
    found.push(...r.codes);
  }

  console.log('\nOnze codes, met wat Printumo erbij zet:');
  console.table(
    ourCodes().map((c) => ({ keuze: c.choice, veld: c.kind, 'in onze code': c.id, 'bij Printumo': [...new Set(found.filter((f) => f.kind === c.kind && f.id === c.id).map((f) => f.name))].join(' | ') || 'niet gevonden' })),
  );
  if (found.length) {
    console.log('\nAlles wat gevonden is:');
    console.table([...new Map(found.map((f) => [`${f.kind}-${f.id}-${f.name}`, f])).values()]);
  } else console.log('\nGeen codes gevonden. Zoek op https://printumo.com/api-docs het adres van de lijst met formaten en probeer --pad=/...');
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : 'mislukt');
  process.exitCode = 1;
});
