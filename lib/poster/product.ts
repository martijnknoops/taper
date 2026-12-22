import type { ProductChoice } from '@/lib/pricing';
import { collectionOf, DEFAULT_ZONE3, orientationOf, type PosterConfig } from './types';

/**
 * The product as it is priced: format, paper and frame as chosen, plus collection and "several routes" taken from the
 * design itself (never from a separate flag from the browser).
 */
export function productFor(p: Pick<ProductChoice, 'format' | 'paper' | 'frame'>, config: PosterConfig): ProductChoice {
  return { format: p.format, paper: p.paper, frame: p.frame, collection: collectionOf(config), multiRoute: !!config.multi && config.multi.legs.length >= 2 };
}

const ZONE3_STYLE_LABELS = { lijnen: 'Gestapelde lijnen', ringen: 'Ringen' } as const;

/** One line for the admin: collection, style, orientation and the legs. */
export function designSummary(config: PosterConfig, zone2StyleLabel: string): string {
  const parts: string[] = [];
  if (collectionOf(config) === 'zone3') {
    const z = { ...DEFAULT_ZONE3, ...config.zone3 };
    parts.push(`Zone 3 · ${ZONE3_STYLE_LABELS[z.style]} · ${z.lines} lijnen · ${z.background}`);
  } else parts.push(`Zone 2 · stijl ${zone2StyleLabel}`);
  if (config.sport) parts.push(config.sport);
  parts.push(orientationOf(config));
  if (config.multi) {
    const names = config.multi.legs.map((l) => l.name).join(', ');
    parts.push(`${config.multi.legs.length} ${config.multi.kind}${config.multi.kind === 'etappes' && collectionOf(config) === 'zone2' ? ` (${config.multi.layout})` : ''}: ${names}`);
  }
  return parts.join(' · ');
}
