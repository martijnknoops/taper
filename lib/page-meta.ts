import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/site';

/** One entry per public page: unique title and description (Belgian Dutch), shown in search results and when shared. */
export interface PageMeta {
  /** Without " · Taper"; the layout adds that (except on the homepage, which has its own full title). */
  title: string;
  description: string;
}

/**
 * Titles and descriptions of every public page (phase 13), in one place so they stay unique and Martijn can review
 * them together. Only facts that are in the code or the docs: no delivery times, no reviews, no numbers of customers.
 * Docs: https://developers.google.com/search/docs/appearance/title-link
 *       https://developers.google.com/search/docs/appearance/snippet
 *       node_modules/next/dist/docs/app/api-reference/functions/generate-metadata.md
 */
export const PAGE_META = {
  '/': {
    title: 'Taper: jouw race, aan de muur',
    description:
      'Taper maakt van je GPX- of FIT-bestand een poster met je route, je cijfers en een kort verhaal. Voor wandelaars, lopers, fietsers en zwemmers, in België en Nederland.',
  },
  '/maak': {
    title: 'Maak je poster',
    description: 'Upload je GPX- of FIT-bestand, kies een stijl en lees je verhaal na. Je ziet je poster meteen, en je bestand blijft in je browser.',
  },
  '/zone-2': {
    title: 'Zone 2-collectie: posters van je route',
    description:
      'Zone 2 is de eerste collectie van Taper: je route op de kaart, met je cijfers en je verhaal. Op 30 × 40 of 50 × 70 cm, met of zonder houten lijst.',
  },
  '/zone-3': {
    title: 'Zone 3-collectie',
    description: 'Zone 3: het hoogteprofiel van je route als kunstwerk, in gestapelde lijnen of ringen.',
  },
  '/cadeau': {
    title: 'Een routeposter cadeau geven',
    description: 'Geef iemand zijn race cadeau: een Taper-poster met route, cijfers en verhaal, met een persoonlijke boodschap en ingelijst als je wil.',
  },
  '/formaten': {
    title: 'Formaten, papier en lijsten',
    description:
      'Posters op 30 × 40 en 50 × 70 cm, staand of liggend, op mat of zijdeglanspapier, zonder lijst of met een lijst in zwart, wit of naturel hout. Met prijzen.',
  },
  '/je-route-exporteren': {
    title: 'Zo haal je je route uit je app',
    description: 'Stap voor stap je GPX- of FIT-bestand downloaden uit Strava of Garmin Connect, om er een poster van te maken.',
  },
  '/vragen': {
    title: 'Veelgestelde vragen',
    description:
      'Hoe Taper werkt, welke bestanden je kan gebruiken, wat er met je route gebeurt, welke lijsten er zijn, levering in België en Nederland, retour en cadeau.',
  },
  '/verzending-en-retour': {
    title: 'Levering, retour en garantie (concept)',
    description: 'Waar Taper levert, wat er gebeurt bij een drukfout of beschadiging, en waarom de bedenktijd niet geldt voor een poster op maat.',
  },
  '/contact': {
    title: 'Contact',
    description: 'Een vraag over je poster of je bestelling? Zo bereik je Taper.',
  },
  '/over': {
    title: 'Over Taper',
    description: 'Klein, Belgisch en met zorg gemaakt. Waarom er route-posters met een eigen verhaal kwamen, en waar de naam Taper vandaan komt.',
  },
  '/wedstrijden': {
    title: 'Wedstrijden en clubs',
    description:
      'Een poster van je wedstrijd in België of Nederland, van je eigen route. Organiseer je een loop, fietstocht of triatlon? Samen maken we een finisherposter.',
  },
  '/voorwaarden': {
    title: 'Algemene voorwaarden (concept)',
    description: 'De algemene voorwaarden van Taper voor het bestellen van een poster op maat.',
  },
  '/privacy': {
    title: 'Privacybeleid (concept)',
    description: 'Welke gegevens Taper gebruikt, waarvoor en hoe lang. Je routebestand wordt alleen in je browser gelezen.',
  },
  '/cookies': {
    title: 'Cookiebeleid (concept)',
    description: 'Welke cookies taper.be gebruikt, en hoe je je keuze in de cookiebanner aanpast.',
  },
} as const satisfies Record<string, PageMeta>;

export type MetaPath = keyof typeof PAGE_META;

/** Metadata for a public page: title, description, canonical URL on www.taper.be and Open Graph. */
export function pageMetadata(path: MetaPath): Metadata {
  const m: PageMeta = PAGE_META[path];
  const url = absoluteUrl(path);
  const fullTitle = path === '/' ? m.title : `${m.title} · Taper`;
  return {
    title: path === '/' ? { absolute: m.title } : m.title,
    description: m.description,
    alternates: { canonical: url },
    // A page's openGraph replaces the layout's, so the shared fields are repeated here. The image comes from
    // app/opengraph-image.tsx (file-based metadata applies to every page below it).
    openGraph: { type: 'website', locale: 'nl_BE', siteName: 'Taper', url, title: fullTitle, description: m.description },
  };
}
