
import { useState } from 'react';

import { cn } from './cn';

interface IntegrationIconProps {
  src: string;
  srcDark?: string;
  alt: string;
  size?: number;
  className?: string;
}

/**
 * Renders an integration icon with optional dark mode variant.
 *
 * Uses the same `dark:hidden` / `hidden dark:block` pattern as AppLogo.
 * Falls back to a letter avatar on load error.
 */
export function IntegrationIcon({
  src,
  srcDark,
  alt,
  size = 24,
  className,
}: IntegrationIconProps) {
  const [error, setError] = useState(false);
  const [errorDark, setErrorDark] = useState(false);

  const fallback = (
    <div
      className={cn(
        'bg-muted text-muted-foreground flex items-center justify-center rounded text-xs font-bold',
        className,
      )}
      style={{ width: size, height: size }}
    >
      {alt.charAt(0).toUpperCase()}
    </div>
  );

  if (error && (!srcDark || errorDark)) {
    return fallback;
  }

  if (!srcDark) {
    if (error) return fallback;

    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        width={size}
        height={size}
        className={cn('shrink-0 object-contain', className)}
        onError={() => setError(true)}
      />
    );
  }

  return (
    <>
      {/* Light mode */}
      {!error ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          width={size}
          height={size}
          className={cn('shrink-0 object-contain dark:hidden', className)}
          onError={() => setError(true)}
        />
      ) : (
        <div
          className={cn(
            'bg-muted text-muted-foreground flex items-center justify-center rounded text-xs font-bold dark:hidden',
            className,
          )}
          style={{ width: size, height: size }}
        >
          {alt.charAt(0).toUpperCase()}
        </div>
      )}

      {/* Dark mode */}
      {!errorDark ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={srcDark}
          alt={alt}
          width={size}
          height={size}
          className={cn('hidden shrink-0 object-contain dark:block', className)}
          onError={() => setErrorDark(true)}
        />
      ) : (
        <div
          className={cn(
            'bg-muted text-muted-foreground hidden items-center justify-center rounded text-xs font-bold dark:flex',
            className,
          )}
          style={{ width: size, height: size }}
        >
          {alt.charAt(0).toUpperCase()}
        </div>
      )}
    </>
  );
}
