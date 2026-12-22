import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/page-meta';
import Link from 'next/link';
import { CompanyDetails } from '@/components/legal/Legal';
import { Contact } from '@/components/site/Contact';
import { ContactEmail } from '@/components/site/Todo';
import { isEtalage } from '@/lib/site-mode';

export const metadata: Metadata = pageMetadata('/contact');

/** Contact details and seller identification (values in lib/company.ts; unknown ones show "[in te vullen]"). */
export default function ContactPage() {
  const winkel = !isEtalage(); // the showcase has no form (phase 10)
  return (
    <section className="band">
      <div className="wrap max-w-[820px]">
        <h1>Contact</h1>
        <p className="mt-4 max-w-[58ch] text-lg">
          Een vraag over je poster, je bestelling of je bestand? {winkel ? 'Stuur me een bericht' : 'Mail me'}. Zet je bestelnummer erbij als je al besteld hebt, dan kan ik meteen
          kijken.
        </p>

        {winkel && (
          <div className="mt-6">
            <Contact />
          </div>
        )}

        <div className="blk mt-6">
          <h2 className="text-[22px]">{winkel ? 'Liever mailen?' : 'Mail'}</h2>
          {/* The address is the only thing on this line, so on a phone it gets a full-size touch target (44 px). */}
          <p className="mb-0 mt-2 text-lg [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center" data-testid="contact-mail">
            <ContactEmail />
          </p>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <div className="border-t border-rule pt-4">
            <h2 className="text-[22px]">Wedstrijd of club?</h2>
            <p className="mt-2">
              {winkel ? 'Wat we voor je wedstrijd of club kunnen doen, lees je op de ' : 'Voor finisherposters voor je wedstrijd of club is er een apart formulier op de '}
              <Link href="/wedstrijden">pagina voor wedstrijden</Link>.
            </p>
          </div>
          <div className="border-t border-rule pt-4">
            <h2 className="text-[22px]">Eerst zelf zoeken?</h2>
            <p className="mt-2">
              De meeste antwoorden staan bij de <Link href="/vragen">vragen</Link>. Je bestand downloaden uit je app? Zie{' '}
              <Link href="/je-route-exporteren">route exporteren</Link>.
            </p>
          </div>
        </div>

        <h2 className="mt-10 text-[22px]">Gegevens van de verkoper</h2>
        <div className="mt-3 text-[17px]">
          <CompanyDetails />
        </div>
      </div>
    </section>
  );
}
