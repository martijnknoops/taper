import { isEtalage } from '@/lib/site-mode';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { confirm, findByConfirmToken } from '@/lib/waitlist/service';
import { PushEvent } from '@/components/tracking/PushEvent';
import { signUpEvent } from '@/lib/tracking/datalayer';

export const metadata: Metadata = { title: 'Inschrijving bevestigen', robots: { index: false } };

/**
 * Confirmation needs an explicit click on a button (POST). Opening the link alone does nothing,
 * so mail scanners that prefetch links cannot confirm on someone's behalf.
 */
async function confirmAction(form: FormData) {
  'use server';
  const token = String(form.get('token') ?? '');
  const result = await confirm(token);
  redirect(`/wachtlijst/bevestig?resultaat=${result}`);
}

export default async function BevestigPage({ searchParams }: { searchParams: Promise<{ token?: string; resultaat?: string }> }) {
  if (isEtalage()) notFound();
  const { token, resultaat } = await searchParams;
  if (resultaat === 'bevestigd' || resultaat === 'al_bevestigd')
    return (
      <Box title="Je staat op de lijst">
        <p>Bedankt. Je hoort het als eerste als er nieuws is over de Zone 2-collectie en de sokken-drop.</p>
        {resultaat === 'bevestigd' && <PushEvent event={signUpEvent()} />}
        <Link className="btn" href="/">
          Naar de homepage
        </Link>
      </Box>
    );
  const row = token ? await findByConfirmToken(token) : null;
  if (!row || row.unsubscribedAt || resultaat === 'ongeldig')
    return (
      <Box title="Deze link werkt niet (meer)">
        <p>Misschien is hij al gebruikt of vervangen door een nieuwere mail. Je kan je gewoon opnieuw inschrijven.</p>
        <Link className="btn" href="/zone-2#wachtlijst">
          Opnieuw inschrijven
        </Link>
      </Box>
    );
  return (
    <Box title="Bevestig je inschrijving">
      <p>
        Je schrijft <strong>{row.email}</strong> in voor nieuws over de Zone 2-collectie en de eerste sokken-drop. Hooguit één mail per maand,
        afmelden kan altijd.
      </p>
      <form action={confirmAction}>
        <input type="hidden" name="token" value={token} />
        <button className="btn" type="submit">
          Ja, schrijf me in
        </button>
      </form>
    </Box>
  );
}

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="band">
      <div className="wrap max-w-[640px]">
        <h1 className="mb-5 text-[clamp(30px,4vw,44px)]">{title}</h1>
        {children}
      </div>
    </section>
  );
}
