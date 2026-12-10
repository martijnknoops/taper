import Link from 'next/link';
import Image from 'next/image';

export function Footer() {
  return (
    <footer className="band bg-inkt-vast text-[15px] text-[#eef0f4]">
      <div className="wrap grid gap-8 md:grid-cols-[1.2fr_1fr_1fr_1fr]">
        <div>
          <Link href="/" aria-label="Taper, naar de homepage" className="inline-flex">
            <Image src="/logo/taper-logo-op-donker-transparant.svg" alt="Taper" width={230} height={48} unoptimized className="h-12 w-auto" />
          </Link>
          <p className="mt-3 text-[#c3c9d4]">Rust is ook training. Route-posters voor lopers, fietsers en zwemmers.</p>
        </div>
        <nav aria-label="Voettekst" className="grid content-start gap-2">
          <Link className="text-[#c3c9d4] no-underline hover:text-white" href="/maak">Maak je poster</Link>
          <Link className="text-[#c3c9d4] no-underline hover:text-white" href="/zone-2">Zone 2-collectie</Link>
          <Link className="text-[#c3c9d4] no-underline hover:text-white" href="/cadeau">Cadeau</Link>
          <Link className="text-[#c3c9d4] no-underline hover:text-white" href="/wedstrijden">Wedstrijden</Link>
        </nav>
        <nav aria-label="Info" className="grid content-start gap-2">
          <Link className="text-[#c3c9d4] no-underline hover:text-white" href="/over">Over Taper</Link>
          <Link className="text-[#c3c9d4] no-underline hover:text-white" href="/vragen">Vragen</Link>
          <Link className="text-[#c3c9d4] no-underline hover:text-white" href="/zone-2#wachtlijst">Wachtlijst sokken</Link>
        </nav>
        <nav aria-label="Juridisch" className="grid content-start gap-2">
          <Link className="text-[#c3c9d4] no-underline hover:text-white" href="/voorwaarden">Algemene voorwaarden</Link>
          <Link className="text-[#c3c9d4] no-underline hover:text-white" href="/privacy">Privacybeleid</Link>
          <Link className="text-[#c3c9d4] no-underline hover:text-white" href="/cookies">Cookiebeleid</Link>
          <Link className="text-[#c3c9d4] no-underline hover:text-white" href="/verzending-en-retour">Verzending en retour</Link>
        </nav>
      </div>
    </footer>
  );
}
