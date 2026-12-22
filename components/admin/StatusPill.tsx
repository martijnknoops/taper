import { STATUS_LABELS, type OrderStatus } from '@/lib/orders/status';

const COLOURS: Partial<Record<OrderStatus, string>> = {
  betaald: '#d8f0dc',
  printbestand_klaar: '#d8f0dc',
  wacht_op_bevestiging: '#ffe9a8',
  bij_drukker_concept: '#dfe8fb',
  in_productie: '#dfe8fb',
  verzonden: '#e4dcf7',
  geleverd: '#e4dcf7',
  betaling_mislukt: '#fbdcdc',
  verlopen: '#fbe7d0',
  drukker_onzeker: '#ffd400',
  geannuleerd: '#e6e6e6',
  terugbetaald: '#e6e6e6',
};

export function StatusPill({ status }: { status: OrderStatus }) {
  return (
    <span className="pill" style={{ background: COLOURS[status], color: '#16213a' }} data-status={status}>
      {STATUS_LABELS[status]}
    </span>
  );
}
