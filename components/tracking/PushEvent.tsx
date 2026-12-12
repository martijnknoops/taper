'use client';

import { useEffect } from 'react';
import { pushEvent } from '@/lib/tracking/client';
import type { TrackingEvent } from '@/lib/tracking/datalayer';

/** Pushes one dataLayer event when it is rendered (e.g. purchase on the thank-you page). */
export function PushEvent({ event }: { event: TrackingEvent }) {
  useEffect(() => {
    pushEvent(event);
  }, [event]);
  return null;
}
