import type { Format, Frame, Paper } from '@/lib/pricing';

export const POSTER_STYLES = ['basis', 'nachtrit', 'baanronde', 'bospad', 'ochtendloop', 'antraciet'] as const;
export type PosterStyle = (typeof POSTER_STYLES)[number];
export const POSTER_FONTS = ['auto', 'sportief', 'klassiek', 'strak'] as const;
export type PosterFont = (typeof POSTER_FONTS)[number];
export const ROUTE_COLOURS = ['tempo', 'hoogte', 'effen'] as const;
export type RouteColour = (typeof ROUTE_COLOURS)[number];
export const LINE_WIDTHS = ['fijn', 'normaal', 'dik'] as const;
export type LineWidth = (typeof LINE_WIDTHS)[number];
export const TEXTURES = ['auto', 'punten', 'lijnen', 'raster', 'leeg'] as const;
export type Texture = (typeof TEXTURES)[number];
export const TONES = ['nuchter', 'trots', 'kort'] as const;
export type Tone = (typeof TONES)[number];

/** Poster collections (phase 11). Zone 2: the route on a map. Zone 3: art from the elevation profile. */
export const COLLECTIONS = ['zone2', 'zone3'] as const;
export type Collection = (typeof COLLECTIONS)[number];
export const ORIENTATIONS = ['staand', 'liggend'] as const;
export type Orientation = (typeof ORIENTATIONS)[number];
export const ZONE3_STYLES = ['lijnen', 'ringen'] as const;
export type Zone3Style = (typeof ZONE3_STYLES)[number];
export const ZONE3_BACKGROUNDS = ['licht', 'donker'] as const;
export type Zone3Background = (typeof ZONE3_BACKGROUNDS)[number];
export const ZONE3_LINES = { min: 20, max: 80, default: 40 } as const;
/** Visual exaggeration of the elevation lines. 1 = automatic. Never changes the numbers on the poster. */
export const ZONE3_GAIN = { min: 1, max: 8, default: 1 } as const;

export interface Zone3Options {
  style: Zone3Style;
  /** Number of stacked lines or rings. */
  lines: number;
  gain: number;
  background: Zone3Background;
  /** Small outline of the route next to the title. */
  silhouette: boolean;
}

export const DEFAULT_ZONE3: Zone3Options = { style: 'lijnen', lines: ZONE3_LINES.default, gain: ZONE3_GAIN.default, background: 'licht', silhouette: false };

/** Several routes on one print (phase 11): parts of one race (triathlon) or stages (multi-day). */
export const MULTI_KINDS = ['onderdelen', 'etappes'] as const;
export type MultiKind = (typeof MULTI_KINDS)[number];
/** Zone 2 with stages: everything on one map, or a grid with one small map per stage. */
export const MULTI_LAYOUTS = ['kaart', 'raster'] as const;
export type MultiLayout = (typeof MULTI_LAYOUTS)[number];
/** Sports a customer can choose (phase 15). No skiing or snowboarding: lifts make the numbers misleading. */
export const POSTER_SPORTS = ['wandelen', 'lopen', 'fietsen', 'zwemmen'] as const;
export type PosterSport = (typeof POSTER_SPORTS)[number];
export const LEG_SPORTS = [...POSTER_SPORTS, 'anders'] as const;
export type LegSport = (typeof LEG_SPORTS)[number];

export interface PosterLeg {
  name: string;
  sport: LegSport;
  /** This leg is route.points[from .. to-1]. Legs are contiguous and in order. */
  from: number;
  to: number;
  /** Measured on the complete file of this leg, before trimming. */
  facts: RouteFacts;
  trimmedStartM: number;
  trimmedEndM: number;
}

export interface PosterMulti {
  kind: MultiKind;
  layout: MultiLayout;
  legs: PosterLeg[];
  /** Seconds between the end of leg i and the start of leg i+1 (T1, T2, …). null when the times do not allow it. Parts only. */
  transitions: (number | null)[];
}

/**
 * A route point in local metres, relative to an arbitrary origin (NOT lat/lon):
 * [x (east), y (south), elevation m | null, cumulative distance m, seconds since start | null]
 * We never store absolute coordinates: only the shape of the trimmed route.
 */
export type RoutePoint = [number, number, number | null, number, number | null];

/** Facts computed in the browser from the full file. The AI story only ever sees these. */
export interface RouteFacts {
  distanceM: number;
  durationS: number | null;
  /** Average seconds per km (null without times). */
  avgSecPerKm: number | null;
  isRide: boolean;
  elevationGainM: number | null;
  /** Seconds per full km. */
  kmSplits: number[];
  fastestKm: number | null;
  slowestKm: number | null;
  /** Full km with the most climbing, and how much (phase 15; missing in older orders). Shown for walks. */
  steepestKm?: number | null;
  steepestKmGainM?: number | null;
  firstHalfSecPerKm: number | null;
  secondHalfSecPerKm: number | null;
  /** ISO date (YYYY-MM-DD) of the activity start, if the file had times. */
  date: string | null;
}

export interface PosterTexts {
  title: string;
  sub: string;
  name: string;
  msg: string;
  story: string;
  /** Short label for the start marker (demo routes only). */
  start?: string;
}

export interface PosterOptions {
  style: PosterStyle;
  font: PosterFont;
  colour: RouteColour;
  width: LineWidth;
  texture: Texture;
  titlePos: 'boven' | 'onder';
  marks: boolean;
  kms: boolean;
  profile: boolean;
  showDist: boolean;
  showTime: boolean;
  showPace: boolean;
  showGain: boolean;
  showStory: boolean;
}

export interface PosterRoute {
  points: RoutePoint[];
  /** Metres removed at start and end for privacy (0 for demo routes). */
  trimmedM: number;
  /** Demo routes use invented data and are not trimmed. */
  demo: boolean;
}

/**
 * Everything needed to draw a poster. Stored with each order item (JSON).
 * Phase 11 added optional fields; a config without them is a single-route Zone 2 poster, portrait (older orders).
 * With `multi`, route.points holds all legs one after the other (one shared frame, distance keeps counting) and
 * `facts` holds the totals.
 */
export interface PosterConfig {
  version: 1;
  collection?: Collection;
  orientation?: Orientation;
  zone3?: Zone3Options;
  /** One route: the sport the customer chose (phase 15). Missing in older orders and the example posters. */
  sport?: PosterSport;
  multi?: PosterMulti;
  options: PosterOptions;
  texts: PosterTexts;
  tone: Tone;
  storySource: 'ai' | 'sjabloon' | 'klant';
  route: PosterRoute;
  facts: RouteFacts;
}

export interface PosterProduct {
  format: Format;
  paper: Paper;
  frame: Frame;
}

export const DEFAULT_OPTIONS: PosterOptions = {
  style: 'basis',
  font: 'auto',
  colour: 'tempo',
  width: 'normaal',
  texture: 'auto',
  titlePos: 'boven',
  marks: true,
  kms: false,
  profile: false,
  showDist: true,
  showTime: true,
  showPace: true,
  showGain: true,
  showStory: true,
};

export const collectionOf = (c: Pick<PosterConfig, 'collection'>): Collection => c.collection ?? 'zone2';
export const orientationOf = (c: Pick<PosterConfig, 'orientation'>): Orientation => c.orientation ?? 'staand';
export const zone3Of = (c: Pick<PosterConfig, 'zone3'>): Zone3Options => ({ ...DEFAULT_ZONE3, ...c.zone3 });
