import { z } from 'zod';

/**
 * The ONLY settings an admin may change in /beheer/instellingen (phase 9, decision Martijn 12-12-2026).
 * Never amounts (lib/pricing.ts), never *_MODE switches, keys, the GTM container id or anything that puts scripts on the site.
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

export const SETTING_DEFAULTS = {
  bestelstop: { enabled: false, message: '' } satisfies OrderStopSetting,
  melding: { enabled: false, text: '', link: '' } satisfies NoticeSetting,
};

export type SettingKey = keyof typeof SETTING_DEFAULTS;
export const SETTING_SCHEMAS = { bestelstop: orderStopSchema, melding: noticeSchema } as const;
export const SETTING_LABELS: Record<SettingKey, string> = { bestelstop: 'Bestelstop', melding: 'Melding op de site' };

export interface SiteSettings {
  bestelstop: OrderStopSetting;
  melding: NoticeSetting;
}

/** Text shown to visitors while the order stop is on. */
export function orderStopMessage(s: OrderStopSetting): string {
  return s.message || DEFAULT_ORDER_STOP_MESSAGE;
}
