import { isEtalage } from '@/lib/site-mode';
import { ContactForm } from './ContactForm';

/** The contact form, or in the showcase (SITE_MODE=etalage) a short text instead. No e-mail address until Martijn confirms one. */
export function Contact() {
  if (!isEtalage()) return <ContactForm />;
  return (
    <div className="blk max-w-[560px]" data-testid="contact-binnenkort">
      <p className="m-0 font-semibold">Contact opnemen kan binnenkort.</p>
    </div>
  );
}
