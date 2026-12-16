import { shortFactsText } from '@/lib/structured-data';

/**
 * A short, factual paragraph that answers the basic questions directly (what, for whom, sizes, price, delivery),
 * so search engines and AI assistants can quote it (phase 13). Prices come from lib/pricing.ts. The delivery time
 * appears by itself once GENERAL_DELIVERY is filled in (lib/delivery.ts).
 */
export function ShortFacts({ className = '' }: { className?: string }) {
  return (
    <p className={`muted ${className}`} data-testid="kort">
      {shortFactsText()}
    </p>
  );
}
