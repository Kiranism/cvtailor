'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { splitPartialDate } from '@/lib/dates';

const MONTHS = [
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

const selectClass =
  'border-input dark:bg-input/30 h-9 w-full min-w-0 rounded-md border bg-transparent px-2 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive';

type MonthYearInputProps = {
  /** 'YYYY-MM' | 'YYYY' | legacy 'YYYY-MM-DD' | '' */
  value: string | null | undefined;
  onChange: (value: string) => void;
  disabled?: boolean;
  id?: string;
  'aria-invalid'?: boolean;
  'aria-label'?: string;
};

/**
 * Month + year picker for resume dates. Resumes are month-precise, so there
 * is no day (the native date input forced users to invent one, and
 * type="month" isn't supported in Safari). Month is optional: year-only
 * resumes stay year-only. Emits 'YYYY-MM', 'YYYY' or ''.
 */
export function MonthYearInput({
  value,
  onChange,
  disabled,
  id,
  ...aria
}: MonthYearInputProps) {
  const { year, month } = splitPartialDate(value);
  const years = React.useMemo(() => {
    const now = new Date().getFullYear();
    const list: string[] = [];
    for (let y = now + 6; y >= 1960; y--) list.push(String(y));
    // Keep an out-of-range stored year selectable instead of silently blank.
    if (year && !list.includes(year)) list.push(year);
    return list;
  }, [year]);

  const emit = (y: string, m: string) =>
    onChange(y ? (m ? `${y}-${m}` : y) : '');

  return (
    <div className='grid grid-cols-[1fr_1.1fr] gap-2'>
      <select
        id={id}
        aria-label={`${aria['aria-label'] ?? 'Date'} month`}
        aria-invalid={aria['aria-invalid']}
        className={cn(selectClass, !month && 'text-muted-foreground')}
        value={month}
        disabled={disabled || !year}
        onChange={(e) => emit(year, e.target.value)}
      >
        <option value=''>Month</option>
        {MONTHS.map((name, i) => (
          <option key={name} value={String(i + 1).padStart(2, '0')}>
            {name}
          </option>
        ))}
      </select>
      <select
        aria-label={`${aria['aria-label'] ?? 'Date'} year`}
        aria-invalid={aria['aria-invalid']}
        className={cn(selectClass, !year && 'text-muted-foreground')}
        value={year}
        disabled={disabled}
        onChange={(e) => emit(e.target.value, e.target.value ? month : '')}
      >
        <option value=''>Year</option>
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </div>
  );
}
