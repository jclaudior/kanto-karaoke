export function EqualizerBars({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-end gap-[2px] h-3.5 ${className}`} aria-hidden="true">
      <span className="w-[3px] h-full rounded-full bg-emerald-400 origin-bottom eq-bar-1" />
      <span className="w-[3px] h-full rounded-full bg-emerald-400 origin-bottom eq-bar-2" />
      <span className="w-[3px] h-full rounded-full bg-emerald-400 origin-bottom eq-bar-3" />
    </span>
  );
}
