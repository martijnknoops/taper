import { notFound } from 'next/navigation';
import { env } from '@/lib/env';

/** /dev only exists where fake payments are allowed: locally and on Vercel previews, never on production (lib/env.ts). */
export default function DevLayout({ children }: { children: React.ReactNode }) {
  if (!env().mockCheckoutAllowed) notFound();
  return <main id="inhoud">{children}</main>;
}
