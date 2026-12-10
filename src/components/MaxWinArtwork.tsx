import { useState } from 'react';
import { buildProxiedImageUrl } from '../utils/safeFetch';

export const MAX_WIN_ARTWORK_LOCAL =
  '/assets/aistudio/1796809902229_581d35d4.jpg';
export const MAX_WIN_ARTWORK_FALLBACK = buildProxiedImageUrl(
  'https://i.postimg.cc/vT24j1hz/1796809902229.jpg',
);

interface MaxWinArtworkProps {
  className?: string;
}

export default function MaxWinArtwork({ className = '' }: MaxWinArtworkProps) {
  const [imgSrc, setImgSrc] = useState(MAX_WIN_ARTWORK_LOCAL);

  const handleImageError = () => {
    if (imgSrc !== MAX_WIN_ARTWORK_FALLBACK) {
      setImgSrc(MAX_WIN_ARTWORK_FALLBACK);
    }
  };

  return (
    <div className={`relative w-full overflow-hidden select-none bg-[#FAF8F2] ${className}`}>
      <img
        src={imgSrc}
        alt="MAX WIN"
        referrerPolicy="no-referrer"
        onError={handleImageError}
        className="h-full w-full object-cover object-[50%_46%]"
      />
      {/* Top soft white silk glaze so floating header controls stay crystal crisp */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/55 via-white/20 to-transparent"
      />
      {/* Bottom pearl-ivory blend into frosted auth panel */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-18 bg-gradient-to-t from-[#FAF8F2] via-[#FAF8F2]/82 to-transparent"
      />
    </div>
  );
}
