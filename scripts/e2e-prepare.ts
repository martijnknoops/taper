/** Fresh local data for the end-to-end tests: empties .data/e2e, migrates and seeds. */
import fs from 'node:fs';
import path from 'node:path';
import { closeDb } from '@/db/client';
import { env } from '@/lib/env';
import { seed } from './seed';

async function main() {
  const dir = env().dataDir;
  if (!dir.endsWith(path.join('.data', 'e2e'))) throw new Error('e2e-prepare draait alleen op .data/e2e');
  fs.rmSync(dir, { recursive: true, force: true });
  await seed();
  await closeDb();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
