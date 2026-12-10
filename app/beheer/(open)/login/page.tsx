import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { currentAdmin } from '@/lib/admin/auth';
import { devLoginAllowed, env } from '@/lib/env';
import { devLoginAction } from '@/app/beheer/actions';
import { MagicLinkForm } from '@/components/admin/MagicLinkForm';
import { devAdminEmail } from '@/lib/integrations/auth/mock';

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
            <p className="muted">Log in met je e-mailadres. Alleen adressen uit ADMIN_EMAILS krijgen toegang.</p>
            <MagicLinkForm />
          </>
        ) : devLoginAllowed() ? (
          <>
            <p className="concept-mark mb-4">Lokaal zonder Supabase-sleutels: je logt in met de dev-login als {devAdminEmail()}.</p>
            <form action={devLoginAction}>
              <button className="btn">Dev-login</button>
            </form>
          </>
        ) : (
          <p role="alert">Het beheer is hier niet beschikbaar: de Supabase-sleutels ontbreken.</p>
        )}
      </div>
    </section>
  );
}
