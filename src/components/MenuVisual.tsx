import { useState } from 'react';
import { Flame, CupSoda } from 'lucide-react';
import type { MenuCategory } from '../types';

interface MenuVisualProps {
  src?: string;
  alt: string;
  category: MenuCategory;
  className?: string;
}

export function MenuVisual({ src, alt, category, className = '' }: MenuVisualProps) {
  const [failed, setFailed] = useState(false);

  const isSafeUrl = Boolean(src && (src.startsWith('/src/') || src.startsWith('https://')));

  if (!isSafeUrl || failed) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-gradient-to-br from-[#23262E] via-[#181A1F] to-[#111214] text-stone-300 select-none ${className}`}
      >
        <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mb-2">
          {category === 'Makanan' ? (
            <Flame className="w-6 h-6 text-amber-400" aria-hidden="true" />
          ) : (
            <CupSoda className="w-6 h-6 text-amber-400" aria-hidden="true" />
          )}
        </div>
        <span className="text-xs font-medium text-stone-400 px-3 text-center line-clamp-1">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#181A1F] ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#111214]/75 via-transparent to-transparent pointer-events-none"
      />
    </div>
  );
}
