import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Maak je poster' };

// Replaced by the editor in phase 3.
export default function MaakPage() {
  return (
    <section className="band">
      <div className="wrap">
        <h1>Maak je poster</h1>
        <p className="muted">De editor volgt.</p>
      </div>
    </section>
  );
}
