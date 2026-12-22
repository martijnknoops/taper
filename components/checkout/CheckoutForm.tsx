'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { Poster } from '@/components/poster/Poster';
import { loadDesign, loadDiscountCode, saveDiscountCode, type StoredDesign } from '@/components/editor/design-storage';
import { checkCodeAction, createOrderAction, type AppliedCode } from '@/app/actions/checkout';
import { applyDiscount, productProblem } from '@/lib/discount';
import { applyGiftCard, formatDay, looksLikeGiftCode } from '@/lib/gift-card';
import { STYLE_INFO } from '@/lib/poster/render';
import { GIFT_NOTE_AVAILABLE } from '@/lib/gift-note';
import { FORMATS, PAPERS, formatEuro, priceBreakdown, unitPriceOrNull, type Country } from '@/lib/pricing';
import { FRAME_LABELS } from '@/lib/frame-labels';
import { deliveryText, type DeliveryEstimate } from '@/lib/delivery';
import { isPostalCode } from '@/lib/postal-code';
import { orientationOf } from '@/lib/poster/types';
import { designSummary, productFor } from '@/lib/poster/product';
import { pushEvent } from '@/lib/tracking/client';
import { addPaymentInfoEvent, addShippingInfoEvent, beginCheckoutEvent } from '@/lib/tracking/datalayer';

type Addr = { firstName: string; lastName: string; street: string; houseNumber: string; addition: string; postalCode: string; city: string; country: Country };
const emptyAddr: Addr = { firstName: '', lastName: '', street: '', houseNumber: '', addition: '', postalCode: '', city: '', country: 'BE' };

