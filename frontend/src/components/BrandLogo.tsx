import { Mic2 } from 'lucide-react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({ size = 'md' }: BrandLogoProps) {
  const iconBox =
    size === 'sm' ? 'h-8 w-8 rounded-lg' : size === 'lg' ? 'h-12 w-12 rounded-2xl' : 'h-9 w-9 rounded-xl';
  const iconSize = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';
  const textClass =
    size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-3xl tracking-tight' : 'text-xl tracking-tight';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${iconBox} bg-[#7C3AED] flex items-center justify-center shadow-lg shadow-violet-600/25 ring-1 ring-white/15`}
      >
        <Mic2 className={`${iconSize} text-white`} />
      </div>
      <span className={`font-display font-extrabold text-white ${textClass}`}>
        KANTO<span className="text-[#EC4899]">.</span>
      </span>
    </div>
  );
}
