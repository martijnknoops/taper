import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/admin/auth';
import { AdminForm } from '@/components/admin/AdminForm';
import { CopyButton } from '@/components/admin/CopyButton';
import { DiscountRuleFields } from '@/components/admin/DiscountRuleFields';
import { createDiscountCodeAction, disableDiscountCodeAction } from '@/app/beheer/actions';
import { MIN_PAYMENT_CENTS, describeRule } from '@/lib/discount';
import { CODE_STATUS_LABELS, brusselsDate, codeStatus, listCodes, type CodeStatus } from '@/lib/orders/discount';
import { formatEuro } from '@/lib/pricing';

export const metadata: Metadata = { title: 'Beheer: kortingscodes', robots: { index: false } };

const COLOURS: Record<CodeStatus, string> = { ongebruikt: '#d8f0dc', in_gebruik: '#ffd400', gebruikt: '#dfe8fb', verlopen: '#fbe7d0', uitgeschakeld: '#e6e6e6' };

export default async function DiscountCodesPage() {
  await requireAdmin();
  const rows = await listCodes();
  const fmt = new Intl.DateTimeFormat('nl-BE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Brussels' });
  const day = new Intl.DateTimeFormat('nl-BE', { dateStyle: 'short', timeZone: 'UTC' });

  return (
    <div className="mx-auto grid max-w-[1300px] gap-5">
      <div>
        <h1 className="text-[32px]">Kortingscodes</h1>
        <p className="muted mb-0 mt-2 max-w-[75ch]">
          Een code is persoonlijk, geldt voor één poster en werkt één keer. Per code kies je de korting en of ze geldt met of zonder lijst. Bij een
          bedrag af blijft er altijd minstens {formatEuro(MIN_PAYMENT_CENTS)} te betalen. Mislukt de betaling, dan komt de code weer vrij.
        </p>
      </div>

      <section className="blk max-w-[640px]">
        <h2 className="mb-3 text-lg">Nieuwe code</h2>
        <AdminForm action={createDiscountCodeAction}>
          <div className="grid items-start gap-3 sm:grid-cols-2">
            <div className="fld m-0">
              <label htmlFor="label">Naam van de tester</label>
              <input id="label" name="label" required maxLength={60} autoComplete="off" />
              <small>Alleen zichtbaar in het beheer. De voornaam volstaat.</small>
            </div>
            <div className="fld m-0">
              <label htmlFor="expiresOn">Geldig tot en met</label>
              <input id="expiresOn" name="expiresOn" type="date" required min={brusselsDate()} />
            </div>
            <DiscountRuleFields />
          </div>
          <button className="btn btn-sm w-fit">Code aanmaken</button>
        </AdminForm>
      </section>

      <div className="overflow-x-auto">
        <table className="tbl" data-testid="kortingscodes">
          <thead>
            <tr>
              <th>Code</th>
              <th>Tester</th>
              <th>Status</th>
              <th>Geldig tot en met</th>
              <th>Aangemaakt op</th>
              <th>Gebruikt op</th>
              <th>Bestelling</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ code: c, orderNumber }) => {
              const s = codeStatus(c);
              return (
                <tr key={c.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <span className="whitespace-nowrap font-mono">{c.code}</span>
                      <CopyButton text={c.code} label={`Kopieer ${c.code}`} />
                    </div>
                    <div className="muted whitespace-nowrap text-sm">{describeRule(c)}</div>
                  </td>
                  <td>{c.label}</td>
                  <td>
                    <span className="pill" style={{ background: COLOURS[s], color: '#16213a' }} data-status={s}>
                      {CODE_STATUS_LABELS[s]}
                    </span>
                  </td>
                  <td className="whitespace-nowrap">{day.format(new Date(`${c.expiresOn}T00:00:00Z`))}</td>
                  <td className="whitespace-nowrap">{fmt.format(c.createdAt)}</td>
                  <td className="whitespace-nowrap">{c.usedAt ? fmt.format(c.usedAt) : ''}</td>
                  <td className="whitespace-nowrap">{c.orderId && orderNumber && <Link href={`/beheer/bestellingen/${c.orderId}`}>{orderNumber}</Link>}</td>
                  <td>
                    {!c.usedAt && !c.disabledAt && (
                      <AdminForm action={disableDiscountCodeAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <button className="btn btn-sm btn-alt" aria-label={`Schakel ${c.code} uit`}>
                          Uitschakelen
                        </button>
                      </AdminForm>
                    )}
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={8} className="muted">
                  Nog geen kortingscodes.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="muted m-0 max-w-[75ch] text-sm">
        Staat een code lang op &ldquo;In gebruik&rdquo;? Dan loopt er nog een betaling. Annuleer de bestelling in het beheer om de code meteen vrij te geven.
        Een code die je uitschakelt terwijl er een betaling loopt, geldt nog voor die ene betaling.
      </p>
    </div>
  );
}
