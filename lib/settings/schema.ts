import { z } from 'zod';

/**
 * The ONLY settings an admin may change in /beheer/instellingen (phase 9, decision Martijn 12-12-2026).
 * Phase 18 adds the gift card: limits of the amount a buyer may choose, and the validity. Never prices (lib/pricing.ts), never *_MODE switches, keys, the GTM container id or anything that puts scripts on the site.
 * Docs: https://zod.dev/api (zod v4)
 */

export const DEFAULT_ORDER_STOP_MESSAGE = 'We nemen tijdelijk geen bestellingen aan. Je kan je poster wel al ontwerpen.';

const trimmed = (max: number) => z.string().trim().max(max, `Maximaal ${max} tekens.`);

export const orderStopSchema = z.object({
  enabled: z.boolean(),
  message: trimmed(300),
});
export type OrderStopSetting = z.infer<typeof orderStopSchema>;

/** Only https:// links or internal paths ("/zone-2"); never javascript:, data:, http: or protocol-relative "//". */
export const noticeLinkSchema = z
  .string()
  .trim()
  .max(500, 'De link is te lang.')
  .refine((v) => v === '' || /^https:\/\/[^\s"'<>]+$/.test(v) || /^\/(?!\/)[^\s"'<>\\]*$/.test(v), 'Gebruik een https://-link of een interne link die met / begint.');

export const noticeSchema = z
  .object({
    enabled: z.boolean(),
    text: trimmed(200),
    link: noticeLinkSchema,
  })
  .refine((v) => !v.enabled || v.text.length > 0, { message: 'Vul een tekst in om de melding te tonen.', path: ['text'] });
export type NoticeSetting = z.infer<typeof noticeSchema>;

const cents = z
  .number({ message: 'Vul een bedrag in hele euro\'s in.' })
  .int()
  .min(100, 'Een bedrag is minstens € 1.')
  .max(1_000_000, 'Een bedrag is hoogstens € 10.000.')
  .refine((c) => c % 100 === 0, 'Vul een bedrag in hele euro\'s in.');

/**
 * Gift card (phase 18). Both limits empty = not for sale: that is the start, because Martijn chooses the amounts.
 * € 10.000 and 120 months only catch typing mistakes.
 */
export const giftCardSettingSchema = z
  .object({
    minCents: cents.nullable(),
    maxCents: cents.nullable(),
    validMonths: z.number({ message: 'Vul een aantal maanden in.' }).int('Vul een heel aantal maanden in.').min(1, 'De bon is minstens 1 maand geldig.').max(120, 'De bon is hoogstens 120 maanden geldig.'),
  })
  .refine((v) => (v.minCents === null) === (v.maxCents === null), { message: 'Vul zowel een minimum als een maximum in, of laat beide leeg.', path: ['maxCents'] })
  .refine((v) => v.minCents === null || v.maxCents === null || v.maxCents >= v.minCents, { message: 'Het maximum is kleiner dan het minimum.', path: ['maxCents'] });
export type GiftCardSetting = z.infer<typeof giftCardSettingSchema>;

export const SETTING_DEFAULTS = {
  bestelstop: { enabled: false, message: '' } satisfies OrderStopSetting,
  melding: { enabled: false, text: '', link: '' } satisfies NoticeSetting,
  // 2 years: decision Martijn, 17 December 2026 (first 1 year; legal check is a TODO in docs/lancering.md).
  cadeaubon: { minCents: null, maxCents: null, validMonths: 24 } as GiftCardSetting,
};

export type SettingKey = keyof typeof SETTING_DEFAULTS;
export const SETTING_SCHEMAS = { bestelstop: orderStopSchema, melding: noticeSchema, cadeaubon: giftCardSettingSchema } as const;
export const SETTING_LABELS: Record<SettingKey, string> = { bestelstop: 'Bestelstop', melding: 'Melding op de site', cadeaubon: 'Cadeaubon' };

export interface SiteSettings {
  bestelstop: OrderStopSetting;
  melding: NoticeSetting;
  cadeaubon: GiftCardSetting;
}

export const defaultSettings = (): SiteSettings => structuredClone(SETTING_DEFAULTS);

/** The limits, or null while the gift card is not for sale. */
export function giftCardLimits(s: GiftCardSetting): { minCents: number; maxCents: number } | null {
  return s.minCents === null || s.maxCents === null ? null : { minCents: s.minCents, maxCents: s.maxCents };
}

/** Text shown to visitors while the order stop is on. */
export function orderStopMessage(s: OrderStopSetting): string {
  return s.message || DEFAULT_ORDER_STOP_MESSAGE;
}
