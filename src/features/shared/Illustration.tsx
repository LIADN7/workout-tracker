import { useState, type ReactNode } from 'react';

type IllustrationProps = {
  file: string;
  alt: string;
  className?: string;
  /** Shown instead when the picture cannot be loaded, e.g. offline before it was cached. */
  fallback?: ReactNode;
};

/** Locally hosted exercise picture. A missing file never leaves a broken-image icon. */
export function Illustration({ file, alt, className, fallback = null }: IllustrationProps) {
  const [failed, setFailed] = useState(false);
  if (failed) return fallback;
  return (
    <img
      className={className}
      src={`${import.meta.env.BASE_URL}exercises/${file}`}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
