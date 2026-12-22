import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SLOGAN } from '@/lib/site';

// Docs: node_modules/next/dist/docs/app/api-reference/file-conventions/metadata/opengraph-image.md
export const alt = `Taper: jouw race, aan de muur. ${SLOGAN}`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image() {
  const [bold, italic, logo] = await Promise.all([
    readFile(join(process.cwd(), 'public/fonts/Montserrat-800.ttf')),
    readFile(join(process.cwd(), 'public/fonts/Montserrat-700-italic.ttf')),
    readFile(join(process.cwd(), 'public/logo/taper-icoon-geel-512.png'), 'base64'),
  ]);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: '#16213a', color: '#f7f5f0', padding: 80, flexDirection: 'column', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
          <img src={`data:image/png;base64,${logo}`} width={120} height={120} alt="" style={{ borderRadius: 26 }} />
          <div style={{ fontFamily: 'Montserrat', fontWeight: 800, fontSize: 64, letterSpacing: 10, fontStyle: 'italic', display: 'flex' }}>TAPER</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontFamily: 'Montserrat', fontWeight: 800, fontSize: 86, lineHeight: 1.05 }}>Jouw race, aan de muur.</div>
          <div style={{ fontFamily: 'MontserratItalic', fontSize: 44, marginTop: 24, color: '#ffd400', display: 'flex' }}>{SLOGAN}</div>
        </div>
        <div style={{ fontSize: 28, color: '#c3c9d4', display: 'flex' }}>Route-posters met je cijfers en je verhaal · collectie Zone 2</div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Montserrat', data: bold, style: 'normal', weight: 800 },
        { name: 'MontserratItalic', data: italic, style: 'italic', weight: 700 },
      ],
    },
  );
}
