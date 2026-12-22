import type { GiftCard } from '@/db/schema';
import { GIFT_CARD_STATUS_LABELS, giftCardStatus, type GiftCardStatus } from '@/lib/gift-cards/ledger';

const COLOURS: Record<GiftCardStatus, string> = {
  niet_betaald: '#e6e6e6',
  actief: '#d8f0dc',
  op: '#dfe8fb',
  verlopen: '#fbe7d0',
  uitgeschakeld: '#e6e6e6',
};

export function GiftCardPill({ card }: { card: GiftCard }) {
  const s = giftCardStatus(card);
  return (
    <span className="pill" style={{ background: COLOURS[s], color: '#16213a' }} data-status={s}>
      {GIFT_CARD_STATUS_LABELS[s]}
    </span>
  );
}
