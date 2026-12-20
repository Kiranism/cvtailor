'use client';

import * as React from 'react';
import { AlertTriangle, ChevronDown, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type EntryCardProps = {
  title: string;
  subtitle?: string;
  meta?: string;
  warnings?: string[];
  hasError?: boolean;
  defaultOpen?: boolean;
  onRemove: () => void;
  removeLabel: string;
  children: React.ReactNode;
};

/**
 * A collapsible list entry (a role, a school, a project…). Collapsed it shows
 * a one-line summary so an imported profile can be scanned quickly; entries
 * with warnings or validation errors start open.
 */
export function EntryCard({
  title,
  subtitle,
  meta,
  warnings = [],
  hasError,
  defaultOpen,
  onRemove,
  removeLabel,
  children
}: EntryCardProps) {
  const [open, setOpen] = React.useState(
    defaultOpen ?? (warnings.length > 0 || !!hasError)
  );
  // Surface newly-invalid entries (e.g. after a failed save).
  React.useEffect(() => {
    if (hasError) setOpen(true);
  }, [hasError]);
  const contentId = React.useId();

  return (
    <div
      className={cn(
        'bg-card rounded-lg border transition-colors',
        hasError && 'border-destructive/60',
        !hasError && warnings.length > 0 && 'border-amber-500/50'
      )}
    >
      <div className='flex items-center gap-2 p-3 pl-4'>
        <button
          type='button'
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((o) => !o)}
          className='flex min-w-0 flex-1 items-center gap-3 text-left outline-none'
        >
          <ChevronDown
            className={cn(
              'text-muted-foreground size-4 shrink-0 transition-transform',
              !open && '-rotate-90'
            )}
          />
          <div className='min-w-0 flex-1'>
            <p
              className={cn(
                'truncate text-sm font-medium',
                !title && 'text-muted-foreground italic'
              )}
            >
              {title || 'Untitled'}
            </p>
            {(subtitle || meta) && (
              <p className='text-muted-foreground truncate text-xs'>
                {[subtitle, meta].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
          {warnings.length > 0 && (
            <AlertTriangle
              className='size-4 shrink-0 text-amber-500'
              aria-label={`${warnings.length} item(s) to check`}
            />
          )}
        </button>
        <Button
          type='button'
          variant='ghost'
          size='icon'
          className='text-muted-foreground hover:text-destructive size-8 shrink-0'
          aria-label={removeLabel}
          onClick={onRemove}
        >
          <Trash2 className='size-4' />
        </Button>
      </div>

      {open && (
        <div id={contentId} className='flex flex-col gap-4 border-t p-4'>
          {warnings.length > 0 && (
            <ul className='flex flex-col gap-1 rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300'>
              {warnings.map((w) => (
                <li key={w} className='flex gap-2'>
                  <AlertTriangle className='mt-0.5 size-3.5 shrink-0' />
                  {w}
                </li>
              ))}
            </ul>
          )}
          {children}
        </div>
      )}
    </div>
  );
}

/** "Jan 2020 – Present" style summary for collapsed cards. */
export function dateSummary(start?: string, end?: string) {
  const fmt = (v?: string) => {
    const m = /^(\d{4})(?:-(\d{2}))?/.exec(v ?? '');
    if (!m) return '';
    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec'
    ];
    return m[2] ? `${months[Number(m[2]) - 1]} ${m[1]}` : m[1];
  };
  const a = fmt(start);
  const b = end ? fmt(end) : start ? 'Present' : '';
  return a && b ? `${a} – ${b}` : a || b;
}
