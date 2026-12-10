'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MAIN_NAV } from './nav';

export function NavLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Hoofdmenu" className="flex w-full flex-wrap items-center gap-x-[22px] gap-y-1 text-[15px] md:ml-auto md:w-auto md:text-base">
      {MAIN_NAV.map((l) => {
        const active = path === l.href || path.startsWith(l.href + '/');
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? 'page' : undefined}
            className={`whitespace-nowrap font-semibold text-inkt-vast no-underline hover:opacity-100 ${active ? 'underline decoration-2 underline-offset-[6px] opacity-100' : 'opacity-75'}`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
