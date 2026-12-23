/** Why a login code was refused. Supabase gives the same error for a wrong and an expired code ('invalid'). */
export type VerifyCodeResult = { ok: true; email: string } | { ok: false; reason: 'invalid' | 'rate' | 'error' };

export interface AuthProvider {
  readonly mode: 'mock' | 'live';
  /** Email of the logged-in user, verified on the server. null = not logged in. */
  currentEmail(): Promise<string | null>;
  /**
   * Live: Supabase mails a one-time code. Mock: sends nothing, the code is always DEV_CODE.
   * `redirectTo` is only for the old login link, which keeps working as a fallback.
   */
  sendCode(email: string, redirectTo: string): Promise<void>;
  /** Checks the code and starts the session. The caller still checks ADMIN_EMAILS. Never log the code. */
  verifyCode(email: string, code: string): Promise<VerifyCodeResult>;
  signOut(): Promise<void>;
}
