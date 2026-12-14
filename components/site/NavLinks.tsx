'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef, useState } from 'react';
import { MAIN_NAV } from './nav';

/**
 * Main menu. From 1024 px (lg) the links sit in the header; below that a "Menu" button opens them as a list, so every
 * link is a 44 px touch target without making the sticky header tall on a phone (phase 12).
 * The menu closes on navigation (it is tied to the path it was opened on) and with Escape.
 */
export function NavLinks() {
  const path = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="btn btn-ink btn-sm ml-auto lg:hidden"
        aria-expanded={open}
        aria-controls="hoofdmenu"
        onClick={() => setOpenOn(open ? null : path)}
      >
        {open ? 'Sluit menu' : 'Menu'}
      </button>
      <nav
        id="hoofdmenu"
        aria-label="Hoofdmenu"
        className={`${open ? 'flex' : 'hidden'} w-full flex-col pb-2 text-base lg:ml-auto lg:flex lg:w-auto lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-[22px] lg:pb-0`}
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || !open) return;
          setOpenOn(null);
          button.current?.focus();
        }}
      >
        {MAIN_NAV.map((l) => {
          const active = path === l.href || path.startsWith(l.href + '/');
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex min-h-11 items-center whitespace-nowrap border-t border-inkt-vast/15 font-semibold text-inkt-vast no-underline hover:opacity-100 lg:border-0 ${active ? 'underline decoration-2 underline-offset-[6px] opacity-100' : 'opacity-75'}`}
            >
              {l.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
