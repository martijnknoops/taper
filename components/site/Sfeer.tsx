import { getImageProps, type ImageLoader } from 'next/image';
import { AI_CAPTION, fileForWidth, type ShownSfeerImage } from '@/lib/sfeer';

type Shown = ShownSfeerImage;

/**
 * One mood photo as <picture>: AVIF with WebP as fallback, both from the files scripts/sfeer-verwerken.ts made
 * (no image optimisation at request time). `getImageProps` from next/image builds srcset, sizes and lazy loading.
 * `eager`: only for the first photo above the fold (the homepage).
 * A photo made with AI always gets the visible caption "Impressie, gemaakt met AI" (AI Act art. 50(4)), not only in
 * the alt text.
 * Docs: node_modules/next/dist/docs/app/api-reference/components/image.md (getImageProps, loader, loading)
 */
export function SfeerBeeld({ image, sizes, eager = false, className = '' }: { image: Shown; sizes: string; eager?: boolean; className?: string }) {
  const loader = (ext: 'webp' | 'avif'): ImageLoader => ({ width }) => fileForWidth(image, width, ext);
  const common = {
    alt: image.alt,
    width: image.width,
    height: image.height,
    sizes,
    ...(eager ? { loading: 'eager' as const, fetchPriority: 'high' as const } : { loading: 'lazy' as const }),
  };
  const avif = getImageProps({ ...common, src: `${image.base}/${image.name}.avif`, loader: loader('avif') }).props;
  const { props: img } = getImageProps({ ...common, src: `${image.base}/${image.name}.webp`, loader: loader('webp') });
  return (
    <figure className="m-0" data-sfeer={image.name} data-ai={image.aiGegenereerd ? '1' : '0'}>
      <picture>
        <source type="image/avif" srcSet={avif.srcSet} sizes={avif.sizes} />
        <img {...img} alt={image.alt} className={`block h-auto w-full bg-muur ${className}`} />
      </picture>
      {image.aiGegenereerd && (
        <figcaption className="muted mt-1.5 text-[13px]" data-testid="ai-bijschrift">
          {AI_CAPTION}
        </figcaption>
      )}
    </figure>
  );
}

/** Small gallery (3 to 6 photos) for /zone-2. */
export function SfeerGalerij({ images }: { images: Shown[] }) {
  return (
    <ul className="mt-6 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
      {images.map((i) => (
        <li key={i.name}>
          <SfeerBeeld image={i} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 92vw" className="aspect-[4/5] rounded-xl object-cover" />
        </li>
      ))}
    </ul>
  );
}
