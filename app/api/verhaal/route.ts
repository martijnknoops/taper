import { NextResponse } from 'next/server';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';
import { env } from '@/lib/env';
import { rateLimit } from '@/lib/security/rate-limit';
import { clientIp } from '@/lib/security/request';
import { storyRequestSchema, writeCheckedStory } from '@/lib/story/service';
import { templateStory } from '@/lib/story/template';

/**
 * POST /api/verhaal: { facts, tone, place, note, sport?, multi? } → { story, source }.
 * Receives ONLY computed facts (with several routes: per leg name, sport and facts), never the route or the file.
 */
export async function POST(req: Request) {
  if (isEtalage()) return etalageNotFound();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Ongeldig verzoek' }, { status: 400 });
  }
  const parsed = storyRequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Ongeldige gegevens' }, { status: 400 });

  const limit = await rateLimit('verhaal', await clientIp(), env().AI_MAX_REQUESTS_PER_HOUR, 3600);
  if (!limit.ok)
    return NextResponse.json({
      story: templateStory(parsed.data.facts, parsed.data.tone, parsed.data.multi, parsed.data.sport),
      source: 'sjabloon',
      notice: 'Je hebt het maximum aantal voorstellen voor dit uur bereikt. Hier is het sjabloonverhaal; je kan het zelf aanpassen.',
    });
  const result = await writeCheckedStory(parsed.data);
  return NextResponse.json({ ...result, remaining: limit.remaining });
}
