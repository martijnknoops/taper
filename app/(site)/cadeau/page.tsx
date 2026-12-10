import type { Metadata } from 'next';
import Link from 'next/link';
import { WaitlistForm } from '@/components/site/WaitlistForm';
import { PRICES, formatEuro } from '@/lib/pricing';

export const metadata: Metadata = { title: 'Cadeau', description: 'Geef iemand zijn race cadeau: een Taper-poster met route, cijfers en verhaal.' };

export default function CadeauPage() {
  return (
    <section className="band">
      <div className="wrap">
        <h1>Geef iemand zijn race cadeau</h1>
        <p className="mt-3.5 max-w-[58ch] text-lg">
          Een poster van de route die iemand liep of reed, met de cijfers en een kort verhaal. Ingelijst als je wil, met een persoonlijke boodschap.
        </p>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <div className="blk p-7">
            <h3 className="mb-2.5 text-2xl">Je hebt het bestand</h3>
            <p>Vraag de sporter om het GPX- of FIT-bestand van de race, of exporteer het zelf als je toegang hebt. Daarna ontwerp je de poster zoals je wil.</p>
            <ol className="muted mb-5 mt-3.5 pl-5">
              <li>Upload de route en kies stijl, lijst en boodschap.</li>
              <li>Vink bij het bestellen &ldquo;Dit is een cadeau&rdquo; aan en vul het leveradres van de sporter in.</li>
              <li>Wij printen en versturen, rechtstreeks naar jou of naar de sporter.</li>
            </ol>
            <Link className="btn" href="/maak">
              Poster ontwerpen
            </Link>
          </div>
          <div className="blk border-dashed p-7">
            <h3 className="mb-2.5 text-2xl">Zonder bestand: de cadeaubon</h3>
            <p>
              Met een cadeaubon maakt de sporter de poster zelf, met de eigen route en het eigen verhaal. De cadeaubon komt er binnenkort.
              Laat je e-mailadres achter, dan hoor je het als eerste.
            </p>
            <p className="muted text-sm">
              Waarde: de prijs van de gekozen poster, bv. {formatEuro(PRICES.framed['30x40'])} voor 30 × 40 ingelijst.
            </p>
            <WaitlistForm source="cadeau" compact text="Laat het me weten als de cadeaubon er is." />
          </div>
        </div>
        <div className="mt-6 grid gap-6 md:grid-cols-3">
          <div className="border-t border-rule pt-4">
            <h3>Cadeauverpakking</h3>
            <p className="muted mt-1.5">Stevig ingepakt en klaar om te geven. Prijs volgt.</p>
          </div>
          <div className="border-t border-rule pt-4">
            <h3>Persoonlijke boodschap</h3>
            <p className="muted mt-1.5">Op de poster zelf, of op een kaartje erbij.</p>
          </div>
          <div className="border-t border-rule pt-4">
            <h3>Rechtstreeks verstuurd</h3>
            <p className="muted mt-1.5">Naar jou of meteen naar de sporter, in België en Nederland.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
