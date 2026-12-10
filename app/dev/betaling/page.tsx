import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { env } from '@/lib/env';
import { getMockPaymentRow, setMockPaymentStatus } from '@/lib/integrations/payments/mock';

export const metadata: Metadata = { title: 'Nep-betaalpagina', robots: { index: false } };
export const dynamic = 'force-dynamic';

/**
 * Fake Mollie checkout. Only exists while payments run in mock mode (no Mollie key).
 * Like the real Mollie: sets the payment status, calls our webhook with only the id, then sends the customer back.
 */
async function decide(form: FormData) {
  'use server';
  if (env().modes.payments !== 'mock') notFound();
  const id = String(form.get('id') ?? '');
  const choice = String(form.get('keuze') ?? '');
  const row = await getMockPaymentRow(id);
  if (!row) notFound();
  if (choice === 'paid' || choice === 'failed' || choice === 'expired' || choice === 'canceled') {
    await setMockPaymentStatus(id, choice);
    if (row.webhookUrl) {
      try {
        await fetch(row.webhookUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ id }) });
      } catch (e) {
        console.error('[nep-mollie] webhook niet bereikbaar', e instanceof Error ? e.message : e);
      }
    }
  }
  redirect(row.redirectUrl);
}

export default async function NepBetaling({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  if (env().modes.payments !== 'mock') notFound();
  const { id } = await searchParams;
  const row = id ? await getMockPaymentRow(id) : null;
  if (!row) notFound();
  return (
    <section className="band">
      <div className="wrap max-w-[560px]">
        <p className="concept-mark mb-6">Nepmodus: dit is niet Mollie. Er wordt niets betaald. Kies wat er moet gebeuren.</p>
        <h1 className="text-[clamp(28px,4vw,40px)]">Nep-betaalpagina</h1>
        <p className="mt-4">
          {row.description}
          <br />
          Bedrag: <strong>€ {row.amountValue.replace('.', ',')}</strong> · status nu: {row.status}
        </p>
        <form action={decide} className="mt-6 flex flex-wrap gap-3">
          <input type="hidden" name="id" value={row.id} />
          <button className="btn" name="keuze" value="paid">
            Betaald
          </button>
          <button className="btn btn-alt" name="keuze" value="failed">
            Mislukt
          </button>
          <button className="btn btn-alt" name="keuze" value="expired">
            Verlopen
          </button>
          <button className="btn btn-alt" name="keuze" value="canceled">
            Geannuleerd
          </button>
          <button className="btn btn-alt" name="keuze" value="terug">
            Terug zonder te kiezen
          </button>
        </form>
      </div>
    </section>
  );
}
