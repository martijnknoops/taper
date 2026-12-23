import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { currentAdmin } from '@/lib/admin/auth';
import { devLoginAllowed, env } from '@/lib/env';
import { devLoginAction } from '@/app/beheer/actions';
import { LoginCodeForm } from '@/components/admin/LoginCodeForm';
import { DEV_CODE, devAdminEmail } from '@/lib/integrations/auth/mock';

export const metadata: Metadata = { title: 'Beheer: inloggen', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (await currentAdmin()) redirect('/beheer/bestellingen');
  const live = env().modes.auth === 'live';
  return (
    <section className="band">
      <div className="wrap max-w-[460px]">
        <h1 className="mb-6 text-[clamp(28px,4vw,40px)]">Beheer</h1>
        {live ? (
          <>
            <p className="muted">Vul je e-mailadres in, dan mailen we je een code van 6 cijfers. Alleen adressen uit ADMIN_EMAILS krijgen toegang.</p>
            <LoginCodeForm />
          </>
        ) : devLoginAllowed() ? (
          <>
            <p className="concept-mark mb-4">Lokaal zonder Supabase-sleutels: je logt in met de dev-login als {devAdminEmail()}.</p>
            <form action={devLoginAction}>
              <button className="btn">Dev-login</button>
            </form>
            <p className="muted mt-8">Of probeer de inlogcode uit. Er gaat geen mail weg; de code is hier altijd {DEV_CODE}.</p>
            <LoginCodeForm />
          </>
        ) : (
          <p role="alert">Het beheer is hier niet beschikbaar: de Supabase-sleutels ontbreken.</p>
        )}
      </div>
    </section>
  );
}
