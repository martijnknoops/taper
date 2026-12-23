import type { Order, PrintJob } from '@/db/schema';
import { env } from '@/lib/env';
import { asPartner, PARTNER_NAMES, PRINT_FILE_TYPE, printProvider, printProviderFor, printumoBlocked } from '@/lib/integrations/print';
import { isLostOrder } from '@/lib/print/service';
import { isPaidStatus } from '@/lib/orders/status';
import { AdminForm } from './AdminForm';
import { confirmDraftAction, createDraftAction, makePrintFileAction, refreshPrintStatusAction, simulatePrinterAction } from '@/app/beheer/actions';

const fmt = new Intl.DateTimeFormat('nl-BE', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Europe/Brussels' });

/** Print file + printer section of the order page. */
export function PrintPanel({ order, jobs }: { order: Order; jobs: PrintJob[] }) {
  // An order that was already sent belongs to that printer, also when another one is active now.
  const sent = jobs.filter((j) => ['draft', 'confirm'].includes(j.action) && j.externalId).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  const waiting = order.status === 'wacht_op_bevestiging'; // Printumo only
  const provider = !waiting && sent && order.status !== 'printbestand_klaar' ? printProviderFor(asPartner(sent.partner)) : printProvider();
  const { mode, partner } = provider;
  const printumo = partner === 'printumo';
  const paid = isPaidStatus(order.status);
  const production = env().platform.vercelEnv === 'production';
  const canConfirm = !printumo && mode === 'live' && order.status === 'bij_drukker_concept';
  const blocked = printumoBlocked();
  const canPlace = !blocked;
  /** Nothing sent yet: the printer that is active when Martijn confirms gets it. */
  const undecided = waiting || ['betaald', 'printbestand_klaar'].includes(order.status);
  const wrongFile = undecided && !!order.printFileKey && !order.printFileKey.endsWith(`.${PRINT_FILE_TYPE[partner]}`);
  return (
    <section className="blk" data-testid="drukker">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg">Printbestand en drukker</h2>
        <span className="pill">{PARTNER_NAMES[partner]} · {mode === 'mock' ? 'dry-run (nepmodus)' : printumo && !production ? 'sandbox' : mode}</span>
      </div>
      {!paid && <p className="muted mt-2 text-sm">Niet betaald: er kan geen printbestand gemaakt en niets naar de drukker gestuurd worden.</p>}
      {undecided && (
        <p className="mb-0 mt-2 text-[15px]" data-testid="gaat-naar">
          Deze bestelling gaat naar <strong>{PARTNER_NAMES[partner]}</strong>, de drukker die nu actief is.
          {wrongFile && !waiting && ` Het printbestand is nog voor een andere drukker gemaakt: klik eerst op "Printbestand opnieuw maken".`}
        </p>
      )}
      {paid && (
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="m-0 text-[15px]">
              Printbestand:{' '}
              {order.printFileKey ? (
                <>
                  <a href={`/beheer/bestellingen/${order.id}/printbestand`} data-testid="download-pdf">
                    download {order.printFileKey.endsWith('.png') ? 'PNG' : 'PDF'}
                  </a>{' '}
                  <span className="muted text-sm">({order.printFileCreatedAt ? fmt.format(order.printFileCreatedAt) : ''})</span>
                </>
              ) : (
                <span className="muted">nog niet gemaakt</span>
              )}
            </p>
            <AdminForm action={makePrintFileAction} className="mt-2">
              <input type="hidden" name="orderId" value={order.id} />
              <button className="btn btn-sm btn-alt">{order.printFileKey ? 'Printbestand opnieuw maken' : 'Printbestand maken'}</button>
            </AdminForm>
          </div>
          <div className="grid gap-3">
            {order.status === 'printbestand_klaar' && (
              <AdminForm action={createDraftAction}>
                <input type="hidden" name="orderId" value={order.id} />
                <button className="btn btn-sm">{printumo ? 'Klaarzetten voor bevestiging' : 'Conceptorder bij drukker aanmaken'}</button>
                <small className="muted">
                  {printumo
                    ? 'Er gaat nog niets naar Printumo. Dat gebeurt pas als je bevestigt.'
                    : 'Eerst een offerte, dan een concept. Een concept wordt nog niet geprint.'}
                </small>
              </AdminForm>
            )}
            {waiting && (
              <AdminForm action={confirmDraftAction} confirmText="Ik heb het printbestand nagekeken">
                <input type="hidden" name="orderId" value={order.id} />
                <p className="m-0 text-[15px]">
                  Er is nog niets naar Printumo gestuurd. Printumo kent geen concepten: na je bevestiging is de order meteen geplaatst.
                </p>
                <div className="fld m-0">
                  <label htmlFor="nummer">Typ {order.number} om te bevestigen</label>
                  <input id="nummer" name="nummer" autoComplete="off" disabled={!canPlace} />
                </div>
                <button className="btn btn-sm" disabled={!canPlace}>
                  Bevestigen en naar Printumo sturen
                </button>
                <small className="muted">
                  {blocked
                    ? blocked
                    : mode === 'mock'
                      ? 'Dry-run: er wordt niets echt verstuurd.'
                      : production
                        ? 'Dit is een echte printorder en kost geld.'
                        : 'Test met een sandbox-sleutel: er wordt niets gedrukt.'}
                </small>
              </AdminForm>
            )}
            {order.status === 'bij_drukker_concept' && printumo && <small className="muted">Bij Printumo is er niets om te bevestigen. Haal hieronder de status op.</small>}
            {order.status === 'bij_drukker_concept' && !printumo && (
              <AdminForm action={confirmDraftAction} confirmText="Ik heb het concept bij de drukker nagekeken">
                <input type="hidden" name="orderId" value={order.id} />
                <div className="fld m-0">
                  <label htmlFor="nummer">Typ {order.number} om te bevestigen</label>
                  <input id="nummer" name="nummer" autoComplete="off" disabled={!canConfirm} />
                </div>
                <button className="btn btn-sm" disabled={!canConfirm}>
                  Conceptorder bevestigen (echte printorder)
                </button>
                {!canConfirm && <small className="muted">Bevestigen kan alleen met PRINT_MODE=live en een Gelato-sleutel. Dit kost geld.</small>}
              </AdminForm>
            )}
            {!waiting && jobs.some((j) => j.externalId || isLostOrder(j)) && (
              <AdminForm action={refreshPrintStatusAction}>
                <input type="hidden" name="orderId" value={order.id} />
                <button className="btn btn-sm btn-alt">Status ophalen bij drukker</button>
              </AdminForm>
            )}
            {mode === 'mock' && ['bij_drukker_concept', 'in_productie', 'verzonden'].includes(order.status) && (
              <AdminForm action={simulatePrinterAction}>
                <input type="hidden" name="orderId" value={order.id} />
                <div className="fld m-0">
                  <label htmlFor="raw">Simuleer melding van de drukker (alleen nepmodus)</label>
                  <select id="raw" name="raw" defaultValue="shipped">
                    <option value="in_production">in productie</option>
                    <option value="shipped">verzonden</option>
                    <option value="delivered">geleverd</option>
                    <option value="failed">mislukt</option>
                  </select>
                </div>
                <button className="btn btn-sm btn-alt">Simuleer</button>
              </AdminForm>
            )}
          </div>
        </div>
      )}
      {jobs.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 text-base">Aanroepen ({jobs.length})</h3>
          <ol className="m-0 grid list-none gap-2 p-0" data-testid="print-jobs">
            {jobs.map((j) => (
              <li key={j.id} className="rounded-lg border border-rule p-2 text-[14px]">
                <details>
                  <summary className="cursor-pointer">
                    {fmt.format(j.createdAt)} · {PARTNER_NAMES[asPartner(j.partner)]} · <b>{j.action}</b> · {j.mode} · {j.status}
                    {j.externalId ? ` · ${j.externalId}` : ''}
                    {j.error ? <span className="err"> · {j.error}</span> : null}
                  </summary>
                  <div className="mt-2 grid gap-2 md:grid-cols-2">
                    <pre className="overflow-x-auto rounded bg-muur p-2 text-[12px]">{JSON.stringify(j.request, null, 2)}</pre>
                    <pre className="overflow-x-auto rounded bg-muur p-2 text-[12px]">{JSON.stringify(j.response, null, 2)}</pre>
                  </div>
                </details>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
