/** Number formatting shared by poster, story and checks (Dutch notation). */

/** 1:41:07 or 48:03 */
export function fmtTime(seconds: number): string {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const x = s % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(x).padStart(2, '0');
}

/** Pace 4:47 (min:sec per km) */
export function fmtPace(secPerKm: number): string {
  const s = Math.round(secPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 21,1 (one decimal, Dutch comma) */
export function fmtKm(metres: number): string {
  return (metres / 1000).toFixed(1).replace('.', ',');
}

/** km/u with one decimal */
export function fmtSpeed(secPerKm: number): string {
  return (3600 / secPerKm).toFixed(1).replace('.', ',');
}

/** "4:47/km" for runs, "27,3 km/u" for rides */
export function fmtPer(isRide: boolean, secPerKm: number): string {
  return isRide ? `${fmtSpeed(secPerKm)} km/u` : `${fmtPace(secPerKm)}/km`;
}
