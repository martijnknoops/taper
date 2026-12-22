/**
 * Seller identification shown on /contact and in the legal pages (name, address, company number, VAT, court, phone).
 * Which details are legally required exactly is part of the legal review (docs/lancering.md).
 * NOT INVENTED: values were confirmed by Martijn on 21 December 2026 (docs/opdrachten/bedrijfsgegevens-2026-12-21.md).
 * A value that is null shows a visible "[in te vullen: …]" marker on the site (components/site/Todo.tsx).
 */
export interface CompanyInfo {
  /** Legal name of the company. */
  legalName: string | null;
  /** Registered office / business address. */
  address: string | null;
  /** Company number (KBO / ondernemingsnummer). */
  companyNumber: string | null;
  /** VAT number. */
  vat: string | null;
  /** Public contact address (a working mailbox). */
  email: string | null;
  /** Public phone number, written as Martijn gave it (required for online sales, next to the e-mail address). */
  phone: string | null;
  /** Court of the registered office (required for a company). TODO(Martijn): still to be checked (launch checklist). */
  court: string | null;
}

export const COMPANY: CompanyInfo = {
  legalName: 'martijnknoops.be BV',
  address: 'Elf-Septemberlaan 54, 3660 Oudsbergen',
  companyNumber: '0671.734.797',
  vat: 'BE0671.734.797',
  email: 'info@taper.be',
  phone: '0032475916609',
  court: 'Ondernemingsrechtbank Antwerpen, afdeling Hasselt',
};
