import type { ReactNode } from 'react';
import { COMPANY } from '@/lib/company';

/**
 * Marks information that is not known yet (phase 12: "[in te vullen]" on the site, so it stands out in the preview).
 * Never filled in by Claude Code; the full list is in docs/lancering.md ("In te vullen door Martijn").
 * `voorbeeld` is an example sentence that shows what kind of text belongs here.
 */
export function Todo({ children, voorbeeld }: { children: ReactNode; voorbeeld?: string }) {
  return (
    <mark className="rounded bg-geel/60 px-1 text-inkt-vast [box-decoration-break:clone]" data-todo>
      [in te vullen: {children}]{voorbeeld ? <span className="italic"> bv. &ldquo;{voorbeeld}&rdquo;</span> : null}
    </mark>
  );
}

/** The public contact address, or a visible marker while it is not known (lib/company.ts). */
export function ContactEmail() {
  if (!COMPANY.email) return <Todo>e-mailadres voor klanten</Todo>;
  return <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>;
}
