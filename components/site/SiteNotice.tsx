import Link from 'next/link';
import type { NoticeSetting } from '@/lib/settings/schema';

/** Notice set in /beheer/instellingen, shown below the test banner on all public pages. Plain text, never HTML. */
export function SiteNotice({ notice }: { notice: NoticeSetting }) {
  if (!notice.enabled || !notice.text) return null;
  const external = notice.link.startsWith('https://');
  return (
    <div role="status" data-testid="melding" className="bg-geel px-4 py-[7px] text-center text-sm font-semibold text-inkt-vast">
      {notice.text}
      {notice.link &&
        (external ? (
          <>
            {' '}
            <a href={notice.link} rel="noopener noreferrer" className="text-inkt-vast underline">
              Meer info
            </a>
          </>
        ) : (
          <>
            {' '}
            <Link href={notice.link} className="text-inkt-vast underline">
              Meer info
            </Link>
          </>
        ))}
    </div>
  );
}

/** Shown on the editor, the checkout and the order page while the order stop is on. */
export function OrderStopNotice({ message }: { message: string }) {
  return (
    <div role="alert" data-testid="bestelstop" className="blk border-l-4 border-l-geel">
      <p className="m-0 font-semibold">{message}</p>
    </div>
  );
}
