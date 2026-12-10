import Link from 'next/link';

export default function HomePage() {
  return (
    <div className="band">
      <div className="wrap">
        <h1>Jouw race, aan de muur.</h1>
        <p className="slogan mt-3.5 text-[clamp(22px,2.4vw,28px)]">Rust is ook training.</p>
        <p className="mt-6 max-w-[46ch] text-lg">
          Taper maakt van je eigen route een poster, met je cijfers en een kort verhaal over jouw race of rit.
        </p>
        <Link href="/maak" className="btn">
          Maak je poster
        </Link>
      </div>
    </div>
  );
}
