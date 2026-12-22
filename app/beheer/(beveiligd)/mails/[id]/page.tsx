import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin/auth';
import { getEmail } from '@/lib/admin/queries';

export const metadata: Metadata = { title: 'Beheer: mail', robots: { index: false } };

export default async function MailPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const m = await getEmail(id);
  if (!m) notFound();
  return (
    <div className="mx-auto max-w-[1000px]">
      <p className="muted text-sm">
        <Link href="/beheer/mails">← Alle mails</Link>
      </p>
      <h1 className="text-[28px]">{m.subject}</h1>
      <p className="muted">
        Aan {m.recipient} · {m.type} · {m.status}
      </p>
      {m.type === 'cadeaubon' && m.giftCardId && (
        <p>
          Bijlage:{' '}
          <a href={`/beheer/cadeaubonnen/${m.giftCardId}/pdf`} target="_blank">
            cadeaubon-taper.pdf
          </a>
        </p>
      )}
      {m.previewHtml ? (
        <>
          {/* sandbox without permissions: no scripts, no navigation from the mail content */}
          <iframe title="Voorbeeld van de mail" sandbox="" srcDoc={m.previewHtml} className="mt-4 h-[720px] w-full rounded-xl border border-rule bg-white" />
          <h2 className="mt-6 text-lg">Platte tekst</h2>
          <pre className="blk mt-2 whitespace-pre-wrap text-[13px]" data-testid="platte-tekst">
            {m.previewText}
          </pre>
        </>
      ) : (
        <p>Geen voorbeeld bewaard (alleen in nepmodus).</p>
      )}
    </div>
  );
}
