import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

// Every test worker: in-memory database, own data dir, all integrations in mock (no keys).
process.env.TAPER_DB = 'memory';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taper-test-'));
process.env.TAPER_DATA_DIR = dir;
for (const k of ['DATABASE_URL', 'MOLLIE_API_KEY', 'RESEND_API_KEY', 'GELATO_API_KEY', 'PRINT_MODE', 'PRINT_PARTNER', 'PRINTUMO_API_KEY', 'PRINTUMO_SANDBOX', 'PRINTUMO_PRODUCTION', 'ANTHROPIC_API_KEY', 'NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'TRACKING_MODE', 'NEXT_PUBLIC_GTM_ID', 'NEXT_PUBLIC_CMP', 'EMAIL_ASSET_URL', 'CONTACT_EMAIL'])
  delete process.env[k];
process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
process.env.ADMIN_NOTIFY_EMAIL = 'intern@taper.test';
