import Link from 'next/link';
import { Header } from '@/components/site/Header';
import { Footer } from '@/components/site/Footer';

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="inhoud" className="band">
        <div className="wrap max-w-[640px]">
          <p className="muted font-titel text-xl font-bold">404</p>
          <h1 className="text-[clamp(32px,5vw,52px)]">Deze pagina bestaat niet</h1>
          <p className="mt-4 text-lg">Misschien is de link verouderd of zat er een typfout in. Geen nood: ook een omweg telt mee.</p>
          <div className="flex flex-wrap gap-3">
            <Link className="btn" href="/">
              Naar de homepage
            </Link>
            <Link className="btn btn-alt" href="/maak">
              Maak je poster
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
