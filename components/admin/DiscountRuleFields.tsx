'use client';

import { useRef } from 'react';
import { DEFAULT_AMOUNT_CENTS, type DiscountKind } from '@/lib/discount';

const start = (kind: DiscountKind) => String(DEFAULT_AMOUNT_CENTS[kind] / 100);

/**
 * Kind of discount, amount and frame choice for a new code. Choosing a kind fills in its usual amount. The fields are
 * uncontrolled, so they go back to the start values together with the rest of the form. The server checks everything again.
 */
export function DiscountRuleFields() {
  const amount = useRef<HTMLInputElement>(null);
  return (
    <>
      <div className="fld m-0">
        <label htmlFor="kind">Soort korting</label>
        <select
          id="kind"
          name="kind"
          defaultValue="eindprijs"
          onChange={(e) => {
            if (amount.current) amount.current.value = start(e.target.value as DiscountKind);
          }}
        >
          <option value="eindprijs">Vaste eindprijs</option>
          <option value="bedrag">Bedrag af</option>
        </select>
        <small>Eindprijs: dit betaalt de klant in totaal. Bedrag af: dit gaat van de prijs af.</small>
      </div>
      <div className="fld m-0">
        <label htmlFor="amount">Bedrag in euro</label>
        <input ref={amount} id="amount" name="amount" inputMode="decimal" required maxLength={8} autoComplete="off" defaultValue={start('eindprijs')} />
        <small>Tussen € 1 en € 200, bijvoorbeeld 5 of 7,50.</small>
      </div>
      <div className="fld m-0">
        <label htmlFor="appliesTo">Geldt voor</label>
        <select id="appliesTo" name="appliesTo" defaultValue="zonder_lijst">
          <option value="zonder_lijst">Posters zonder lijst</option>
          <option value="met_lijst">Posters met lijst</option>
          <option value="beide">Allebei</option>
        </select>
      </div>
    </>
  );
}
