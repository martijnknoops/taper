'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { buyGiftCardAction } from '@/app/actions/gift-cards';
import { GIFT_MESSAGE_MAX, formatDay } from '@/lib/gift-card';
import { formatEuro } from '@/lib/pricing';

/** Order form for a gift card on /cadeau (phase 18). Dates come from the server, so they are always Belgian dates. */
export function GiftCardForm({
  minCents,
  maxCents,
  today,
  lastSendOn,
  expiresOn,
}: {
  minCents: number;
  maxCents: number;
  today: string;
  lastSendOn: string;
  expiresOn: string;
}) {
  const [v, setV] = useState({
    amount: '',
    buyerFirstName: '',
    buyerLastName: '',
    buyerEmail: '',
    recipientFirstName: '',
    recipientLastName: '',
    message: '',
    recipientEmail: '',
    sendOn: today,
  });
  const [sendTo, setSendTo] = useState<'koper' | 'ontvanger'>('koper');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const euros = Number(v.amount.replace(',', '.'));
  const amountCents = v.amount.trim() && Number.isFinite(euros) ? Math.round(euros * 100) : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    start(async () => {
      const res = await buyGiftCardAction({ ...v, amountCents: amountCents ?? 0, sendTo, acceptTerms });
      if (res.ok) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      setErrors(res.errors ?? {});
      setMessage(res.message);
    });
  };

  const field = (
    key: keyof typeof v,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> & { hint?: string } = {},
  ) => {
    const { hint, ...input } = props;
    const error = errors[key === 'amount' ? 'amountCents' : key];
    const id = `bon-${key}`;
    return (
      <div className="fld">
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          value={v[key]}
          onChange={(e) => setV({ ...v, [key]: e.target.value })}
          aria-invalid={!!error || undefined}
          aria-describedby={error || hint ? `${id}-uitleg` : undefined}
          {...input}
        />
        {(error || hint) && (
          <small id={`${id}-uitleg`} className={error ? 'err' : undefined}>
            {error ?? hint}
          </small>
        )}
      </div>
    );
  };

  return (
    <form onSubmit={submit} noValidate data-testid="cadeaubon-formulier">
      {field('amount', 'Bedrag in euro', {
        inputMode: 'numeric',
        autoComplete: 'off',
        maxLength: 8,
        hint: `Hele euro's, van ${formatEuro(minCents)} tot ${formatEuro(maxCents)}.`,
      })}
      <div className="grid items-start gap-x-3 sm:grid-cols-2">
        {field('recipientFirstName', 'Voornaam van de ontvanger', { maxLength: 50, autoComplete: 'off' })}
        {field('recipientLastName', 'Familienaam van de ontvanger', { maxLength: 50, autoComplete: 'off' })}
      </div>
      {field('message', 'Persoonlijke boodschap (optioneel)', {
        maxLength: GIFT_MESSAGE_MAX,
        autoComplete: 'off',
        hint: `Komt op de bon. ${v.message.length}/${GIFT_MESSAGE_MAX}`,
      })}
      <div className="grid items-start gap-x-3 sm:grid-cols-2">
        {field('buyerFirstName', 'Je voornaam', { maxLength: 50, autoComplete: 'given-name' })}
        {field('buyerLastName', 'Je familienaam', { maxLength: 50, autoComplete: 'family-name' })}
      </div>
      {field('buyerEmail', 'Je e-mailadres', { type: 'email', autoComplete: 'email' })}

      <fieldset className="m-0 mb-3 border-0 p-0">
        <legend className="lab">Naar wie mailen we de bon?</legend>
        <label className="tog">
          <input type="radio" name="sendTo" checked={sendTo === 'koper'} onChange={() => setSendTo('koper')} />
          Naar mij, ik geef hem zelf
        </label>
        <label className="tog">
          <input type="radio" name="sendTo" checked={sendTo === 'ontvanger'} onChange={() => setSendTo('ontvanger')} />
          Rechtstreeks naar de ontvanger
        </label>
      </fieldset>
      {sendTo === 'ontvanger' && (
        <div className="grid items-start gap-x-3 sm:grid-cols-2">
          {field('recipientEmail', 'E-mailadres van de ontvanger', { type: 'email', autoComplete: 'off' })}
          {field('sendOn', 'Op welke dag?', {
            type: 'date',
            min: today,
            max: lastSendOn,
            hint: `Tot en met ${formatDay(lastSendOn)}.`,
          })}
        </div>
      )}

      <p className="font-semibold" data-testid="bon-geldig">
        Koop je de bon vandaag, dan is hij geldig tot en met {formatDay(expiresOn)}.
      </p>
      <label className="tog items-start">
        <input
          type="checkbox"
          className="mt-1"
          checked={acceptTerms}
          onChange={(e) => setAcceptTerms(e.target.checked)}
          aria-invalid={!!errors.acceptTerms || undefined}
        />
        <span>
          Ik ga akkoord met de{' '}
          <Link href="/voorwaarden" target="_blank">
            algemene voorwaarden
          </Link>
          .
        </span>
      </label>
      {errors.acceptTerms && <p className="err mt-1">{errors.acceptTerms}</p>}
      {message && (
        <p role="alert" className="err mt-2 font-semibold">
          {message}
        </p>
      )}
      <button className="btn mt-3 w-full" type="submit" disabled={pending}>
        {pending
          ? 'Even geduld…'
          : amountCents
            ? `Cadeaubon betalen (${formatEuro(amountCents)})`
            : 'Cadeaubon betalen'}
      </button>
      <p className="muted mb-0 mt-2 text-[13px]">
        Je kiest je betaalmethode op de volgende pagina (Mollie). We gebruiken de gegevens alleen voor deze bon. Zie het{' '}
        <Link href="/privacy">privacybeleid</Link>.
      </p>
    </form>
  );
}
