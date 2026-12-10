import { z } from 'zod';
import { ai } from '@/lib/integrations/ai';
import type { RouteFacts } from '@/lib/poster/types';
import { TONES } from '@/lib/poster/types';
import { checkStory } from './check';
import { templateStory } from './template';

/** Validates incoming facts strictly: the AI only ever sees numbers inside sane bounds. */
export const factsSchema = z.object({
  distanceM: z.number().int().min(500).max(1_000_000),
  durationS: z.number().int().min(1).max(14 * 24 * 3600).nullable(),
  avgSecPerKm: z.number().min(1).max(36_000).nullable(),
  isRide: z.boolean(),
  elevationGainM: z.number().int().min(0).max(100_000).nullable(),
  kmSplits: z.array(z.number().min(0).max(100_000)).max(1000),
  fastestKm: z.number().int().min(1).max(1000).nullable(),
  slowestKm: z.number().int().min(1).max(1000).nullable(),
  firstHalfSecPerKm: z.number().min(0).max(100_000).nullable(),
  secondHalfSecPerKm: z.number().min(0).max(100_000).nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
}) satisfies z.ZodType<RouteFacts>;

export const storyRequestSchema = z.object({
  facts: factsSchema,
  tone: z.enum(TONES),
  place: z.string().trim().max(70).default(''),
  note: z.string().trim().max(200).default(''),
});

export type StorySource = 'ai' | 'sjabloon';

/** Asks the AI, checks every number, and falls back to the template story on any doubt or error. */
export async function writeCheckedStory(input: z.infer<typeof storyRequestSchema>): Promise<{ story: string; source: StorySource; reason?: string }> {
  const fallback = templateStory(input.facts, input.tone);
  const provider = ai();
  if (provider.mode === 'mock') return { story: fallback, source: 'sjabloon' };
  try {
    const text = (await provider.writeStory(input)).replace(/\s+/g, ' ').trim();
    const check = checkStory(text, input.facts, input.place, input.note);
    if (!check.ok) {
      console.warn(`[verhaal] AI-tekst afgekeurd: ${check.problems.join('; ')}`);
      return { story: fallback, source: 'sjabloon', reason: 'controle' };
    }
    return { story: text, source: 'ai' };
  } catch (e) {
    console.warn(`[verhaal] AI mislukt: ${e instanceof Error ? e.message : e}`);
    return { story: fallback, source: 'sjabloon', reason: 'fout' };
  }
}
