import { Badge } from './badge';
import { cn } from './cn';

export type StatusTone =
  | 'success'
  | 'info'
  | 'warning'
  | 'destructive'
  | 'neutral';

const TONE_CLASS_NAMES: Record<StatusTone, string> = {
  success: 'border-transparent bg-success/15 text-success',
  info: 'border-transparent bg-info/15 text-info',
  warning: 'border-transparent bg-warning/15 text-warning',
  destructive:
    'border-transparent bg-red-100 text-red-800 dark:border-transparent dark:bg-red-500/15 dark:text-red-300',
  neutral:
    'border-transparent bg-gray-100 text-gray-700 dark:border-transparent dark:bg-gray-500/15 dark:text-gray-300',
};

const DOT_CLASS_NAMES: Record<StatusTone, string> = {
  success: 'bg-success',
  info: 'bg-info',
  warning: 'bg-warning',
  destructive: 'bg-destructive',
  neutral: 'bg-muted-foreground',
};

/** Coloured dot + label badge (trimmed copy of the app's StatusBadge). */
export function StatusBadge({
  tone,
  label,
  className,
}: {
  tone: StatusTone;
  label: string;
  className?: string;
}) {
  return (
    <Badge
      variant={tone === 'neutral' ? 'outline' : tone}
      className={cn(TONE_CLASS_NAMES[tone], 'gap-1.5', className)}
    >
      <span
        className={cn('inline-block size-2 rounded-full', DOT_CLASS_NAMES[tone])}
      />
      {label}
    </Badge>
  );
}
