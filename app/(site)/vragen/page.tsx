import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Vragen', description: 'Hoe het werkt, welke bestanden, privacy, levering, lijsten, retour en cadeau.' };

const FAQ: [string, React.ReactNode][] = [
  ['Hoe werkt het?', 'Je uploadt je route, kiest een stijl, leest het voorgestelde verhaal na en past aan wat je wil. Na je akkoord en betaling printen en versturen wij de poster.'],
  [
    'Welke bestanden kan ik gebruiken?',
    <>
      GPX en FIT, uit je horloge, fietscomputer, Strava of Garmin Connect. Hoe je het bestand uit je app haalt, lees je in{' '}
      <Link href="/je-route-exporteren">zo haal je je route uit je app</Link>. Een koppeling met Strava volgt later.
    </>,
  ],
  ['Werkt het ook voor fietsen en zwemmen?', 'Ja. Bij een rit toont de poster km/u in plaats van tempo per kilometer. Voor zwemmen in open water heb je een bestand met GPS-route nodig.'],
  [
    'Wat gebeurt er met mijn bestand?',
    'Je bestand wordt alleen in je eigen browser gelezen en nooit naar ons verstuurd of bewaard. Start en einde van de route worden automatisch ingekort, zodat je thuisadres niet op de poster staat. Bij een bestelling bewaren we alleen de ingekorte, vereenvoudigde vorm van de route en je cijfers, zonder GPS-coördinaten.',
  ],
  ['Wie schrijft het verhaal?', 'Taper stelt het verhaal voor op basis van de cijfers uit je bestand. Je kiest de toon en past elk woord zelf aan. Er komt niets op de poster dat je niet hebt gezien.'],
  ['Welke lijsten zijn er?', 'Zwart hout, naturel hout en wit hout, voor 30 × 40 en 50 × 70 cm.'],
  ['Hoe snel wordt mijn poster geleverd?', 'De levertijd volgt zodra de printpartner gekozen is. We leveren in België en Nederland.'],
  [
    'Kan ik een poster terugsturen?',
    <>
      Elke poster wordt speciaal voor jou gemaakt, daarom geldt de gewone bedenktijd van 14 dagen niet. Is er een drukfout of beschadiging bij levering, dan krijg je
      gratis een nieuwe poster, en de wettelijke garantie blijft gelden. Meer in <Link href="/verzending-en-retour">levering, retour en garantie</Link>.
    </>,
  ],
  [
    'Kan ik een poster cadeau geven zonder de route te hebben?',
    <>
      Vraag de sporter om het bestand, of wacht op de cadeaubon die binnenkort komt. Meer uitleg op de <Link href="/cadeau">cadeaupagina</Link>.
    </>,
  ],
];

export default function VragenPage() {
  return (
    <section className="band">
      <div className="wrap">
        <h1>Vragen</h1>
        <div className="mt-6 max-w-[820px]">
          {FAQ.map(([q, a], i) => (
            <details key={i} open={i === 0} className="border-b border-rule">
              <summary className="cursor-pointer py-[18px] text-lg font-semibold">{q}</summary>
              <p className="muted max-w-[68ch]">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
