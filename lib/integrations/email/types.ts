export interface EmailAttachment {
  filename: string;
  content: Uint8Array;
  contentType: string;
}

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Logical type, e.g. "bestelbevestiging". Used for file names in mock mode. */
  type: string;
  idempotencyKey: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
}

export interface EmailProvider {
  readonly mode: 'mock' | 'live';
  /** Returns the provider message id. */
  send(mail: OutgoingEmail): Promise<{ id: string }>;
}
