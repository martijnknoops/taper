import type { Metadata } from 'next';
import { CheckoutForm } from '@/components/checkout/CheckoutForm';

export const metadata: Metadata = { title: 'Bestellen', robots: { index: false } };

export default function BestellenPage() {
  return <CheckoutForm />;
}
