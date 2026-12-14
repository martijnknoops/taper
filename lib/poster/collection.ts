import { ZONE3_ENABLED } from '@/lib/features';
import type { Collection, PosterConfig } from './types';

/** The collections a visitor can choose. Zone 3 only while ZONE3_ENABLED is on. */
export function availableCollections(): Collection[] {
  return ZONE3_ENABLED ? ['zone2', 'zone3'] : ['zone2'];
}

/** Any requested collection (link, stored design) that is not available falls back to Zone 2. */
export function allowedCollection(requested: unknown): Collection {
  return (availableCollections() as unknown[]).includes(requested) ? (requested as Collection) : 'zone2';
}

/** A design with a collection that is not available becomes a plain Zone 2 design (without Zone 3 options). */
export function withAllowedCollection(config: PosterConfig): PosterConfig {
  if (!config.collection || allowedCollection(config.collection) === config.collection) return config;
  const rest = { ...config };
  delete rest.zone3;
  return { ...rest, collection: 'zone2' };
}
