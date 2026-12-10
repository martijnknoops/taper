import type { Metadata } from 'next';
import { ContactForm } from '@/components/site/ContactForm';

export const metadata: Metadata = { title: 'Wedstrijden en clubs', description: 'Een officiële finisherposter voor jouw loop, fietstocht of triatlon.' };

export default function WedstrijdenPage() {
  return (
    <section className="band">
      <div className="wrap grid items-start gap-[clamp(24px,5vw,80px)] md:grid-cols-2">
        <div>
          <h1>Een finisherposter voor jouw wedstrijd</h1>
          <p className="mt-4 text-lg">
            Organiseer je een loop, fietstocht of triatlon? Samen maken we een officiële poster met het parcours, die elke deelnemer met zijn eigen
            tijd en verhaal kan bestellen.
          </p>
          <p className="muted">Dit bouwen we later uit. Wil je erbij zijn, laat dan iets weten.</p>
        </div>
        <ContactForm />
      </div>
    </section>
  );
}
