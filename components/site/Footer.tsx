import Link from 'next/link';
import Image from 'next/image';
import type { Cmp } from '@/lib/env';
import { SLOGAN } from '@/lib/site';
import { CookieSettingsLink } from './CookieSettingsLink';
import { FOOTER_GROUPS } from './nav';
import { SocialLinks } from './SocialLinks';

const LINK = 'inline-flex min-h-11 items-center text-[#c3c9d4] no-underline hover:text-white lg:min-h-0';

/** `cmp`: only set when GTM (and with it the cookie banner) is on; then the "Cookie-instellingen" link is shown. */
export function Footer({ cmp = null }: { cmp?: Cmp | null }) {
  return (
    <footer className="band bg-inkt-vast pb-[max(clamp(40px,6vw,96px),env(safe-area-inset-bottom))] text-[15px] text-[#eef0f4]">
      <div className="wrap grid gap-8 sm:grid-cols-2 md:grid-cols-[1.2fr_1fr_1fr_1fr]">
        <div className="sm:col-span-2 md:col-span-1">
          <Link href="/" aria-label="Taper, naar de homepage" className="inline-flex">
            <Image src="/logo/taper-logo-op-donker-transparant.svg" alt="Taper" width={230} height={48} unoptimized className="h-12 w-auto" />
          </Link>
          <p className="mt-3 text-[#c3c9d4]">{SLOGAN} Route-posters voor wandelaars, lopers, fietsers en zwemmers.</p>
          <SocialLinks />
        </div>
        {FOOTER_GROUPS.map((g) => (
          <nav key={g.title} aria-label={g.title} className="grid content-start lg:gap-2">
            <h2 className="mb-1 font-sans text-[13px] font-semibold uppercase tracking-[0.12em] text-white">{g.title}</h2>
            {g.links.map((l) => (
              <Link key={l.href} className={LINK} href={l.href}>
                {l.label}
              </Link>
            ))}
            {g.title === 'Taper' && cmp && (
              <CookieSettingsLink cmp={cmp} className={`${LINK} cursor-pointer border-0 bg-transparent p-0 text-left text-[15px]`} />
            )}
          </nav>
        ))}
      </div>
    </footer>
  );
}
