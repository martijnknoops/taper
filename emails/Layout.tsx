import { Body, Container, Head, Hr, Html, Img, Link, Preview, Section, Text } from '@react-email/components';
import type { ReactNode } from 'react';
import { emailAssetUrl } from '@/lib/email/assets';
import { SLOGAN } from '@/lib/site';

/**
 * Shared layout for all Taper mails. Docs: https://react.email/docs/components/html
 * House style: warm off-white, ink blue, yellow accent.
 * The logo is the full logo (icon and wordmark, as in the site header) as a PNG: many mail apps do not show SVG. It is
 * loaded from EMAIL_ASSET_URL, never from the preview (phase 19). Made with scripts/mail-logo.ts at twice this size.
 */
export const MAIL_LOGO = { path: '/logo/taper-logo-mail.png', width: 192, height: 40 } as const;

export const colors = { bg: '#f7f5f0', ink: '#16213a', muted: '#5a6275', yellow: '#ffd400', rule: '#e2ded5' };

export function Layout({
  preview,
  siteUrl,
  children,
  footer,
}: {
  preview: string;
  siteUrl: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Html lang="nl">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: colors.bg, color: colors.ink, fontFamily: 'Inter, Helvetica, Arial, sans-serif', margin: 0, padding: '24px 0' }}>
        <Container style={{ maxWidth: 560, backgroundColor: '#ffffff', borderRadius: 14, overflow: 'hidden', border: `1px solid ${colors.rule}` }}>
          <Section style={{ backgroundColor: colors.yellow, padding: '16px 28px' }}>
            <Img
              src={emailAssetUrl(MAIL_LOGO.path)}
              width={String(MAIL_LOGO.width)}
              height={String(MAIL_LOGO.height)}
              alt="Taper"
              style={{ display: 'block', border: 0, color: colors.ink, fontWeight: 800, fontSize: 20 }}
            />
          </Section>
          <Section style={{ padding: '28px' }}>{children}</Section>
          <Hr style={{ borderColor: colors.rule, margin: 0 }} />
          <Section style={{ padding: '18px 28px' }}>
            <Text style={{ fontSize: 13, color: colors.muted, margin: 0 }}>
              Taper · {SLOGAN} ·{' '}
              <Link href={siteUrl} style={{ color: colors.muted }}>
                {siteUrl.replace(/^https?:\/\//, '')}
              </Link>
            </Text>
            {footer}
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export const h1 = { fontSize: 24, fontWeight: 700, lineHeight: 1.2, margin: '0 0 16px', fontFamily: 'Montserrat, Helvetica, Arial, sans-serif' };
export const p = { fontSize: 16, lineHeight: 1.6, margin: '0 0 14px' };
export const small = { fontSize: 13, color: colors.muted, margin: '0 0 8px' };
export const button = {
  backgroundColor: colors.yellow,
  color: colors.ink,
  borderRadius: 999,
  padding: '14px 24px',
  fontWeight: 600,
  textDecoration: 'none',
  display: 'inline-block',
};
