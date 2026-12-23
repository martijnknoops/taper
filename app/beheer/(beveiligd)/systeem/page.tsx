import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { env } from '@/lib/env';
import { PARTNER_NAMES } from '@/lib/integrations/print';
import { gelatoLossWarning } from '@/lib/print/margin';
import { recentPageViews } from '@/lib/analytics/service';
import { bypassApplies, printumoWebhookUrl, webhookUrl, redactUrl } from '@/lib/webhooks';
import { databaseLabelText, describeDatabaseUrl, supabaseProjectRef } from '@/lib/db-label';

export const metadata: Metadata = { title: 'Beheer: systeem', robots: { index: false } };

/** Effective modes. Shows only whether a key is set, never its value. */
export default async function SystemPage() {
  await requireAdmin();
  const e = env();
  const views = e.modes.analytics === 'live' ? await recentPageViews(30) : [];
  // Which database and Supabase project this deployment uses (preview and production each have their own since
  // 21 December 2026). Host and project ref only: never the user name or password.
  const db = describeDatabaseUrl(e.DATABASE_URL);
  const supabaseRef = supabaseProjectRef(e.NEXT_PUBLIC_SUPABASE_URL);
  const mismatch = !!(db?.ref && supabaseRef && db.ref !== supabaseRef);
  const loss = gelatoLossWarning(e);
  const warnings = loss ? [...e.warnings, loss] : e.warnings;
  const rows: [string, string, string, boolean][] = [
    ['Site (winkel of etalage)', 'SITE_MODE', e.modes.site, true],
    ['Winkel', 'SHOP_MODE', e.modes.shop, true],
    ['Betalingen (Mollie)', 'PAYMENTS_MODE', e.modes.payments, !!e.MOLLIE_API_KEY],
    ['Mails (Resend)', 'EMAIL_MODE', e.modes.email, !!e.RESEND_API_KEY],
    [`Drukker (${PARTNER_NAMES[e.printPartner]})`, 'PRINT_MODE', e.modes.print, e.printPartner === 'printumo' ? !!e.PRINTUMO_API_KEY : !!e.GELATO_API_KEY],
    ['AI-verhaal (Claude)', 'AI_MODE', e.modes.ai, !!e.ANTHROPIC_API_KEY],
    ['Beheerlogin (Supabase)', '–', e.modes.auth, !!e.NEXT_PUBLIC_SUPABASE_ANON_KEY],
    ['Bestandsopslag (Supabase)', '–', e.modes.storage, !!e.SUPABASE_SERVICE_ROLE_KEY],
    ['Database', 'DATABASE_URL', e.modes.database, !!e.DATABASE_URL],
    ['Analytics', 'ANALYTICS_MODE', e.modes.analytics, true],
    [`Tracking (Google Tag Manager${e.cmp ? `, ${e.cmp}` : ''})`, 'TRACKING_MODE', e.modes.tracking, !!e.gtmId],
  ];
  return (
    <div className="mx-auto max-w-[900px]">
      <h1 className="text-[32px]">Systeem</h1>
      <table className="tbl mt-5" data-testid="modi">
        <thead>
          <tr>
            <th>Onderdeel</th>
            <th>Schakelaar</th>
            <th>Effectieve modus</th>
            <th>Sleutel ingesteld</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, key, mode, hasKey]) => (
            <tr key={label}>
              <td>{label}</td>
              <td className="font-mono text-[13px]">{key}</td>
              <td>
                <span className="pill">{mode}</span>
              </td>
              <td>{hasKey ? 'ja' : 'nee'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="blk mt-5" data-testid="omgeving">
        <h2 className="mb-2 text-lg">Omgeving en webhooks</h2>
        <ul className="m-0 grid gap-1 pl-5" style={{ listStyle: 'disc' }}>
          <li>Vercel: {e.platform.vercel ? `ja (${e.platform.vercelEnv ?? 'onbekend'})` : 'nee (lokaal)'}</li>
          <li data-testid="database-host">
            Database: {db ? databaseLabelText(db) : 'lokale PGlite in .data/ (geen DATABASE_URL)'}
          </li>
          <li data-testid="supabase-project">
            Supabase-project (login en bestanden): {supabaseRef ?? 'geen'}
            {mismatch && <strong> Let op: dat is een ander project dan de database.</strong>}
          </li>
          {/* Recipients are not secrets: showing the address is fine (decided 21 December 2026). */}
          <li data-testid="ontvanger-intern">Interne meldingen: {e.ADMIN_NOTIFY_EMAIL ?? 'niet ingesteld'}</li>
          <li data-testid="ontvanger-contact">
            Contactformulier:{' '}
            {e.CONTACT_EMAIL ??
              `terugval op interne meldingen (${e.ADMIN_NOTIFY_EMAIL ?? 'niet ingesteld: er gaat geen mail naar Taper'})`}
          </li>
          <li data-testid="drukker-actief">
            Actieve drukker: {PARTNER_NAMES[e.printPartner]}
            {e.printPartner === 'printumo' && (e.platform.vercelEnv === 'production' ? ' (echte orders, pas na je bevestiging)' : ' (test met een sandbox-sleutel)')}
          </li>
          <li>Nep-betaalpagina /dev/betaling: {e.mockCheckoutAllowed ? 'beschikbaar' : 'niet beschikbaar'}</li>
          <li>CRON_SECRET (dagelijkse taken voor geplande cadeaubonnen en de status bij Printumo, alleen op productie): {e.CRON_SECRET ? 'ingesteld' : 'niet ingesteld'}</li>
          <li>Bypass van Vercel in de webhook-URL: {bypassApplies(e) ? 'ja' : 'nee'}</li>
          <li>
            Webhook Mollie: <code className="break-all">{redactUrl(webhookUrl('/api/webhooks/mollie', e))}</code>
          </li>
          <li>
            Webhook Gelato (zet je zelf in het Gelato-dashboard, met je eigen geheimen in plaats van ***):{' '}
            <code className="break-all">{redactUrl(webhookUrl('/api/webhooks/gelato', e))}</code>
          </li>
          <li data-testid="webhook-printumo">
            Webhook Printumo ({e.printModes.printumo === 'mock' ? 'staat uit: Printumo is hier niet gekoppeld' : printumoWebhookUrl(e) ? 'wordt per order meegestuurd, je hoeft bij Printumo niets in te stellen; gecontroleerd met de API-sleutel' : 'gaat hier niet mee: de sandbox stuurt geen webhooks'}):{' '}
            <code className="break-all">{redactUrl(webhookUrl('/api/webhooks/printumo', e))}</code>
          </li>
        </ul>
      </div>
      {warnings.length > 0 && (
        <div className="blk mt-5" data-testid="waarschuwingen">
          <h2 className="mb-2 text-lg">Waarschuwingen</h2>
          <ul className="m-0">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="blk mt-5">
        <h2 className="mb-2 text-lg">Paginabezoeken (laatste 30 dagen)</h2>
        {e.modes.analytics !== 'live' ? (
          <p className="muted m-0">Analytics staat uit (ANALYTICS_MODE=off). Er wordt niets geteld.</p>
        ) : (
          <table className="tbl">
            <tbody>
              {views.map((v) => (
                <tr key={v.path}>
                  <td>{v.path}</td>
                  <td className="text-right">{v.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="muted mb-0 mt-2 text-[13px]">Zonder cookies: alleen dag, pagina en aantal. Geen IP-adressen of bezoekers-id.</p>
      </div>
      <p className="muted mt-5 text-sm">Live-schakelaars pas je aan in Vercel (en lokaal in .env.local), niet hier.</p>
    </div>
  );
}
