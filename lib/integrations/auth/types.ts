export interface AuthProvider {
  readonly mode: 'mock' | 'live';
  /** Email of the logged-in user, verified on the server. null = not logged in. */
  currentEmail(): Promise<string | null>;
  /** Live: sends a magic link. Mock: not available. */
  sendMagicLink(email: string, redirectTo: string): Promise<void>;
  signOut(): Promise<void>;
}
