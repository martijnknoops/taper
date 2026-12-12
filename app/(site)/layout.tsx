import { Header } from '@/components/site/Header';
import { Footer } from '@/components/site/Footer';
import { Analytics } from '@/components/site/Analytics';
import { SiteNotice } from '@/components/site/SiteNotice';
import { analyticsEnabled } from '@/lib/analytics/service';
import { publicSettings } from '@/lib/settings/public';

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const settings = await publicSettings();
  return (
    <>
      <SiteNotice notice={settings.melding} />
      <Header />
      <main id="inhoud">{children}</main>
      <Footer />
      {analyticsEnabled() && <Analytics />}
    </>
  );
}
