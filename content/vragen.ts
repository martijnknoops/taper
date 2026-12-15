/**
 * The questions and answers on /vragen (phase 13: moved here from the page). The page and the FAQPage structured
 * data (lib/structured-data.ts) both read this list, so the answers in the structured data are always exactly those
 * on the page.
 */
export type AnswerPart = string | { href: string; text: string };

export interface Faq {
  question: string;
  answer: AnswerPart[];
}

export const FAQ: Faq[] = [
  {
    question: 'Hoe werkt het?',
    answer: ['Je uploadt je route, kiest een stijl, leest het voorgestelde verhaal na en past aan wat je wil. Na je akkoord en betaling printen en versturen wij de poster.'],
  },
  {
    question: 'Welke bestanden kan ik gebruiken?',
    answer: [
      'GPX en FIT, uit je horloge, fietscomputer, Strava of Garmin Connect. Hoe je het bestand uit je app haalt, lees je in ',
      { href: '/je-route-exporteren', text: 'zo haal je je route uit je app' },
      '. Een koppeling met Strava volgt later.',
    ],
  },
  {
    question: 'Werkt het ook voor fietsen en zwemmen?',
    answer: ['Ja. Bij een rit toont de poster km/u in plaats van tempo per kilometer. Voor zwemmen in open water heb je een bestand met GPS-route nodig.'],
  },
  {
    question: 'Wat gebeurt er met mijn bestand?',
    answer: [
      'Je bestand wordt alleen in je eigen browser gelezen en nooit naar ons verstuurd of bewaard. Start en einde van de route worden automatisch ingekort, zodat je thuisadres niet op de poster staat. Bij een bestelling bewaren we alleen de ingekorte, vereenvoudigde vorm van de route en je cijfers, zonder GPS-coördinaten.',
    ],
  },
  {
    question: 'Wie schrijft het verhaal?',
    answer: ['Taper stelt het verhaal voor op basis van de cijfers uit je bestand. Je kiest de toon en past elk woord zelf aan. Er komt niets op de poster dat je niet hebt gezien.'],
  },
  { question: 'Welke lijsten zijn er?', answer: ['Zwart hout, naturel hout en wit hout, voor 30 × 40 en 50 × 70 cm.'] },
  {
    question: 'Hoe snel wordt mijn poster geleverd?',
    answer: ['De levertijd volgt zodra de printpartner gekozen is. We leveren in België en Nederland.'],
  },
  {
    question: 'Kan ik een poster terugsturen?',
    answer: [
      'Elke poster wordt speciaal voor jou gemaakt, daarom geldt de gewone bedenktijd van 14 dagen niet. Is er een drukfout of beschadiging bij levering, dan krijg je gratis een nieuwe poster, en de wettelijke garantie blijft gelden. Meer in ',
      { href: '/verzending-en-retour', text: 'levering, retour en garantie' },
      '.',
    ],
  },
  {
    question: 'Kan ik een poster cadeau geven zonder de route te hebben?',
    answer: [
      'Vraag de sporter om het bestand, of wacht op de cadeaubon die binnenkort komt. Meer uitleg op de ',
      { href: '/cadeau', text: 'cadeaupagina' },
      '.',
    ],
  },
];

/** The answer as plain text, exactly as it reads on the page. */
export function answerText(answer: AnswerPart[]): string {
  return answer.map((p) => (typeof p === 'string' ? p : p.text)).join('');
}
