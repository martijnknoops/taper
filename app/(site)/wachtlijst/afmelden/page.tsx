import { isEtalage } from '@/lib/site-mode';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { unsubscribe } from '@/lib/waitlist/service';

export const metadata: Metadata = { title: 'Afmelden', robots: { index: false } };

async function unsubscribeAction(form: FormData) {
  'use server';
  const result = await unsubscribe(String(form.get('token') ?? ''));
  redirect(`/wachtlijst/afmelden?resultaat=${result}`);
}

export default async function AfmeldenPage({ searchParams }: { searchParams: Promise<{ token?: string; resultaat?: string }> }) {
  if (isEtalage()) notFound();
  const { token, resultaat } = await searchParams;
  return (
    <section className="band">
      <div className="wrap max-w-[640px]">
        {resultaat === 'afgemeld' ? (
          <>
            <h1 className="mb-5 text-[clamp(30px,4vw,44px)]">Je bent afgemeld</h1>
            <p>Je krijgt geen mails meer van de wachtlijst. Bedankt voor je interesse.</p>
            <Link className="btn btn-alt" href="/">
              Naar de homepage
            </Link>
          </>
        ) : resultaat === 'ongeldig' || !token ? (
          <>
            <h1 className="mb-5 text-[clamp(30px,4vw,44px)]">Deze link werkt niet</h1>
            <p>Gebruik de afmeldlink uit de meest recente mail, of mail naar info@taper.be.</p>
          </>
        ) : (
          <>
            <h1 className="mb-5 text-[clamp(30px,4vw,44px)]">Afmelden voor de wachtlijst</h1>
            <form action={unsubscribeAction}>
              <input type="hidden" name="token" value={token} />
              <button className="btn" type="submit">
                Afmelden
              </button>
            </form>
          </>
        )}
      </div>
    </section>
  );
}
