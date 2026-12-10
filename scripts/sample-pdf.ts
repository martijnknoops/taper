/** Writes an example print file for the demo half marathon to .data/voorbeeld-printbestand.pdf. */
import fs from 'node:fs';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { renderPosterPdf } from '@/lib/print/pdf';

const fmt = (process.argv[2] as '30x40' | '50x70') ?? '30x40';
const r = await renderPosterPdf(demoPosterConfig('half', { profile: true, kms: true }), fmt, 4, 'Voorbeeld');
fs.mkdirSync('.data', { recursive: true });
fs.writeFileSync('.data/voorbeeld-printbestand.pdf', r.bytes);
console.log(`.data/voorbeeld-printbestand.pdf (${r.bytes.length} bytes, ${r.widthPt.toFixed(1)} × ${r.heightPt.toFixed(1)} pt)`);
