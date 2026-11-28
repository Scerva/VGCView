import { useState } from 'react';
import { homeSprite } from '../utils/sprites';

interface Props {
  slug: string;
  size?: number;
  className?: string;
}

export function PokemonSprite({ slug, size = 40, className = '' }: Props) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={`sprite ${className}`} style={{ width: size, height: size }}>
      {failed ? (
        <span className="sprite-placeholder" style={{ width: size, height: size }}>?</span>
      ) : (
        <img
          src={homeSprite(slug)}
          alt={slug}
          width={size}
          height={size}
          onError={() => setFailed(true)}
          style={{ width: size, height: size }}
        />
      )}
    </span>
  );
}
