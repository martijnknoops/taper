export interface StorageProvider {
  readonly mode: 'mock' | 'live';
  put(key: string, data: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  /** A link that works without login until it expires (for the printer and for downloads). */
  signedUrl(key: string, expiresInSeconds: number): Promise<string>;
}
