/** Postal codes of the countries Taper delivers to. Small on purpose: the checkout form loads it in the browser. */
export const POSTAL_CODE = { BE: /^\d{4}$/, NL: /^\d{4}\s?[A-Za-z]{2}$/ } as const;

export const isPostalCode = (country: 'BE' | 'NL', code: string) => POSTAL_CODE[country].test(code.trim());
