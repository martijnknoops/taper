import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { env } from '@/lib/env';
import { getMockPaymentRow } from '@/lib/integrations/payments/mock';

export const metadata: Metadata = { title: 'Nep-betaalpagina', robots: { index: false } };
export const dynamic = 'force-dynamic';

/**
 * Fake Mollie checkout. Only exists while payments run in mock mode (no Mollie key), locally or on a Vercel preview;
 * never on a Vercel production deployment (env().mockCheckoutAllowed).
 * The choice is posted to ./kies (route handler), which answers with a redirect like the real Mollie.
 */
export default async function NepBetaling({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  if (!env().mockCheckoutAllowed) notFound();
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
        <form action="/dev/betaling/kies" method="post" className="mt-6 flex flex-wrap gap-3">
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
