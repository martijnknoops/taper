import { shortFactsParagraphs } from '@/lib/structured-data';

/**
 * Short, factual paragraphs that answer the basic questions directly (what, for whom, sizes, price, delivery),
 * so search engines and AI assistants can quote them (phase 13). Prices come from lib/pricing.ts, the delivery time
 * from GENERAL_DELIVERY (lib/delivery.ts).
 */
export function ShortFacts({ className = '' }: { className?: string }) {
  return (
    <div className={`muted grid gap-2 ${className}`} data-testid="kort">
      {shortFactsParagraphs().map((p) => (
        <p key={p} className="m-0">
          {p}
        </p>
      ))}
    </div>
  );
}
