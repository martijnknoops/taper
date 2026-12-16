import type { LegSport, MultiKind, PosterSport, RouteFacts, Tone } from '@/lib/poster/types';

/** Several routes on one poster: per leg its name, sport and facts (never its route), plus the transitions. */
export interface StoryMulti {
  kind: MultiKind;
  legs: { name: string; sport: LegSport; facts: RouteFacts }[];
  transitions: (number | null)[];
}

/** The ONLY data the AI gets: computed facts plus a few words from the customer. Never the route itself. */
export interface StoryRequest {
  facts: RouteFacts;
  tone: Tone;
  place: string;
  /** Optional note from the customer, e.g. "eerste marathon, regen". Max 200 chars. */
  note: string;
  /** One route: the chosen sport, so the words fit (no "liep" for a walk or a ride). */
  sport?: PosterSport;
  /** Only with several routes; `facts` then holds the totals. */
  multi?: StoryMulti;
}

export interface AiProvider {
  readonly mode: 'mock' | 'live';
  /** Returns raw story text. The caller checks every number (lib/story/check.ts). */
  writeStory(req: StoryRequest): Promise<string>;
}
