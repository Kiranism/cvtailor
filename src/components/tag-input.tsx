'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

type TagInputProps = {
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  id?: string;
  'aria-label'?: string;
  className?: string;
};

/**
 * Chip list input. Enter or comma adds a tag; pasting "Python, Go; SQL"
 * adds all three; Backspace on an empty input removes the last tag.
 * Duplicates (case-insensitive) are ignored.
 */
export function TagInput({
  value,
  onChange,
  placeholder,
  id,
  className,
  ...aria
}: TagInputProps) {
  const [draft, setDraft] = React.useState('');

  const add = (raw: string) => {
    const incoming = raw
      .split(/[,;\n]/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (incoming.length === 0) return;
    const seen = new Set(value.map((v) => v.toLowerCase()));
    const next = [...value];
    for (const t of incoming) {
      if (!seen.has(t.toLowerCase())) {
        seen.add(t.toLowerCase());
        next.push(t);
      }
    }
    onChange(next);
    setDraft('');
  };

  const removeAt = (i: number) => onChange(value.filter((_, j) => j !== i));

  return (
    <div
      className={cn(
        'border-input dark:bg-input/30 focus-within:border-ring focus-within:ring-ring/50 flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-md border bg-transparent px-2 py-1.5 shadow-xs transition-[color,box-shadow] focus-within:ring-[3px]',
        className
      )}
    >
      {value.map((tag, i) => (
        <span
          key={`${tag}-${i}`}
          className='bg-secondary text-secondary-foreground inline-flex items-center gap-1 rounded-md py-0.5 pr-1 pl-2 text-xs font-medium'
        >
          {tag}
          <button
            type='button'
            aria-label={`Remove ${tag}`}
            onClick={() => removeAt(i)}
            className='hover:bg-foreground/10 rounded-sm p-0.5'
          >
            <X className='size-3' />
          </button>
        </span>
      ))}
      <input
        id={id}
        aria-label={aria['aria-label']}
        value={draft}
        placeholder={value.length === 0 ? placeholder : 'Add more…'}
        onChange={(e) => {
          const v = e.target.value;
          if (/[,;\n]/.test(v)) add(v);
          else setDraft(v);
        }}
        onPaste={(e) => {
          const text = e.clipboardData.getData('text');
          if (/[,;\n]/.test(text)) {
            e.preventDefault();
            add(draft + text);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add(draft);
          } else if (e.key === 'Backspace' && !draft && value.length > 0) {
            removeAt(value.length - 1);
          }
        }}
        onBlur={() => add(draft)}
        className='placeholder:text-muted-foreground min-w-[8rem] flex-1 bg-transparent py-0.5 text-sm outline-none'
      />
    </div>
  );
}
