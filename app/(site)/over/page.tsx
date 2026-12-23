import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/page-meta';
import Image from 'next/image';
import { preloadSloganFont } from '@/lib/web-fonts';

export const metadata: Metadata = pageMetadata('/over');

/**
 * "Over Taper": the text from main, with the changes Martijn decided on 21 December 2026 (no photo, no example text).
 * Without the old slogan (replaced everywhere in phase 15).
 */
export default function OverPage() {
  preloadSloganFont();
  return (
    <section className="band">
      <div className="wrap grid items-start gap-[clamp(24px,5vw,80px)] md:grid-cols-2">
        <div>
          <h1>Over Taper</h1>
          <p className="slogan mt-2 text-2xl">Klein, Belgisch en met zorg gemaakt.</p>
          <div className="mt-10 w-[min(200px,50%)]">
            <Image src="/logo/taper-icoon-geel.svg" alt="" width={200} height={200} unoptimized className="h-auto w-full" />
          </div>
          <p className="muted mt-3 max-w-[34ch] text-sm">Het beeldmerk: drie pijlen, vooruit maar zonder haast.</p>
        </div>
        <div className="text-lg">
          <p>
            Taper begon met een eenvoudige vraag: waarom verdwijnt een race die je maanden voorbereidde na één dag in een app? Je medaille hangt
            ergens in een lade, je tijd staat ergens in een lijstje. Het verhaal van die dag is nergens.
          </p>
          <p>
            Daarom maak ik posters die dat verhaal vasthouden: je eigen route, je eigen cijfers en een paar zinnen over hoe het ging. Gedrukt op
            goed papier, en als je wil in een houten lijst, zodat je het elke dag ziet.
          </p>
          <p>
            De naam komt uit de duursport. De taper is de periode voor een wedstrijd waarin je je training afbouwt, zodat je lichaam herstelt en
            scherp aan de start staat. Het werk is dan al gedaan.
          </p>
          <p>Taper is geen posterfabriek. Ik bekijk de eerste bestellingen zelf voor ze naar de drukker gaan, en als er iets misloopt, los ik het op.</p>
        </div>
      </div>
    </section>
  );
}
