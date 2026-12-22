import { ZONE3_ENABLED } from '@/lib/features';
import { FORMATS, PRICES, formatEuro, frameSurchargeText } from '@/lib/pricing';

/** Prices always come from lib/pricing.ts, also the frame surcharge ("+ € 44"). */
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
                <td className="text-right tabular-nums" data-testid={`ingelijst-${f}`}>
                  {formatEuro(PRICES.framed[f])}
                  <span className="muted block text-sm">lijst {frameSurchargeText(f)}</span>
                  {f === '50x70' && <span className="muted block text-sm">Groot formaat, klaar om op te hangen.</span>}
                </td>
              </tr>
            ))}
            {/* The digital version stays hidden while it has no price (price brief 14 December 2026). */}
            {PRICES.digital !== null && (
              <tr>
                <td className="font-semibold">Digitale versie</td>
                <td className="text-right">{formatEuro(PRICES.digital)}</td>
                <td className="text-right">–</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="muted mt-3 text-sm">
        Voorlopige prijzen voor de Zone 2-collectie, incl. btw. Verzending inbegrepen naar België en Nederland.{' '}
        {PRICES.zijdeglansSurcharge > 0 ? `Zijdeglanspapier: ${formatEuro(PRICES.zijdeglansSurcharge)} extra.` : 'Mat of zijdeglans: zelfde prijs.'} Lijsten in
        zwart hout, naturel hout of wit hout, één prijs per formaat.
      </p>
      <p className="muted mt-2 text-sm" data-testid="prijzen-nieuw">
        {ZONE3_ENABLED && <>Zone 3 (hoogtelijnen): {zone3Text()}. </>}Meerdere routes op één poster:{' '}
        {PRICES.multiRouteSurcharge === null
          ? 'prijs volgt'
          : PRICES.multiRouteSurcharge > 0
            ? `${formatEuro(PRICES.multiRouteSurcharge)} extra`
            : 'zelfde prijs als één route'}
        .
      </p>
    </>
  );
}

/** "prijs volgt" while any Zone 3 price is still TODO, otherwise "vanaf € …". */
function zone3Text(): string {
  const all = Object.values(PRICES.zone3.poster).concat(Object.values(PRICES.zone3.framed));
  if (all.some((v) => v === null)) return 'prijs volgt';
  return `vanaf ${formatEuro(Math.min(...(all as number[])))}`;
}
