/** A point straight from a GPX/FIT file. Only ever exists in the browser's memory. */
export interface RawPoint {
  lat: number;
  lon: number;
  ele: number | null;
  /** epoch ms */
  time: number | null;
}

export type FileSport = 'walk' | 'run' | 'ride' | 'swim';

/** One leg of a multisport file (e.g. the swim of a triathlon recorded as one activity). */
export interface ParsedLeg {
  points: RawPoint[];
  sport: FileSport | null;
}

export interface ParsedFile {
  points: RawPoint[];
  name: string;
  sport: FileSport | null;
  /** Only for a multisport FIT with at least two legs that have GPS. */
  legs?: ParsedLeg[];
}

export class RouteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RouteError';
  }
}
