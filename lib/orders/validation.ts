import { z } from 'zod';
import { PAPER } from '@/lib/pricing';
import {
  COLLECTIONS,
  LEG_SPORTS,
  LINE_WIDTHS,
  MULTI_KINDS,
  MULTI_LAYOUTS,
  ORIENTATIONS,
  POSTER_FONTS,
  POSTER_SPORTS,
  POSTER_STYLES,
  ROUTE_COLOURS,
  TEXTURES,
  TONES,
  ZONE3_BACKGROUNDS,
  ZONE3_GAIN,
  ZONE3_LINES,
  ZONE3_STYLES,
  type PosterConfig,
} from '@/lib/poster/types';
import { isPostalCode } from '@/lib/postal-code';
import { allowedCollection } from '@/lib/poster/collection';
import { hasElevation } from '@/lib/poster/zone3';
import { posterFitProblem } from '@/lib/poster/fit';
import { MAX_LEG_NAME } from '@/lib/poster/limits';
import { cleanPosterText } from '@/lib/poster/text';
import { MAX_POINTS } from '@/lib/route/process';
import { MAX_LEGS, MAX_TOTAL_POINTS } from '@/lib/route/multi';
import { factsSchema } from '@/lib/story/service';
import { MAX_STORY_LENGTH } from '@/lib/story/check';

/** Everything coming from the browser is validated again on the server. */
const num = z.number().finite();
const routePoint = z.tuple([num.min(-1e6).max(1e6), num.min(-1e6).max(1e6), num.min(-1000).max(10000).nullable(), num.min(0).max(1e7), num.min(0).max(1e7).nullable()]);

/** Text on the poster: without emoji and other characters the fonts do not have (lib/poster/text.ts). */
const posterText = (max: number) => z.string().max(max).transform(cleanPosterText);

const legSchema = z.object({
  name: z.string().trim().min(1).max(MAX_LEG_NAME).transform(cleanPosterText),
  sport: z.enum(LEG_SPORTS),
  from: z.number().int().min(0),
  to: z.number().int().min(2),
  facts: factsSchema,
  trimmedStartM: z.number().int().min(0).max(5000),
  trimmedEndM: z.number().int().min(0).max(5000),
});

export const multiSchema = z.object({
  kind: z.enum(MULTI_KINDS),
  layout: z.enum(MULTI_LAYOUTS),
  legs: z.array(legSchema).min(2).max(MAX_LEGS, `Maximaal ${MAX_LEGS} routes op één poster.`),
  transitions: z.array(z.number().int().min(0).max(24 * 3600).nullable()).max(MAX_LEGS - 1),
});

export const zone3Schema = z.object({
  style: z.enum(ZONE3_STYLES),
  lines: z.number().int().min(ZONE3_LINES.min).max(ZONE3_LINES.max),
  gain: z.number().min(ZONE3_GAIN.min).max(ZONE3_GAIN.max),
  background: z.enum(ZONE3_BACKGROUNDS),
  silhouette: z.boolean(),
});

const posterConfigBase = z.object({
  version: z.literal(1),
  collection: z.enum(COLLECTIONS).optional(),
  orientation: z.enum(ORIENTATIONS).optional(),
  zone3: zone3Schema.optional(),
  sport: z.enum(POSTER_SPORTS).optional(),
  multi: multiSchema.optional(),
  options: z.object({
    style: z.enum(POSTER_STYLES),
    font: z.enum(POSTER_FONTS),
    colour: z.enum(ROUTE_COLOURS),
    width: z.enum(LINE_WIDTHS),
    texture: z.enum(TEXTURES),
    titlePos: z.enum(['boven', 'onder']),
    marks: z.boolean(),
    kms: z.boolean(),
    profile: z.boolean(),
    showDist: z.boolean(),
    showTime: z.boolean(),
    showPace: z.boolean(),
    showGain: z.boolean(),
    showStory: z.boolean(),
  }),
  texts: z.object({
    title: posterText(40),
    sub: posterText(70),
    name: posterText(40),
    msg: posterText(90),
    story: posterText(MAX_STORY_LENGTH),
    start: posterText(60).optional(),
  }),
  tone: z.enum(TONES),
  storySource: z.enum(['ai', 'sjabloon', 'klant']),
  route: z.object({
    // One route: at most MAX_POINTS (+ margin, as before phase 11). Several routes: MAX_TOTAL_POINTS together (checked below).
    points: z.array(routePoint).min(2).max(MAX_TOTAL_POINTS),
    trimmedM: z.number().int().min(0).max(5000),
    // Orders with invented demo data are refused.
    demo: z.literal(false, { message: 'Upload eerst je eigen route.' }),
  }),
  facts: factsSchema,
});

