import { PRINTUMO_BASE_URL } from './printumo-body';

/**
 * Read-only lookup of the codes at Printumo, for scripts/printumo-check.ts. Only GET requests.
 *
 * ASSUMPTION: the summary we have of https://printumo.com/api-docs does not name the address of the list of sizes and
 * frames. So these likely addresses are tried, and --pad=/... adds the right one from the documentation.
 */
export const CATALOG_PATHS = ['/sizes', '/framings', '/print_types', '/products', '/product_types', '/catalog'];

export interface FoundCode {
  kind: 'size_id' | 'framing_id';
  id: string;
  name: string;
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const scalar = (v: unknown): v is string | number => typeof v === 'string' || typeof v === 'number';

/** Every object with an id that looks like a size (two numbers) or a frame, wherever it is in the answer. */
export function findCodes(json: unknown, hint = ''): FoundCode[] {
  if (Array.isArray(json)) return json.flatMap((v) => findCodes(v, hint));
  if (!isObject(json)) return [];
  const own: FoundCode[] = [];
  const name = Object.entries(json)
    .filter(([k, v]) => scalar(v) && !/(^|_)id$|_at$|url|price/i.test(k))
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');
  for (const [kind, word] of [['size_id', /size/i], ['framing_id', /fram/i]] as const) {
    const id = json[kind] ?? (word.test(hint) ? json.id : undefined);
    if (scalar(id)) own.push({ kind, id: String(id), name });
  }
  return [...own, ...Object.entries(json).flatMap(([k, v]) => findCodes(v, Array.isArray(v) || isObject(v) ? (/^(data|items|results)$/.test(k) ? hint : k) : hint))];
}

/** GET only. The key goes into the header and is removed from everything that comes back. */
export async function readCatalog(apiKey: string, path: string): Promise<{ path: string; status: number | null; codes: FoundCode[]; text: string }> {
  const redact = (s: string) => s.replaceAll(apiKey, '***');
  try {
    const res = await fetch(`${PRINTUMO_BASE_URL}${path}`, { headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
    const text = redact(await res.text());
    let codes: FoundCode[] = [];
    if (res.ok)
      try {
        codes = findCodes(JSON.parse(text), path);
      } catch {
        /* not JSON: nothing found */
      }
    return { path, status: res.status, codes, text: text.slice(0, 1500) };
  } catch (e) {
    return { path, status: null, codes: [], text: redact(e instanceof Error ? e.message : String(e)) };
  }
}