export function CheckoutForm() {
  const [design, setDesign] = useState<StoredDesign | null | undefined>(undefined);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [billing, setBilling] = useState<Addr>(emptyAddr);
  const [isGift, setIsGift] = useState(false);
  const [shipping, setShipping] = useState<Addr>(emptyAddr);
  const [giftMessage, setGiftMessage] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // sessionStorage only exists in the browser, so the design is read after mounting.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setDesign(loadDesign()), []);

  // Discount code (phase 16) or gift card (phase 18), one per order: what is typed, and what the server accepted.
  const [code, setCode] = useState('');
  const [applied, setApplied] = useState<AppliedCode | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [checkingCode, startCode] = useTransition();
  const frame = design?.product.frame;
  const applyCode = async (text: string, withFrame: string): Promise<boolean> => {
    const res = await checkCodeAction(text, withFrame);
    setApplied(res.ok ? res.applied : null);
    saveDiscountCode(res.ok ? res.applied.code : null);
    setCodeError(res.ok ? null : res.message);
    return res.ok;
  };
  const dropCode = (reason: string | null) => {
    setApplied(null);
    saveDiscountCode(null);
    setCodeError(reason);
  };
  // Back from the editor: the code still counts, unless the poster got a frame in the meantime (a gift card always counts).
  useEffect(() => {
    const stored = loadDiscountCode();
    if (!stored || !frame) return;
    startCode(async () => {
      if (!looksLikeGiftCode(stored) && productProblem({ frame })) dropCode('Je kortingscode is vervallen: ze geldt alleen voor een poster zonder lijst.');
      else await applyCode(stored, frame);
    });
  }, [frame]);

  // dataLayer (only product and price; never the details typed in this form).
  const tracked = useRef({ checkout: false, shipping: false });
  // Collection and "several routes" come from the design itself. A poster without a price yet cannot be ordered.
  const choice = design ? productFor(design.product, design.config) : null;
  const orderable = design && !design.config.route.demo && choice && unitPriceOrNull(choice) !== null ? design : null;
  const unitCents = orderable && choice ? unitPriceOrNull(choice)! : 0;
  useEffect(() => {
    if (!orderable || tracked.current.checkout) return;
    tracked.current.checkout = true;
    pushEvent(beginCheckoutEvent(orderable.product, unitCents));
  }, [orderable, unitCents]);
  const detailsFilled = !!(email.trim() && billing.firstName.trim() && billing.lastName.trim() && billing.street.trim() && billing.houseNumber.trim() && billing.postalCode.trim() && billing.city.trim());
  useEffect(() => {
    if (!orderable || !detailsFilled || tracked.current.shipping) return;
    tracked.current.shipping = true;
    pushEvent(addShippingInfoEvent(orderable.product, unitCents));
  }, [orderable, detailsFilled, unitCents]);

  // Expected delivery for the address the poster goes to, as soon as country and postal code are known.
  const to = isGift ? shipping : billing;
  const delivery = useDelivery(
    orderable && isPostalCode(to.country, to.postalCode)
      ? JSON.stringify({
          format: orderable.product.format,
          paper: orderable.product.paper,
          frame: orderable.product.frame,
          orientation: orientationOf(orderable.config),
          country: to.country,
          postalCode: to.postalCode.trim(),
          city: to.city.trim(),
        })
      : null,
  );

  if (design === undefined) return <div className="band"><div className="wrap">Even laden…</div></div>;
  if (design === null || design.config.route.demo || !orderable)
    return (
      <section className="band">
        <div className="wrap max-w-[640px]">
          <h1 className="text-[clamp(30px,4vw,44px)]">Nog geen ontwerp</h1>
          <p className="mt-4">Maak eerst je poster met je eigen route. Daarna kan je hier bestellen.</p>
          <Link className="btn" href="/maak">
            Naar de editor
          </Link>
        </div>
      </section>
    );

  const country = isGift ? shipping.country : billing.country;
  const fullPrice = priceBreakdown(choice!, country);
  // Only for showing: the server calculates the discount again.
  const giftCard = applied?.kind === 'cadeaubon' ? applied : null;
  const price = { ...fullPrice, discountCents: 0, giftCardCents: 0, ...(giftCard ? applyGiftCard(fullPrice, giftCard.balanceCents) : applied ? applyDiscount(fullPrice) : {}) };
  const appliedCode = applied?.code ?? null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    start(async () => {
      // A code that was typed but not applied yet: never go on to pay an amount the customer did not expect.
      if (!appliedCode && code.trim()) {
        const ok = await applyCode(code, design.product.frame);
        setMessage(ok ? 'Je code is toegepast. Kijk het totaal na en klik nog eens op de knop.' : 'Je code werkt niet. Pas ze aan of maak het vak leeg om verder te gaan.');
        return;
      }
      const res = await createOrderAction({ design, email, phone, billing, isGift, shipping: isGift ? shipping : undefined, giftMessage: GIFT_NOTE_AVAILABLE ? giftMessage : '', giftWrap: false, discountCode: appliedCode ?? '', expectedTotalCents: price.totalCents, acceptTerms });
      if (res.ok) {
        const url = res.checkoutUrl;
        saveDiscountCode(null);
        pushEvent(addPaymentInfoEvent(design.product, Math.max(0, unitCents - price.discountCents)), () => window.location.assign(url));
        return;
      }
      setErrors(res.errors ?? {});
      if (res.discount) dropCode(res.message);
      setMessage(res.message);
    });
  };

  // Autofill only for the customer's own details, not for the person who gets the gift.
  const addrFields = (prefix: 'billing' | 'shipping', a: Addr, set: (a: Addr) => void) => {
    const field = (key: Exclude<keyof Addr, 'country'>, label: string, autoComplete: string, extra: { hint?: string; placeholder?: string; maxLength?: number } = {}) => (
      <Field
        id={`${prefix}.${key}`}
        label={label}
        value={a[key]}
        onChange={(v) => set({ ...a, [key]: v })}
        error={errors[`${prefix}.${key}`]}
        autoComplete={prefix === 'billing' ? autoComplete : 'off'}
        {...extra}
      />
    );
    return (
      <>
        <div className="grid items-start gap-x-3 sm:grid-cols-2">
          {field('firstName', 'Voornaam', 'given-name', { maxLength: 50 })}
          {field('lastName', 'Familienaam', 'family-name', { maxLength: 50 })}
        </div>
        {field('street', 'Straat', 'address-line1', { maxLength: 100 })}
        <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-start gap-x-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
          {field('houseNumber', 'Huisnummer', 'off', { maxLength: 10 })}
          {field('addition', 'Bus of toevoeging', 'address-line2', { maxLength: 10, hint: 'Niet verplicht.', placeholder: a.country === 'BE' ? 'bus 3' : 'A of 2-hoog' })}
        </div>
        <div className="grid items-start gap-x-3 sm:grid-cols-[10rem_1fr]">
          {field('postalCode', 'Postcode', 'postal-code')}
          {field('city', 'Gemeente', 'address-level2')}
        </div>
        <div className="fld">
          <label htmlFor={`${prefix}.country`}>Land</label>
          <select id={`${prefix}.country`} value={a.country} onChange={(e) => set({ ...a, country: e.target.value as Country })}>
            <option value="BE">België</option>
            <option value="NL">Nederland</option>
          </select>
        </div>
      </>
    );
  };

  return (
    <section className="band pt-[clamp(28px,4vw,56px)]">
      <div className="wrap">
        <p className="muted text-sm">
          <Link href="/maak" className="inline-flex min-h-11 items-center">
            ← Terug naar je ontwerp
          </Link>
        </p>
        <h1 className="text-[clamp(30px,4vw,48px)]">Bestellen</h1>
        <div className="mt-7 grid items-start gap-[clamp(20px,3vw,48px)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <aside className="grid gap-4 lg:sticky lg:top-[84px]">
            <div className="grid place-items-center rounded-2xl bg-muur p-6">
              <div className="w-[min(100%,320px)]">
                <Poster config={design.config} format={design.product.format} frame={design.product.frame} label="Je poster" />
              </div>
            </div>
            <div className="blk" data-testid="overzicht">
              <h2 className="mb-3 text-lg">Overzicht</h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
                <dt className="muted">Ontwerp</dt>
                <dd className="m-0 text-right">{designSummary(design.config, STYLE_INFO[design.config.options.style].label)}</dd>
                <dt className="muted">Formaat</dt>
                <dd className="m-0 text-right">{FORMATS[design.product.format].label}</dd>
                <dt className="muted">Lijst</dt>
                <dd className="m-0 text-right">{FRAME_LABELS[design.product.frame]}</dd>
                <dt className="muted">Papier</dt>
                <dd className="m-0 text-right">{PAPERS[design.product.paper].label}</dd>
              </dl>
              <hr className="my-3 border-rule" />
              {price.lines.map((l) => (
                <div key={l.label} className="flex justify-between gap-4 text-[15px]">
                  <span>{l.label}</span>
                  <span className="tabular-nums">{formatEuro(l.cents)}</span>
                </div>
              ))}
              <div className="flex justify-between gap-4 text-[15px]">
                <span>Verzending naar {country === 'BE' ? 'België' : 'Nederland'}</span>
                <span>{price.shippingCents ? formatEuro(price.shippingCents) : 'inbegrepen'}</span>
              </div>
              {applied && (
                <div className="flex justify-between gap-4 text-[15px] font-semibold" data-testid="korting">
                  <span>
                    {giftCard ? 'Cadeaubon' : 'Kortingscode'} {applied.code}
                  </span>
                  <span className="whitespace-nowrap tabular-nums">{formatEuro(-(giftCard ? price.giftCardCents : price.discountCents))}</span>
                </div>
              )}
              <div className="mt-2 flex justify-between gap-4 font-titel text-xl font-bold">
                <span>{giftCard ? 'Nog te betalen' : 'Totaal'}</span>
                <span data-testid="totaal">{formatEuro(price.totalCents)}</span>
              </div>
              {giftCard && (
                <p className="mb-0 mt-2 text-[15px]" data-testid="restsaldo">
                  Na deze bestelling staat er nog {formatEuro(giftCard.balanceCents - price.giftCardCents)} op je cadeaubon, geldig tot en met{' '}
                  {formatDay(giftCard.expiresOn)}.
                </p>
              )}
              {delivery && (
                <p className="mb-0 mt-3 text-[15px] font-semibold" role="status" data-testid="levertijd">
                  {delivery}
                </p>
              )}
              <p className="muted mb-0 mt-1 text-[13px]">Incl. btw. Voorlopige prijzen.</p>
            </div>
          </aside>

          <form onSubmit={submit} noValidate className="grid gap-3.5">
            <div className="blk">
              <h2 className="mb-3.5 text-lg">Je gegevens</h2>
              <Field id="email" label="E-mailadres" type="email" value={email} onChange={setEmail} error={errors.email} autoComplete="email" hint="Hierheen sturen we je bevestiging en de track-en-trace." />
              <Field id="phone" label="Telefoon (optioneel)" type="tel" value={phone} onChange={setPhone} error={errors.phone} autoComplete="tel" hint="Alleen voor de vervoerder, als er iets misloopt met de levering." />
              {addrFields('billing', billing, setBilling)}
            </div>

            <div className="blk">
              <h2 className="mb-2 text-lg">Cadeau</h2>
              <label className="tog">
                <input type="checkbox" checked={isGift} onChange={(e) => setIsGift(e.target.checked)} />
                Dit is een cadeau ({GIFT_NOTE_AVAILABLE ? 'ander leveradres, boodschap' : 'ander leveradres'})
              </label>
              {isGift && (
                <div className="mt-3 grid gap-1">
                  <p className="muted text-sm">We versturen naar de ontvanger, zonder prijs in het pakket.</p>
                  <h3 className="mb-2 text-base">Naam en adres van de ontvanger</h3>
                  {addrFields('shipping', shipping, setShipping)}
                  {GIFT_NOTE_AVAILABLE && (
                    <div className="fld">
                      <label htmlFor="giftMessage">Boodschap op het kaartje (optioneel)</label>
                      <textarea id="giftMessage" maxLength={200} value={giftMessage} onChange={(e) => setGiftMessage(e.target.value)} className="min-h-20" />
                      <small>{giftMessage.length}/200</small>
                    </div>
                  )}
                  {/* Gift wrap stays hidden until it has a price in lib/pricing.ts and can be ordered (docs/lancering.md). */}
                </div>
              )}
            </div>

            <div className="blk">
              <h2 className="mb-3.5 text-lg">Kortingscode of cadeaubon</h2>
              {appliedCode ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p role="status" className="m-0">
                    <strong>{appliedCode}</strong> is toegepast.
                  </p>
                  <button
                    type="button"
                    className="btn btn-sm btn-alt"
                    onClick={() => {
                      setCode('');
                      dropCode(null);
                    }}
                  >
                    Code verwijderen
                  </button>
                </div>
              ) : (
                <div className="fld m-0">
                  <label htmlFor="discountCode">Kortingscode of cadeaubon (als je er een hebt)</label>
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <input
                      id="discountCode"
                      value={code}
                      maxLength={60}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      aria-invalid={!!codeError || undefined}
                      aria-describedby={codeError ? 'discountCode-err' : undefined}
                      onChange={(e) => {
                        setCode(e.target.value);
                        setCodeError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault(); // apply the code, do not order
                        if (code.trim()) startCode(async () => void (await applyCode(code, design.product.frame)));
                      }}
                    />
                    <button type="button" className="btn btn-sm btn-alt" disabled={checkingCode || !code.trim()} onClick={() => startCode(async () => void (await applyCode(code, design.product.frame)))}>
                      Toepassen
                    </button>
                  </div>
                  {codeError && (
                    <small id="discountCode-err" role="alert" className="err">
                      {codeError}
                    </small>
                  )}
                </div>
              )}
            </div>

            <div className="blk">
              <label className="tog items-start">
                <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} aria-invalid={!!errors.acceptTerms || undefined} className="mt-1" />
                <span>
                  Ik ga akkoord met de <Link href="/voorwaarden" target="_blank">algemene voorwaarden</Link> en begrijp dat mijn poster speciaal voor mij gemaakt wordt,
                  zodat de bedenktijd van 14 dagen niet geldt. Bij een printfout of beschadiging krijg ik gratis een nieuwe poster.
                </span>
              </label>
              {errors.acceptTerms && <p className="err mt-1">{errors.acceptTerms}</p>}
              <p className="muted mt-3 text-sm">
                We gebruiken je gegevens alleen om je bestelling te maken en te versturen. Zie het <Link href="/privacy">privacybeleid</Link>.
              </p>
              {message && (
                <p role="alert" className="err mt-2 font-semibold">
                  {message}
                </p>
              )}
              <button className="btn mt-2 w-full" type="submit" disabled={pending || checkingCode}>
                {pending ? 'Even geduld…' : price.totalCents === 0 ? 'Bestellen met je cadeaubon' : `Betalen (${formatEuro(price.totalCents)})`}
              </button>
              <p className="muted mt-2 text-center text-[13px]">{price.totalCents === 0 ? 'Je cadeaubon dekt het hele bedrag. Je hoeft niets meer te betalen.' : 'Je kiest je betaalmethode op de volgende pagina (Mollie).'}</p>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}

