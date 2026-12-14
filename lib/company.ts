/**
 * Seller identification shown on /contact and in the legal pages (name, address, company number, VAT).
 * Which details are legally required exactly is part of the legal review (docs/lancering.md).
 * NOT INVENTED: every value is null until Martijn fills it in (CLAUDE.md: no made-up company details).
 * While a value is null, the site shows a visible "[in te vullen: …]" marker (components/site/Todo.tsx),
 * and the list in docs/lancering.md ("In te vullen door Martijn") tells what is still missing.
 */
export interface CompanyInfo {
  /** TODO(Martijn): legal name, e.g. the name of the sole proprietorship or company. */
  legalName: string | null;
  /** TODO(Martijn): registered office / business address. */
  address: string | null;
  /** TODO(Martijn): company number (KBO / ondernemingsnummer). */
  companyNumber: string | null;
  /** TODO(Martijn): VAT number, or the statement of the small-business VAT exemption. */
  vat: string | null;
  /** TODO(Martijn): public contact address (a working mailbox). */
  email: string | null;
}

export const COMPANY: CompanyInfo = {
  legalName: null,
  address: null,
  companyNumber: null,
  vat: null,
  email: null,
};
