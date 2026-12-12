import { notFound } from 'next/navigation';
import { isEtalage } from '@/lib/site-mode';

/** No admin area in the showcase (SITE_MODE=etalage): every /beheer page is a 404. proxy.ts does the same earlier. */
export default function BeheerRootLayout({ children }: { children: React.ReactNode }) {
  if (isEtalage()) notFound();
  return children;
}
