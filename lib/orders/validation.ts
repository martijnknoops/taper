import { z } from 'zod';
import { LINE_WIDTHS, POSTER_FONTS, POSTER_STYLES, ROUTE_COLOURS, TEXTURES, TONES, type PosterConfig } from '@/lib/poster/types';
import { factsSchema } from '@/lib/story/service';
import { MAX_STORY_LENGTH } from '@/lib/story/check';

/** Everything coming from the browser is validated again on the server. */
const num = z.number().finite();
const routePoint = z.tuple([num.min(-1e6).max(1e6), num.min(-1e6).max(1e6), num.min(-1000).max(10000).nullable(), num.min(0).max(1e7), num.min(0).max(1e7).nullable()]);

export const posterConfigSchema = z.object({
  version: z.literal(1),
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
    title: z.string().max(40),
    sub: z.string().max(70),
    name: z.string().max(40),
    msg: z.string().max(90),
    story: z.string().max(MAX_STORY_LENGTH),
    start: z.string().max(60).optional(),
  }),
  tone: z.enum(TONES),
  storySource: z.enum(['ai', 'sjabloon', 'klant']),
  route: z.object({
    points: z.array(routePoint).min(2).max(2000),
    trimmedM: z.number().int().min(0).max(5000),
    // Orders with invented demo data are refused.
    demo: z.literal(false, { message: 'Upload eerst je eigen route.' }),
  }),
  facts: factsSchema,
}) satisfies z.ZodType<PosterConfig>;

const postal = { BE: /^\d{4}$/, NL: /^\d{4}\s?[A-Za-z]{2}$/ } as const;

export const addressSchema = z
  .object({
    name: z.string().trim().min(2, 'Vul een naam in.').max(100),
    street: z.string().trim().min(3, 'Vul straat en huisnummer in.').max(120).regex(/\d/, 'Vergeet het huisnummer niet.'),
    postalCode: z.string().trim().max(10),
    city: z.string().trim().min(2, 'Vul een gemeente in.').max(80),
    country: z.enum(['BE', 'NL'], { message: 'We leveren in België en Nederland.' }),
  })
  .superRefine((a, ctx) => {
    if (!postal[a.country].test(a.postalCode)) ctx.addIssue({ code: 'custom', path: ['postalCode'], message: a.country === 'BE' ? 'Een Belgische postcode heeft 4 cijfers.' : 'Een Nederlandse postcode is bv. 1234 AB.' });
  })
  .transform((a) => ({ ...a, postalCode: a.country === 'NL' ? a.postalCode.replace(/\s?([A-Za-z]{2})$/, ' $1').toUpperCase() : a.postalCode }));

export const checkoutSchema = z
  .object({
    design: z.object({
      config: posterConfigSchema,
      product: z.object({ format: z.enum(['30x40', '50x70']), paper: z.enum(['mat', 'zijdeglans']), frame: z.enum(['geen', 'zwart', 'eiken', 'wit']) }),
    }),
    email: z.string().trim().toLowerCase().pipe(z.email('Vul een geldig e-mailadres in.').max(254)),
    phone: z.string().trim().max(30).regex(/^[+\d\s()-]*$/, 'Alleen cijfers, spaties en +.').optional().default(''),
    billing: addressSchema,
    isGift: z.boolean(),
    shipping: addressSchema.optional(),
    giftMessage: z.string().trim().max(200).optional().default(''),
    giftWrap: z.boolean().optional().default(false),
    acceptTerms: z.literal(true, { message: 'Ga akkoord met de voorwaarden om te bestellen.' }),
  })
  .superRefine((v, ctx) => {
    if (v.isGift && !v.shipping) ctx.addIssue({ code: 'custom', path: ['shipping'], message: 'Vul het leveradres in.' });
  });

export type CheckoutInput = z.input<typeof checkoutSchema>;
export type CheckoutData = z.output<typeof checkoutSchema>;
