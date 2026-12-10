import type { RouteFacts, Tone } from '@/lib/poster/types';

/** The ONLY data the AI gets: computed facts plus a few words from the customer. Never the route itself. */
export interface StoryRequest {
  facts: RouteFacts;
  tone: Tone;
  place: string;
  /** Optional note from the customer, e.g. "eerste marathon, regen". Max 200 chars. */
  note: string;
}

export interface AiProvider {
  readonly mode: 'mock' | 'live';
  /** Returns raw story text. The caller checks every number (lib/story/check.ts). */
  writeStory(req: StoryRequest): Promise<string>;
}
