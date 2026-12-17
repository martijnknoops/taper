import Link from 'next/link';
import Image from 'next/image';
import { requireAdmin } from '@/lib/admin/auth';
import { logoutAction } from '@/app/beheer/actions';

export const dynamic = 'force-dynamic';

const NAV = [
  ['/beheer/bestellingen', 'Bestellingen'],
  ['/beheer/kortingscodes', 'Kortingscodes'],
  ['/beheer/cadeaubonnen', 'Cadeaubonnen'],
  ['/beheer/mails', 'Uitgaande mails'],
  ['/beheer/contact', 'Contactaanvragen'],
  ['/beheer/drukker', 'Drukker: productcodes'],
  ['/beheer/instellingen', 'Instellingen'],
  ['/beheer/systeem', 'Systeem'],
] as const;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const email = await requireAdmin();
  return (
    <>
      <header className="bg-inkt-vast px-[max(3vw,16px)] py-3 text-white">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Link href="/beheer/bestellingen" className="inline-flex items-center gap-2 no-underline">
            <Image src="/logo/taper-icoon-geel.svg" alt="" width={32} height={32} unoptimized />
            <b className="font-titel tracking-wider">BEHEER</b>
          </Link>
          <nav aria-label="Beheer" className="flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
            {NAV.map(([href, label]) => (
              <Link key={href} href={href} className="text-[#c3c9d4] no-underline hover:text-white">
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm text-[#c3c9d4]">
            <span data-testid="beheerder">{email}</span>
            <form action={logoutAction}>
              <button className="btn btn-sm btn-alt border-white text-white" style={{ boxShadow: 'inset 0 0 0 1.5px #fff', color: '#fff' }}>
                Uitloggen
              </button>
            </form>
          </div>
        </div>
      </header>
      <main id="inhoud" className="px-[max(3vw,16px)] py-8">
        {children}
      </main>
    </>
  );
}
