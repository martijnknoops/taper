import { Body, Container, Head, Hr, Html, Img, Link, Preview, Section, Text } from '@react-email/components';
import type { ReactNode } from 'react';
import { SLOGAN } from '@/lib/site';

/**
 * Shared layout for all Taper mails. Docs: https://react.email/docs/components/html
 * House style: warm off-white, ink blue, yellow accent. Images use the PNG icon (SVG is blocked by many mail apps).
 */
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
            <Img src={`${siteUrl}/logo/taper-icoon-geel-180.png`} width="36" height="36" alt="" style={{ display: 'inline-block', verticalAlign: 'middle', borderRadius: 8 }} />
            <Text style={{ display: 'inline-block', margin: '0 0 0 12px', verticalAlign: 'middle', fontWeight: 800, letterSpacing: '0.14em', fontSize: 20, fontStyle: 'italic' }}>
              TAPER
            </Text>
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
