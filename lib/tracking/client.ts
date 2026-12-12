'use client';

import { containsPersonalData, type TrackingEvent } from './datalayer';

/**
 * Pushes an event to the GTM dataLayer. Does nothing when GTM is not on the page (window.dataLayer is only created by
 * the consent/GTM snippet in components/site/Tracking.tsx). Consent is handled by Consent Mode in GTM, not here.
 * Docs: https://developers.google.com/analytics/devguides/collection/ga4/ecommerce?client_type=gtm
 */
type DataLayer = Record<string, unknown>[];

function dataLayer(): DataLayer | null {
  const w = window as unknown as { dataLayer?: DataLayer };
  return Array.isArray(w.dataLayer) ? w.dataLayer : null;
}

/** True when this exact one-time event is already in the dataLayer of this page (browser-side guard). */
function alreadyPushed(dl: DataLayer, e: TrackingEvent): boolean {
  if (e.event !== 'purchase' && e.event !== 'sign_up' && e.event !== 'generate_lead') return false;
  return dl.some((x) => {
    if (x.event !== e.event) return false;
    if (e.event !== 'purchase') return true;
    const id = (x.ecommerce as { transaction_id?: string } | undefined)?.transaction_id;
    return id === ('ecommerce' in e ? e.ecommerce.transaction_id : undefined);
  });
}

export function pushEvent(e: TrackingEvent, then?: () => void): void {
  const dl = dataLayer();
  if (!dl || alreadyPushed(dl, e) || containsPersonalData(e)) {
    then?.();
    return;
  }
  if ('ecommerce' in e) dl.push({ ecommerce: null }); // clear the previous ecommerce object (GA4 + GTM recommendation)
  if (!then) {
    dl.push({ ...e });
    return;
  }
  // Before leaving the page: wait for GTM (eventCallback), but never longer than 800 ms.
  let done = false;
  const go = () => {
    if (!done) {
      done = true;
      then();
    }
  };
  dl.push({ ...e, eventCallback: go, eventTimeout: 800 });
  setTimeout(go, 900);
}
