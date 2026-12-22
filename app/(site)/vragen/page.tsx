import type { Metadata } from 'next';
import Link from 'next/link';
import { pageMetadata } from '@/lib/page-meta';
import { faq } from '@/content/vragen';
import { isEtalage } from '@/lib/site-mode';
import { faqPageJsonLd } from '@/lib/structured-data';
import { JsonLd } from '@/components/site/JsonLd';
import { ShortFacts } from '@/components/site/ShortFacts';

export const metadata: Metadata = pageMetadata('/vragen');

export default function VragenPage() {
  return (
    <section className="band">
      <JsonLd data={faqPageJsonLd()} />
      <div className="wrap">
        <h1>Veelgestelde vragen</h1>
        <ShortFacts className="mt-4 max-w-[68ch]" />
        <div className="mt-6 max-w-[820px]">
          {faq(isEtalage()).map(({ question, answer }, i) => (
            <details key={question} open={i === 0} className="border-b border-rule">
              <summary className="cursor-pointer py-[18px] text-lg font-semibold">{question}</summary>
              <p className="muted max-w-[68ch]">
                {answer.map((part, j) =>
                  typeof part === 'string' ? (
                    part
                  ) : (
                    <Link key={j} href={part.href}>
                      {part.text}
                    </Link>
                  ),
                )}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
