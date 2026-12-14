import { ZONE3_ENABLED } from '@/lib/features';

const ALL_NAV = [
  { href: '/maak', label: 'Maak je poster' },
  { href: '/zone-2', label: 'Zone 2' },
  { href: '/zone-3', label: 'Zone 3' },
  { href: '/cadeau', label: 'Cadeau' },
  { href: '/wedstrijden', label: 'Wedstrijden' },
  { href: '/over', label: 'Over Taper' },
  { href: '/vragen', label: 'Vragen' },
] as const;

/** Main menu. Zone 3 only while ZONE3_ENABLED is on (parked in phase 11b). */
export const MAIN_NAV = ALL_NAV.filter((l) => ZONE3_ENABLED || l.href !== '/zone-3');
