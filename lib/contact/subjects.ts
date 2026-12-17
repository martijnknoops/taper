/** Subjects of the contact form (phase 18). Pure: used by the form, the server and /beheer. */
export const CONTACT_SUBJECTS = {
  bestelling: 'Vraag over een bestelling',
  cadeaubon: 'Cadeaubon',
  samenwerking: 'Samenwerking (wedstrijd of club)',
  anders: 'Iets anders',
} as const;

export type ContactSubject = keyof typeof CONTACT_SUBJECTS;
export const CONTACT_SUBJECT_KEYS = Object.keys(CONTACT_SUBJECTS) as [ContactSubject, ...ContactSubject[]];
