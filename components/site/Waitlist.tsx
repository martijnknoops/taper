import type { ComponentProps } from 'react';
import { isEtalage } from '@/lib/site-mode';
import { WaitlistForm } from './WaitlistForm';

/** The waiting list form, or in the showcase (SITE_MODE=etalage) a short text instead: nothing is collected there. */
export function Waitlist(props: ComponentProps<typeof WaitlistForm>) {
  if (!isEtalage()) return <WaitlistForm {...props} />;
  const { compact = false, dark = false, title = 'Blijf op de hoogte' } = props;
  return (
    <div data-testid={`wachtlijst-${props.source}`}>
      {!compact && <h3 className="mb-2 text-[26px]">{title}</h3>}
      <p className={`mt-2 text-[15px] font-semibold ${dark ? 'text-white' : ''}`} data-testid="wachtlijst-binnenkort">
        De wachtlijst opent binnenkort.
      </p>
    </div>
  );
}
