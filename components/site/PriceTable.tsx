import { FORMATS, PRICES, formatEuro } from '@/lib/pricing';

/** Prices always come from lib/pricing.ts. */
export function PriceTable() {
  return (
    <>
      <div className="mt-5 overflow-x-auto">
        <table className="tbl text-[17px]" data-testid="prijstabel">
          <thead>
            <tr>
              <th>Formaat</th>
              <th className="text-right">Poster</th>
              <th className="text-right">Ingelijst</th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(FORMATS) as (keyof typeof FORMATS)[]).map((f) => (
              <tr key={f}>
                <td className="font-semibold">{FORMATS[f].label}</td>
                <td className="text-right tabular-nums">{formatEuro(PRICES.poster[f])}</td>
                <td className="text-right tabular-nums">{formatEuro(PRICES.framed[f])}</td>
              </tr>
            ))}
            <tr>
              <td className="font-semibold">Digitale versie</td>
              <td className="text-right">{PRICES.digital === null ? 'prijs volgt' : formatEuro(PRICES.digital)}</td>
              <td className="text-right">–</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="muted mt-3 text-sm">
        Voorlopige prijzen, incl. btw en levering in België. Zijdeglanspapier: {formatEuro(PRICES.zijdeglansSurcharge)} extra. Lijsten in
        zwart hout, eiken of wit hout.
      </p>
    </>
  );
}
