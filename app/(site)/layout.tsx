import { Header } from '@/components/site/Header';
import { Footer } from '@/components/site/Footer';
import { Analytics } from '@/components/site/Analytics';
import { analyticsEnabled } from '@/lib/analytics/service';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="inhoud">{children}</main>
      <Footer />
      {analyticsEnabled() && <Analytics />}
    </>
  );
}
