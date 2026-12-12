import type { Metadata } from 'next';
import { CheckoutForm } from '@/components/checkout/CheckoutForm';
import { OrderStopNotice } from '@/components/site/SiteNotice';
import { publicSettings } from '@/lib/settings/public';
import { orderStopMessage } from '@/lib/settings/schema';
import { notFound } from 'next/navigation';
import { isEtalage } from '@/lib/site-mode';

export const metadata: Metadata = { title: 'Bestellen', robots: { index: false } };

export default async function BestellenPage() {
  if (isEtalage()) notFound();
  const { bestelstop } = await publicSettings();
  if (bestelstop.enabled)
    return (
      <section className="band">
        <div className="wrap max-w-[640px]">
          <h1 className="mb-5 text-[clamp(30px,4vw,44px)]">Bestellen kan even niet</h1>
          <OrderStopNotice message={orderStopMessage(bestelstop)} />
          <p className="mt-4">Je ontwerp blijft bewaard in dit tabblad zolang je het openhoudt.</p>
        </div>
      </section>
    );
  return <CheckoutForm />;
}
