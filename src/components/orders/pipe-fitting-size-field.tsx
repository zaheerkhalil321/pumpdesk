import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/** Pipe Fitting Size: asked for only on a Pipe Fill order (see isPipeFill). */
export function PipeFittingSizeField({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor="pipe-fitting-size" className="text-xs font-semibold text-slate-700 block mb-1">
        Pipe fitting size
      </label>
      <Input
        id="pipe-fitting-size"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={60}
        placeholder='e.g. 4" to 5"'
        className={cn('h-10 bg-white')}
      />
    </div>
  );
}
