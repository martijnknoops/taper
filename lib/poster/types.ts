import type { Format, Frame, Paper } from '@/lib/pricing';

export const POSTER_STYLES = ['basis', 'nachtrit', 'baanronde', 'bospad', 'ochtendloop'] as const;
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

/** Everything needed to draw a poster. Stored with each order item (JSON). */
export interface PosterConfig {
  version: 1;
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