export const posterConfigSchema = posterConfigBase.superRefine((c, ctx) => {
  const pts = c.route.points;
  if (!c.multi && pts.length > MAX_POINTS + 500) ctx.addIssue({ code: 'custom', path: ['route', 'points'], message: 'Te veel punten voor één route.' });
  if (c.collection && allowedCollection(c.collection) !== c.collection)
    ctx.addIssue({ code: 'custom', path: ['collection'], message: 'Deze collectie kan je niet bestellen.' });
  if (c.collection === 'zone3' && !hasElevation(pts))
    ctx.addIssue({ code: 'custom', path: ['collection'], message: 'Zone 3 heeft een route met hoogtegegevens nodig.' });
  if (c.multi) {
    const legs = c.multi.legs;
    // Legs must cover the route points exactly, in order, without gaps or overlap.
    let next = 0;
    legs.forEach((l, i) => {
      if (l.from !== next || l.to - l.from < 2) ctx.addIssue({ code: 'custom', path: ['multi', 'legs', i], message: 'Ongeldige verdeling van de route.' });
      next = l.to;
    });
    if (next !== pts.length) ctx.addIssue({ code: 'custom', path: ['multi', 'legs'], message: 'Ongeldige verdeling van de route.' });
    const t = c.multi.transitions.length;
    if (c.multi.kind === 'onderdelen' ? t !== legs.length - 1 : t !== 0) ctx.addIssue({ code: 'custom', path: ['multi', 'transitions'], message: 'Ongeldige wissels.' });
    if (c.multi.layout === 'raster' && c.multi.kind !== 'etappes') ctx.addIssue({ code: 'custom', path: ['multi', 'layout'], message: 'Een raster kan alleen met etappes.' });
  }
}) satisfies z.ZodType<PosterConfig>;


export const addressSchema = z
  .object({
    firstName: z.string().trim().min(1, 'Vul een voornaam in.').max(50, 'Maximaal 50 tekens.'),
    lastName: z.string().trim().min(1, 'Vul een familienaam in.').max(50, 'Maximaal 50 tekens.'),
    street: z.string().trim().min(2, 'Vul een straat in.').max(100, 'Maximaal 100 tekens.'),
    houseNumber: z.string().trim().min(1, 'Vul een huisnummer in.').max(10, 'Maximaal 10 tekens.').regex(/\d/, 'Een huisnummer bevat minstens één cijfer.'),
    addition: z.string().trim().max(10, 'Maximaal 10 tekens.').optional().default(''),
    postalCode: z.string().trim().max(10),
    city: z.string().trim().min(2, 'Vul een gemeente in.').max(80),
    country: z.enum(['BE', 'NL'], { message: 'We leveren in België en Nederland.' }),
  })
  .superRefine((a, ctx) => {
    // Browsers may autofill "Kerkstraat 12" in the street field: without this check the label would say "Kerkstraat 12 12".
    if (a.houseNumber && a.street.toLowerCase().split(/\s+/).slice(1).includes(a.houseNumber.toLowerCase()))
      ctx.addIssue({ code: 'custom', path: ['street'], message: 'Zet het huisnummer alleen in het vak "Huisnummer".' });
    if (!isPostalCode(a.country, a.postalCode)) ctx.addIssue({ code: 'custom', path: ['postalCode'], message: a.country === 'BE' ? 'Een Belgische postcode heeft 4 cijfers.' : 'Een Nederlandse postcode is bv. 1234 AB.' });
  })
  .transform((a) => ({ ...a, postalCode: a.country === 'NL' ? a.postalCode.replace(/\s?([A-Za-z]{2})$/, ' $1').toUpperCase() : a.postalCode }));

/** Last part of the error path `design.past` when the poster does not fit. */
export const FIT_ISSUE = 'past';

export const checkoutSchema = z
  .object({
    design: z
      .object({
        config: posterConfigSchema,
        product: z.object({ format: z.enum(['30x40', '50x70']), paper: z.literal(PAPER, { message: 'Zijdeglans bestaat niet meer: elke poster is mat. Open je ontwerp opnieuw.' }), frame: z.enum(['geen', 'zwart', 'eiken', 'wit']) }),
      })
      .superRefine((d, ctx) => {
        // A poster whose texts do not fit is never ordered, whatever the browser says (phase 17).
        const problem = posterFitProblem(d.config, d.product.format);
        if (problem) ctx.addIssue({ code: 'custom', path: [FIT_ISSUE], message: problem });
      }),
    email: z.string().trim().toLowerCase().pipe(z.email('Vul een geldig e-mailadres in.').max(254)),
    phone: z.string().trim().max(30).regex(/^[+\d\s()-]*$/, 'Alleen cijfers, spaties en +.').optional().default(''),
    billing: addressSchema,
    isGift: z.boolean(),
    shipping: addressSchema.optional(),
    giftMessage: z.string().trim().max(200).optional().default(''),
    giftWrap: z.boolean().optional().default(false),
    /** Discount code or gift card, '' = none. Checked against the database in createOrder(). */
    discountCode: z.string().trim().max(60).optional().default(''),
    /** The total the customer saw. Only with a gift card: refused when the balance changed in the meantime. */
    expectedTotalCents: z.number().int().min(0).optional(),
    acceptTerms: z.literal(true, { message: 'Ga akkoord met de voorwaarden om te bestellen.' }),
  })
  .superRefine((v, ctx) => {
    if (v.isGift && !v.shipping) ctx.addIssue({ code: 'custom', path: ['shipping'], message: 'Vul het leveradres in.' });
  });

export type CheckoutInput = z.input<typeof checkoutSchema>;
export type CheckoutData = z.output<typeof checkoutSchema>;
