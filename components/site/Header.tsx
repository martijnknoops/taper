import Link from 'next/link';
import Image from 'next/image';
import { NavLinks } from './NavLinks';

export function Header() {
  return (
    <header className="sticky top-0 z-10 bg-geel px-[max(5vw,16px,env(safe-area-inset-left))] py-3 text-inkt-vast">
      <div className="wrap flex flex-wrap items-center gap-x-6 gap-y-2">
        <Link href="/" aria-label="Taper, naar de homepage" className="inline-flex items-center">
          <Image src="/logo/taper-logo-op-geel-transparant.svg" alt="Taper" width={211} height={44} priority unoptimized className="h-11 w-auto" />
        </Link>
        <NavLinks />
        <Link href="/maak" className="btn btn-ink btn-sm hidden xl:inline-flex">
          Start je poster
        </Link>
      </div>
    </header>
  );
}