type Period = Pick<DeliveryEstimate, 'from' | 'to'>;

/**
 * The delivery line in the overview: the expected period, the general wording when the quote fails, or null (nothing).
 * Ordering never waits for this.
 */
function useDelivery(query: string | null): string | null {
  const [answer, setAnswer] = useState<{ query: string; estimate: Period | null } | null>(null);
  useEffect(() => {
    if (!query) return;
    const abort = new AbortController();
    // Wait until typing stops.
    const timer = setTimeout(async () => {
      let estimate: Period | null = null;
      try {
        const res = await fetch('/api/levertijd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: query, signal: abort.signal });
        estimate = ((await res.json()) as { estimate?: Period | null }).estimate ?? null;
      } catch {
        /* no estimate: the general wording, or nothing */
      }
      if (!abort.signal.aborted) setAnswer({ query, estimate });
    }, 500);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query]);
  if (!query) return deliveryText(null);
  if (answer?.query !== query) return 'Verwachte levering: even opzoeken…';
  return deliveryText(answer.estimate);
}

function Field({
  id,
  label,
  value,
  onChange,
  error,
  type = 'text',
  autoComplete,
  hint,
  placeholder,
  maxLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  type?: string;
  autoComplete?: string;
  hint?: string;
  placeholder?: string;
  maxLength?: number;
}) {
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <input id={id} type={type} value={value} autoComplete={autoComplete} placeholder={placeholder} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-err` : undefined} />
      {error ? (
        <small id={`${id}-err`} className="err">
          {error}
        </small>
      ) : (
        hint && <small>{hint}</small>
      )}
    </div>
  );
}
