import type { Metadata } from 'next';
import Link from 'next/link';
import { CompanyDetails } from '@/components/legal/Legal';
import { ContactEmail } from '@/components/site/Todo';

export const metadata: Metadata = { title: 'Contact', description: 'Een vraag over je poster of je bestelling? Zo bereik je Taper.' };

/** Contact details and seller identification (values in lib/company.ts; unknown ones show "[in te vullen]"). */
export default function ContactPage() {
  return (
    <section className="band">
      <div className="wrap max-w-[820px]">
        <h1>Contact</h1>
        <p className="mt-4 max-w-[58ch] text-lg">
          Een vraag over je poster, je bestelling of je bestand? Mail me. Zet je bestelnummer erbij als je al besteld hebt, dan kan ik meteen
          kijken.
        </p>

        <div className="blk mt-6">
          <h2 className="text-[22px]">Mail</h2>
          <p className="mb-0 mt-2 text-lg" data-testid="contact-mail">
            <ContactEmail />
          </p>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <div className="border-t border-rule pt-4">
            <h2 className="text-[22px]">Wedstrijd of club?</h2>
            <p className="mt-2">
              Voor finisherposters voor je wedstrijd of club is er een apart formulier op de <Link href="/wedstrijden">pagina voor wedstrijden</Link>.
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
