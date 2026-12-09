import { useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';

interface DishVisualProps {
  imageUrl: string;
  alt: string;
  className?: string;
}

export function DishVisual({ imageUrl, alt, className = '' }: DishVisualProps) {
  const [failed, setFailed] = useState(false);

  if (imageUrl === 'svg:yuzu_sparkler') {
    return (
      <div
        className={`relative w-full h-full bg-[#F3F2EF] flex items-center justify-center overflow-hidden ${className}`}
        role="img"
        aria-label={alt}
      >
        <svg
          viewBox="0 0 320 240"
          className="w-full h-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect width="320" height="240" fill="#F3F2EF" />
          <circle cx="160" cy="126" r="76" fill="#E8E5DC" />
          <path
            d="M126 62H194L184 184C183.4 191.2 177.4 196.7 170.2 196.7H149.8C142.6 196.7 136.6 191.2 136 184L126 62Z"
            fill="#FFFFFF"
            stroke="#18181B"
            strokeWidth="2.5"
          />
          <path
            d="M131 102H189L183 180C182.6 185.6 178 190 172.4 190H147.6C142 190 137.4 185.6 137 180L131 102Z"
            fill="#FDE047"
            fillOpacity="0.45"
          />
          <circle cx="152" cy="126" r="16" fill="#FACC15" fillOpacity="0.7" stroke="#CA8A04" strokeWidth="1.5" />
          <circle cx="170" cy="148" r="10" fill="#FFFFFF" fillOpacity="0.75" stroke="#D4D4D8" strokeWidth="1.5" />
          <circle cx="148" cy="158" r="8" fill="#FFFFFF" fillOpacity="0.75" stroke="#D4D4D8" strokeWidth="1.5" />
          <path d="M174 44L162 150" stroke="#15803D" strokeWidth="3" strokeLinecap="round" />
          <path
            d="M178 88C188 78 198 84 194 96C190 106 178 102 178 88Z"
            fill="#15803D"
          />
          <circle cx="156" cy="112" r="2.5" fill="#FFFFFF" />
          <circle cx="166" cy="122" r="2" fill="#FFFFFF" />
          <circle cx="144" cy="138" r="2" fill="#FFFFFF" />
        </svg>
      </div>
    );
  }

  if (failed || !imageUrl) {
    return (
      <div
        className={`w-full h-full bg-[#F3F2EF] flex flex-col items-center justify-center gap-2 p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <UtensilsCrossed className="w-6 h-6 text-[#71717A]" strokeWidth={1.5} />
        <span className="text-xs font-medium text-[#52525B] line-clamp-2 max-w-[180px]">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}
