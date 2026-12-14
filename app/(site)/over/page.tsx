import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Todo } from '@/components/site/Todo';

export const metadata: Metadata = { title: 'Over mij', description: 'Wie er achter Taper zit, en waarom.' };

/**
 * Personal "Over mij" (phase 12). Every personal fact is a visible TODO with an example sentence: nothing about Martijn
 * is invented. The text about the name Taper is kept from phase 2.
 * TODO(Martijn): photo. Put it in public/ and replace the placeholder below with <Image>.
 */
export default function OverPage() {
  return (
    <section className="band">
      <div className="wrap grid items-start gap-[clamp(24px,5vw,80px)] md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <h1>Over mij</h1>
          <p className="slogan mt-2 text-2xl">Klein, Belgisch en met zorg gemaakt.</p>
          <figure className="mt-8 max-w-[240px] md:max-w-[360px]">
            <div
              className="grid aspect-[4/5] w-full place-items-center rounded-2xl border-[1.5px] border-dashed border-muted bg-muur p-6 text-center"
              data-testid="foto-plaats"
              role="img"
              aria-label="Hier komt een foto van de maker"
            >
              <div>
                <Image src="/logo/taper-icoon-geel.svg" alt="" width={96} height={96} unoptimized className="mx-auto h-auto w-24" />
                <p className="muted mb-0 mt-4 text-sm">
                  <Todo>foto van Martijn</Todo>
                </p>
              </div>
            </div>
          </figure>
        </div>

        <div className="text-lg">
          <h2 className="text-[26px]">Wie ik ben</h2>
          <p className="mt-3">
            Ik ben Martijn. <Todo voorbeeld="Ik woon in … en werk overdag als …">waar je woont en wat je doet</Todo>
          </p>

          <h2 className="mt-8 text-[26px]">Waarom ik loop of fiets</h2>
          <p className="mt-3">
            <Todo voorbeeld="Mijn eerste marathon liep ik in … en ik weet nog precies waar het pijn begon te doen.">
              je eerste marathon, je favoriete rit of waarom je ermee begon
            </Todo>
          </p>

          <h2 className="mt-8 text-[26px]">Waarom Taper</h2>
          <p className="mt-3">
            Een race die je maanden voorbereidde, verdwijnt na één dag in een app. Je medaille hangt ergens in een lade, je tijd staat in een
            lijstje. Het verhaal van die dag is nergens. Daarom maak ik posters die dat verhaal vasthouden: je eigen route, je eigen cijfers
            en een paar zinnen over hoe het ging.
          </p>
          <p>
            <Todo voorbeeld="Het idee kwam toen ik na … een poster zocht en niets vond met mijn eigen verhaal erop.">
              het moment waarop het idee voor Taper ontstond
            </Todo>
          </p>
          <p>
            De naam komt uit de duursport. De taper is de periode voor een wedstrijd waarin je je training afbouwt, zodat je lichaam herstelt
            en scherp aan de start staat. Het werk is dan al gedaan. Rust is ook training.
          </p>
          <div className="my-6 flex items-center gap-4">
            <Image src="/logo/taper-icoon-geel.svg" alt="" width={56} height={56} unoptimized className="h-14 w-14 flex-none" />
            <p className="muted m-0 text-sm">Het beeldmerk: drie pijlen, vooruit maar zonder haast.</p>
          </div>

          <h2 className="mt-8 text-[26px]">Wat je van mij mag verwachten</h2>
          <ul className="mt-3 grid list-disc gap-2 pl-6">
            <li>Taper is geen posterfabriek. Ik bekijk de eerste bestellingen zelf voor ze naar de drukker gaan.</li>
            <li>Loopt er iets mis met je poster, dan los ik het op. Bij een drukfout of beschadiging krijg je een nieuwe.</li>
            <li>Je route-bestand blijft op je toestel: Taper leest het in je browser.</li>
            <li>
              Een vraag? Je vindt me via de <Link href="/contact">contactpagina</Link>.
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
