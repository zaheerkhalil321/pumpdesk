import { cn } from '@/lib/utils';

/** A concrete pump truck from the side: cab, folded boom, hopper and wheels. The body takes the text colour. */
export function PumpTruck({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 66 34" aria-hidden className={cn('h-7 w-14 shrink-0', className)}>
      {/* Folded boom, resting over the body and the cab */}
      <path d="M36 14 L36 9 L6 9 L6 5.5 L56 5.5" className="fill-none stroke-current" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 5.5 H50" className="fill-none stroke-white/60" strokeWidth="0.8" strokeLinecap="round" />
      <circle cx="36" cy="9" r="1.5" className="fill-white" />
      <circle cx="6" cy="7.2" r="1.3" className="fill-slate-700" />
      {/* Hopper, body and chassis */}
      <path d="M2 14.5 H9.5 L8.5 22 H4 Z" className="fill-slate-500" />
      <rect x="10" y="13.5" width="31" height="8.5" rx="1.5" className="fill-current" />
      <path d="M14 17.7 H37" className="fill-none stroke-white/50" strokeWidth="1.2" strokeLinecap="round" />
      <rect x="5" y="21.5" width="57" height="3.2" rx="1" className="fill-slate-700" />
      {/* Cab */}
      <path d="M44 10.5 H54 Q55.4 10.5 56.2 11.7 L60 17 Q61.5 17.4 61.5 19 V23 H44 Z" className="fill-current" />
      <path d="M50 12.8 H53.9 L57.4 17.6 H50 Z" className="fill-sky-100" />
      <rect x="60" y="19" width="2.2" height="2" rx="0.6" className="fill-amber-300" />
      {[13, 21.5, 53].map((x) => (
        <g key={x}>
          <circle cx={x} cy="26.5" r="4.4" className="fill-slate-900" />
          <circle cx={x} cy="26.5" r="1.7" className="fill-slate-300" />
        </g>
      ))}
    </svg>
  );
}
