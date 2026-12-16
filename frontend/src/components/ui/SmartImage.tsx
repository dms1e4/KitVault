import { useState } from 'react';
import { ImageOff, Shirt } from 'lucide-react';
import { cn } from '@/lib/utils';

export function SmartImage({
  src,
  alt,
  className,
  imgClassName,
  eager,
  sizes,
  fallback = 'shirt',
}: {
  src?: string | null;
  alt: string;
  className?: string;
  imgClassName?: string;
  eager?: boolean;
  sizes?: string;
  fallback?: 'shirt' | 'none';
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  if (!src || failed) {
    return (
      <div
        className={cn(
          'flex items-center justify-center bg-gradient-to-br from-line/40 via-surface to-line/20',
          className,
        )}
        role="img"
        aria-label={alt}
      >
        {fallback === 'shirt' ? (
          <Shirt className="h-8 w-8 text-muted/40" aria-hidden="true" />
        ) : (
          <ImageOff className="h-6 w-6 text-muted/40" aria-hidden="true" />
        )}
      </div>
    );
  }
  return (
    <div className={cn('relative overflow-hidden bg-line/30', className)}>
      {!loaded ? <div className="absolute inset-0 skeleton rounded-none" aria-hidden="true" /> : null}
      <img
        src={src}
        alt={alt}
        sizes={sizes}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={eager ? 'high' : 'auto'}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={cn(
          'h-full w-full object-cover transition-opacity duration-300',
          loaded ? 'opacity-100' : 'opacity-0',
          imgClassName,
        )}
      />
    </div>
  );
}
