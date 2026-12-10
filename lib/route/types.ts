/** A point straight from a GPX/FIT file. Only ever exists in the browser's memory. */
export interface RawPoint {
  lat: number;
  lon: number;
  ele: number | null;
  /** epoch ms */
  time: number | null;
}

export interface ParsedFile {
  points: RawPoint[];
  name: string;
  sport: 'run' | 'ride' | 'swim' | null;
}

export class RouteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RouteError';
  }
}
