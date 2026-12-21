import { GENERAL_DELIVERY, type GeneralDelivery } from '@/lib/delivery';
import { FORMATS, PRICES, formatEuro, type Country, type Format } from '@/lib/pricing';
import { answerText, faq } from '@/content/vragen';
import { PAGE_META } from '@/lib/page-meta';
import { isEtalage } from '@/lib/site-mode';
import { SITE_URL, SOCIAL_LINKS, absoluteUrl } from '@/lib/site';

/**
 * Structured data (JSON-LD, schema.org) for search engines and AI assistants (phase 13).
 * - Organization on the homepage: name, URL, logo, sameAs with the existing social accounts only.
 * - Product with offers on /zone-2 and /formaten: prices computed from lib/pricing.ts, never typed in here.
 *   NO aggregateRating or review: Taper has no reviews.
 * - FAQPage on /vragen: the same list as the page (content/vragen.ts). Google stopped showing FAQ rich results for
 *   most sites (2023) and retired them in 2026, but FAQPage stays valid schema.org that other search engines and AI
 *   assistants read.
 * - BreadcrumbList: not used, the site has no breadcrumb trail.
 * Output on every page in every mode: harmless while the site is noindex, and so it can be checked on the preview.
 * Docs: https://developers.google.com/search/docs/appearance/structured-data/product-snippet
 *       https://developers.google.com/search/docs/appearance/structured-data/merchant-listing
 *       https://developers.google.com/search/docs/appearance/structured-data/organization
 *       https://developers.google.com/search/blog/2023/08/howto-faq-changes
 *       https://schema.org/Product , https://schema.org/Offer , https://schema.org/FAQPage
 *       node_modules/next/dist/docs/app/guides/json-ld.md
 */

const CONTEXT = 'https://schema.org';
const ORG_ID = `${SITE_URL}/#organisatie`;
/** Countries Taper delivers to (briefing; see also /verzending-en-retour). */
export const DELIVERY_COUNTRIES = ['BE', 'NL'] as const;

/** Euro cents → schema.org price ("39.00"). */
export function schemaPrice(cents: number): string {
  if (!Number.isInteger(cents)) throw new Error('Bedragen zijn altijd gehele eurocenten');
  return (cents / 100).toFixed(2);
}

/** JSON for a <script> tag: "<" escaped, so no text in the data can close the tag (Next.js JSON-LD guide). */
export function jsonLdString(data: object): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function organizationJsonLd() {
  return {
    '@context': CONTEXT,
    '@type': 'Organization',
    '@id': ORG_ID,
    name: 'Taper',
    url: `${SITE_URL}/`,
    logo: absoluteUrl('/logo/taper-icoon-geel-512.png'),
    description: PAGE_META['/'].description,
    ...(SOCIAL_LINKS.length ? { sameAs: SOCIAL_LINKS.map((l) => l.href) } : {}),
  };
}

/**
 * The Zone 2 poster with one offer per size, with and without frame (matte and silk cost the same since the price brief
 * of 14 December 2026; any PRICES.zijdeglansSurcharge would come on top). One shipping rate per delivery country, from
 * PRICES.shipping (Belgium and the Netherlands: included). Availability MadeToOrder: every poster is printed on order.
 */
export function zone2ProductJsonLd(path: '/zone-2' | '/formaten', general: GeneralDelivery | null = GENERAL_DELIVERY) {
  const url = absoluteUrl(path);
  const shipping = (country: Country) => ({
    '@type': 'OfferShippingDetails',
    shippingRate: { '@type': 'MonetaryAmount', value: schemaPrice(PRICES.shipping[country]), currency: 'EUR' },
    shippingDestination: { '@type': 'DefinedRegion', addressCountry: country },
    // Only once Martijn chose the general delivery time. Gelato's days include production, so handling is 0.
    ...(general
      ? {
          deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 0, unitCode: 'DAY' },
            transitTime: { '@type': 'QuantitativeValue', minValue: general.minDays, maxValue: general.maxDays, unitCode: 'DAY' },
          },
        }
      : {}),
  });
  const offer = (format: Format, framed: boolean) => ({
    '@type': 'Offer',
    name: `Poster ${FORMATS[format].label}${framed ? ', ingelijst' : ''}`,
    price: schemaPrice(framed ? PRICES.framed[format] : PRICES.poster[format]),
    priceCurrency: 'EUR',
    availability: 'https://schema.org/MadeToOrder',
    itemCondition: 'https://schema.org/NewCondition',
    url: absoluteUrl('/maak'),
    eligibleRegion: DELIVERY_COUNTRIES.map((c) => ({ '@type': 'Country', name: c })),
    shippingDetails: (['BE', 'NL'] as const).map(shipping),
    seller: { '@id': ORG_ID },
  });
  const formats = Object.keys(FORMATS) as Format[];
  return {
    '@context': CONTEXT,
    '@type': 'Product',
    '@id': `${url}#product`,
    name: 'Taper-poster, collectie Zone 2',
    description:
      'Een poster van je eigen route uit een GPX- of FIT-bestand, met je cijfers en een kort verhaal. Staand of liggend, mat of zijdeglans, zonder lijst of in een houten lijst.',
    image: absoluteUrl('/opengraph-image'),
    url,
    brand: { '@type': 'Brand', name: 'Taper' },
    offers: [...formats.map((f) => offer(f, false)), ...formats.map((f) => offer(f, true))],
  };
}

export function faqPageJsonLd() {
  return {
    '@context': CONTEXT,
    '@type': 'FAQPage',
    url: absoluteUrl('/vragen'),
    mainEntity: faq(isEtalage()).map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: answerText(f.answer) },
    })),
  };
}

/**
 * The short factual paragraph at the top of the main pages (components/site/ShortFacts.tsx), and the summary in
 * /llms.txt. Only what is fixed in the code and docs; the delivery time only once
 * GENERAL_DELIVERY is filled in.
 */
export function shortFactsText(general: GeneralDelivery | null = GENERAL_DELIVERY): string {
  return shortFactsParagraphs(general).join(' ');
}

/** The same sentences as shortFactsText(), split into paragraphs for the page: what and for whom, choices, price, delivery. */
export function shortFactsParagraphs(general: GeneralDelivery | null = GENERAL_DELIVERY): string[] {
  const p = (f: Format) => formatEuro(PRICES.poster[f]);
  const fr = (f: Format) => formatEuro(PRICES.framed[f]);
  return [
    'Taper maakt een poster van je eigen route: je uploadt het GPX- of FIT-bestand van je wandeltocht, loop, rit of zwemtocht en krijgt een poster met je route, je cijfers en een kort verhaal. ' +
      'Voor wandelaars, lopers, fietsers en zwemmers, en als cadeau.',
    'Je kiest 30 × 40 of 50 × 70 cm, staand of liggend, op mat of zijdeglanspapier, zonder lijst of in een houten lijst (zwart, wit of naturel hout).',
    `Een poster kost ${p('30x40')} (30 × 40) of ${p('50x70')} (50 × 70), ingelijst ${fr('30x40')} of ${fr('50x70')}, incl. btw en verzending naar België en Nederland; ${PRICES.zijdeglansSurcharge > 0 ? `zijdeglans kost ${formatEuro(PRICES.zijdeglansSurcharge)} extra` : 'mat of zijdeglans kost hetzelfde'}.`,
    'Taper levert in België en Nederland.' + (general ? ` ${general.text}` : ''),
  ];
}
