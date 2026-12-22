import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { AdminForm } from '@/components/admin/AdminForm';
import { saveGiftCardSettingAction, saveNoticeAction, saveOrderStopAction } from '@/app/beheer/actions';
import { readSettings, recentSettingsEvents } from '@/lib/settings/service';
import { formatEuro } from '@/lib/pricing';
import { DEFAULT_ORDER_STOP_MESSAGE, SETTING_LABELS, type SettingKey } from '@/lib/settings/schema';

export const metadata: Metadata = { title: 'Beheer: instellingen', robots: { index: false } };

const fmt = new Intl.DateTimeFormat('nl-BE', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Europe/Brussels' });

/** Human-readable summary of a stored setting value for the change log. */
function describe(key: string, v: unknown): string {
  if (!v || typeof v !== 'object') return '–';
  const o = v as Record<string, unknown>;
  if (key === 'cadeaubon') return `${o.minCents === null ? 'niet te koop' : `van ${formatEuro(Number(o.minCents))} tot ${formatEuro(Number(o.maxCents))}`}, ${o.validMonths} maanden geldig`;
  const state = o.enabled ? 'aan' : 'uit';
  if (key === 'bestelstop') return `${state}${o.message ? `: "${o.message}"` : ''}`;
  if (key === 'melding') return `${state}${o.text ? `: "${o.text}"` : ''}${o.link ? ` (link ${o.link})` : ''}`;
  return JSON.stringify(v);
}

/**
 * Operational switches only (decision Martijn, 12-12-2026). Prices, *_MODE switches, keys and tracking are NOT set here:
 * prices via docs/prijzen-aanpassen.md, the rest via the environment variables in Vercel.
 */
export default async function SettingsPage() {
  await requireAdmin();
  const [s, events] = await Promise.all([readSettings(), recentSettingsEvents(50)]);
  return (
    <div className="mx-auto grid max-w-[900px] gap-5">
      <h1 className="text-[32px]">Instellingen</h1>

      <section className="blk" data-testid="instelling-bestelstop">
        <h2 className="mb-1 text-lg">Bestelstop</h2>
        <p className="muted mt-0 text-sm">
          Staat de stop aan, dan kunnen bezoekers nog wel een poster ontwerpen, maar niet bestellen of (opnieuw) betalen. Betalingen die al
          bezig zijn, worden gewoon verwerkt.
        </p>
        <AdminForm action={saveOrderStopAction}>
          <label className="tog">
            <input type="checkbox" name="enabled" defaultChecked={s.bestelstop.enabled} />
            Bestelstop aan
          </label>
          <div className="fld">
            <label htmlFor="bestelstop-message">Tekst voor bezoekers (max. 300 tekens)</label>
            <textarea id="bestelstop-message" name="message" maxLength={300} defaultValue={s.bestelstop.message} placeholder={DEFAULT_ORDER_STOP_MESSAGE} />
            <small>Leeg = &ldquo;{DEFAULT_ORDER_STOP_MESSAGE}&rdquo;</small>
          </div>
          <button className="btn btn-sm w-fit" type="submit">
            Bestelstop opslaan
          </button>
        </AdminForm>
      </section>

      <section className="blk" data-testid="instelling-melding">
        <h2 className="mb-1 text-lg">Melding op de site</h2>
        <p className="muted mt-0 text-sm">Een korte tekst bovenaan elke publieke pagina, onder de testbanner.</p>
        <AdminForm action={saveNoticeAction}>
          <label className="tog">
            <input type="checkbox" name="enabled" defaultChecked={s.melding.enabled} />
            Melding tonen
          </label>
          <div className="fld">
            <label htmlFor="melding-text">Tekst (max. 200 tekens)</label>
            <input id="melding-text" name="text" maxLength={200} defaultValue={s.melding.text} />
          </div>
          <div className="fld">
            <label htmlFor="melding-link">Link (optioneel)</label>
            <input id="melding-link" name="link" maxLength={500} defaultValue={s.melding.link} placeholder="https://… of /zone-2" />
            <small>Alleen een https://-link of een interne link die met / begint.</small>
          </div>
          <button className="btn btn-sm w-fit" type="submit">
            Melding opslaan
          </button>
        </AdminForm>
      </section>

      <section className="blk" data-testid="instelling-cadeaubon">
        <h2 className="mb-1 text-lg">Cadeaubon</h2>
        <p className="muted mt-0 text-sm">
          De koper kiest zelf een bedrag tussen het minimum en het maximum. Laat je beide leeg, dan is de cadeaubon niet te koop. Een nieuwe geldigheid geldt
          alleen voor bonnen die daarna gekocht worden.
        </p>
        <AdminForm action={saveGiftCardSettingAction}>
          <div className="grid items-start gap-3 sm:grid-cols-3">
            <div className="fld m-0">
              <label htmlFor="bon-min">Minimum (hele euro)</label>
              <input id="bon-min" name="min" inputMode="numeric" maxLength={6} defaultValue={s.cadeaubon.minCents === null ? '' : s.cadeaubon.minCents / 100} />
            </div>
            <div className="fld m-0">
              <label htmlFor="bon-max">Maximum (hele euro)</label>
              <input id="bon-max" name="max" inputMode="numeric" maxLength={6} defaultValue={s.cadeaubon.maxCents === null ? '' : s.cadeaubon.maxCents / 100} />
            </div>
            <div className="fld m-0">
              <label htmlFor="bon-maanden">Geldig (maanden)</label>
              <input id="bon-maanden" name="validMonths" inputMode="numeric" required maxLength={3} defaultValue={s.cadeaubon.validMonths} />
            </div>
          </div>
          <button className="btn btn-sm w-fit" type="submit">
            Cadeaubon opslaan
          </button>
        </AdminForm>
      </section>

      <section className="blk">
        <h2 className="mb-2 text-lg">Wijzigingen</h2>
        {events.length === 0 ? (
          <p className="muted m-0">Nog geen wijzigingen.</p>
        ) : (
          <table className="tbl" data-testid="instellingen-log">
            <thead>
              <tr>
                <th>Tijdstip</th>
                <th>Wie</th>
                <th>Instelling</th>
                <th>Oud</th>
                <th>Nieuw</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap">{fmt.format(e.createdAt)}</td>
                  <td>{e.actor.replace(/^beheer:/, '')}</td>
                  <td>{SETTING_LABELS[e.setting as SettingKey] ?? e.setting}</td>
                  <td>{describe(e.setting, e.oldValue)}</td>
                  <td>{describe(e.setting, e.newValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className="muted text-sm">
        Niet via deze pagina: prijzen (via een agent en Git, zie <code>docs/prijzen-aanpassen.md</code>), de live-schakelaars, sleutels en
        tracking (omgevingsvariabelen in Vercel).
      </p>
    </div>
  );
}
