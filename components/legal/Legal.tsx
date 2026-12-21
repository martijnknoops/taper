import type { ReactNode } from 'react';
import { COMPANY } from '@/lib/company';
import { ContactEmail, Todo } from '@/components/site/Todo';

export { Todo, ContactEmail };

/** Layout for the legal pages. They are DRAFTS until Martijn has them checked by a lawyer (STAPPENPLAN fase 7). */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <section className="band">
      <div className="wrap max-w-[760px]">
        <p className="concept-mark mb-6" role="note" data-testid="concept">
          <strong>Concept, nog niet juridisch nagekeken.</strong> Deze tekst is een voorstel en moet door een jurist gecontroleerd worden voor
          Taper echt verkoopt. Gegevens met &ldquo;[in te vullen]&rdquo; zijn nog niet ingevuld.
        </p>
        <h1 className="text-[clamp(30px,4.4vw,48px)]">{title}</h1>
        <p className="muted mt-2 text-sm">Versie: concept van {updated}</p>
        <div className="legal mt-8 grid gap-1 text-[17px] leading-relaxed">{children}</div>
      </div>
    </section>
  );
}

export function H({ children }: { children: ReactNode }) {
  return <h2 className="mb-2 mt-6 text-[22px]">{children}</h2>;
}

/** Seller identification. Values come from lib/company.ts; unknown ones show "[in te vullen: …]". */
export function CompanyDetails() {
  return (
    <ul className="m-0 pl-5" data-testid="bedrijfsgegevens">
      <li>Naam: Taper ({COMPANY.legalName ?? <Todo>juridische naam of naam van de eenmanszaak</Todo>})</li>
      <li>Adres: {COMPANY.address ?? <Todo>maatschappelijke zetel of vestigingsadres</Todo>}</li>
      <li>Ondernemingsnummer (KBO): {COMPANY.companyNumber ?? <Todo>ondernemingsnummer</Todo>}</li>
      <li>Btw: {COMPANY.vat ?? <Todo>btw-nummer of vermelding van de vrijstellingsregeling voor kleine ondernemingen</Todo>}</li>
      <li>Ondernemingsrechtbank: {COMPANY.court ?? <Todo>ondernemingsrechtbank van de zetel</Todo>}</li>
      <li>
        Telefoon: {COMPANY.phone ? <a href={`tel:${COMPANY.phone.replace(/^00/, '+')}`}>{COMPANY.phone}</a> : <Todo>telefoonnummer</Todo>}
      </li>
      <li>
        E-mail: <ContactEmail />
      </li>
    </ul>
  );
}
