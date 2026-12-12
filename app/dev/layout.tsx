import { notFound } from 'next/navigation';
import { isEtalage } from '@/lib/site-mode';

export default function DevLayout({ children }: { children: React.ReactNode }) {
  if (isEtalage()) notFound();
  return <main id="inhoud">{children}</main>;
}
