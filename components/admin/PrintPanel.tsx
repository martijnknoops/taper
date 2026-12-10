import type { Order, PrintJob } from '@/db/schema';

/** Print file + printer section of the order page. Actions are added in phase 6. */
export function PrintPanel({ order, jobs }: { order: Order; jobs: PrintJob[] }) {
  return (
    <section className="blk" data-testid="drukker">
      <h2 className="mb-2 text-lg">Printbestand en drukker</h2>
      <p className="muted m-0 text-sm">
        Printbestand: {order.printFileKey ? 'aanwezig' : 'nog niet gemaakt'} · aanroepen bij de drukker: {jobs.length}
      </p>
    </section>
  );
}
