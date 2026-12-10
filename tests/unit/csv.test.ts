import { describe, expect, it } from 'vitest';
import { toCsv } from '@/lib/admin/csv';

describe('CSV-export', () => {
  it('scheidt met puntkomma en ontsnapt aanhalingstekens en nieuwe regels', () => {
    const csv = toCsv(['a', 'b'], [['x;y', 'zeg "hallo"\nregel 2']]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('"x;y";"zeg ""hallo""\nregel 2"');
  });
  it('beschermt tegen formules in Excel', () => {
    const csv = toCsv(['a'], [['=HYPERLINK("x")'], ['+1'], ['@som'], ['-2']]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain("'+1");
    expect(csv).toContain("'@som");
    expect(csv).toContain("'-2");
  });
});
