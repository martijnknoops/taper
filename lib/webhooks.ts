import { env, type Env } from '@/lib/env';

/**
 * Webhook URLs for Mollie (and, documented, for Gelato), phase 12.
 *
 * Vercel previews sit behind Vercel Authentication (Deployment Protection): a webhook would get a redirect to the login.
 * The official way through is "Protection Bypass for Automation": the secret as query parameter
 * `x-vercel-protection-bypass` (for services that cannot send headers). Vercel provides the secret to the deployment as
 * the system variable VERCEL_AUTOMATION_BYPASS_SECRET once it is generated in Settings → Deployment Protection.
 * Docs (read 14 December 2026):
 * https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation
 *
 * Rules: only on previews (never on production, which is not protected and must not leak the secret), and the value is
 * never logged: use redactUrl() before writing a URL to a log, event or screen.
 */
export const BYPASS_PARAM = 'x-vercel-protection-bypass';

export type WebhookPath = '/api/webhooks/mollie' | '/api/webhooks/gelato' | '/api/webhooks/printumo';

export function webhookUrl(path: WebhookPath, e: Env = env()): string {
  const url = new URL(path, e.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '') + '/');
  if (bypassApplies(e)) url.searchParams.set(BYPASS_PARAM, e.VERCEL_AUTOMATION_BYPASS_SECRET!);
  return url.toString();
}

/**
 * The webhook URL that goes with every Printumo order (`webhook_url`), or null when none goes along. Printumo has no
 * setting for it in its dashboard. Only for real orders: a sandbox key sends no webhooks. Never with the bypass secret,
 * so on a preview nothing goes along either.
 * Docs: https://printumo.com/api-docs, as summarised in docs/opdrachten/printumo-webhook-url-2026-12-23.md
 */
export function printumoWebhookUrl(e: Env = env()): string | null {
  return e.PRINTUMO_SANDBOX || bypassApplies(e) ? null : webhookUrl('/api/webhooks/printumo', e);
}

/** True when the bypass secret will be added to webhook URLs (only shown as yes/no, never the value). */
export function bypassApplies(e: Env = env()): boolean {
  return !!e.VERCEL_AUTOMATION_BYPASS_SECRET && e.platform.vercelEnv !== 'production';
}

/** Hides the bypass secret (and any `token` parameter) in a URL, for logs and screens. */
export function redactUrl(u: string): string {
  try {
    const url = new URL(u);
    for (const k of [BYPASS_PARAM, 'token']) if (url.searchParams.has(k)) url.searchParams.set(k, '***');
    return url.toString();
  } catch {
    return '[ongeldige url]';
  }
}
