'use client';

import * as React from 'react';
import { useFormContext, useWatch, type FieldPath } from 'react-hook-form';
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { MonthYearInput } from '@/components/month-year-input';
import { TagInput } from '@/components/tag-input';
import type { TProfileFormValues } from '../../utils/form-schema';

type Name = FieldPath<TProfileFormValues>;

// ---------------------------------------------------------------------------
// Import warnings, keyed by "section.index" (e.g. "jobs.2"). Removing an
// entry re-indexes the warnings after it so they stay on the right card.
// ---------------------------------------------------------------------------

type WarningsCtx = {
  warningsFor: (path: string) => string[];
  onRemoved: (section: string, index: number) => void;
};
const WarningsContext = React.createContext<WarningsCtx>({
  warningsFor: () => [],
  onRemoved: () => {}
});
export const useImportWarnings = () => React.useContext(WarningsContext);

export function ImportWarningsProvider({
  initial,
  children
}: {
  initial: { path: string; message: string }[];
  children: React.ReactNode;
}) {
  const [warnings, setWarnings] = React.useState(initial);
  const value = React.useMemo<WarningsCtx>(
    () => ({
      warningsFor: (path) =>
        warnings.filter((w) => w.path === path).map((w) => w.message),
      onRemoved: (section, index) =>
        setWarnings((ws) =>
          ws.flatMap((w) => {
            const m = new RegExp(`^${section}\\.(\\d+)$`).exec(w.path);
            if (!m) return [w];
            const i = Number(m[1]);
            if (i === index) return [];
            return [{ ...w, path: i > index ? `${section}.${i - 1}` : w.path }];
          })
        )
    }),
    [warnings]
  );
  return (
    <WarningsContext.Provider value={value}>
      {children}
    </WarningsContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Field helpers
// ---------------------------------------------------------------------------

export function TextField({
  name,
  label,
  placeholder,
  description,
  type = 'text',
  autoComplete,
  hideLabel,
  className
}: {
  name: Name;
  label: string;
  placeholder?: string;
  description?: string;
  type?: string;
  autoComplete?: string;
  /** Visually hidden label (still read by screen readers) — for table-like rows. */
  hideLabel?: boolean;
  className?: string;
}) {
  const { control } = useFormContext<TProfileFormValues>();
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel className={hideLabel ? 'sr-only' : undefined}>
            {label}
          </FormLabel>
          <FormControl>
            <Input
              type={type}
              autoComplete={autoComplete}
              placeholder={placeholder}
              {...field}
              value={(field.value as string | undefined) ?? ''}
            />
          </FormControl>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function RichField({
  name,
  label,
  placeholder,
  description,
  className
}: {
  name: Name;
  label: string;
  placeholder?: string;
  description?: string;
  className?: string;
}) {
  const { control } = useFormContext<TProfileFormValues>();
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <RichTextEditor
              placeholder={placeholder}
              value={(field.value as string | undefined) ?? ''}
              onChange={field.onChange}
            />
          </FormControl>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function TagsField({
  name,
  label,
  placeholder,
  description,
  className
}: {
  name: Name;
  label: string;
  placeholder?: string;
  description?: string;
  className?: string;
}) {
  const { control } = useFormContext<TProfileFormValues>();
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <TagInput
              aria-label={label}
              placeholder={placeholder}
              value={(field.value as string[] | undefined) ?? []}
              onChange={field.onChange}
            />
          </FormControl>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function DateField({
  name,
  label,
  disabled,
  className
}: {
  name: Name;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  const { control } = useFormContext<TProfileFormValues>();
  return (
    <FormField
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <MonthYearInput
              aria-label={label}
              aria-invalid={!!fieldState.error}
              disabled={disabled}
              value={field.value as string | undefined}
              onChange={field.onChange}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/**
 * Start / end date pair with an "I currently work/study here" switch. A
 * current entry is stored as an empty end date (rendered "Present").
 */
export function DateRangeFields({
  base,
  currentLabel
}: {
  base: `jobs.${number}` | `educations.${number}`;
  currentLabel: string;
}) {
  const { control, setValue } = useFormContext<TProfileFormValues>();
  const start = useWatch({ control, name: `${base}.startDate` as Name }) as
    | string
    | undefined;
  const end = useWatch({ control, name: `${base}.endDate` as Name }) as
    | string
    | undefined;
  const [current, setCurrent] = React.useState(!!start && !end);
  const checkboxId = React.useId();

  return (
    <div className='grid gap-4 md:col-span-2 md:grid-cols-2'>
      <DateField name={`${base}.startDate` as Name} label='Start date' />
      <div className='flex flex-col gap-2'>
        <DateField
          name={`${base}.endDate` as Name}
          label='End date'
          disabled={current}
        />
        <label
          htmlFor={checkboxId}
          className='text-muted-foreground flex w-fit cursor-pointer items-center gap-2 text-sm'
        >
          <Checkbox
            id={checkboxId}
            checked={current}
            onCheckedChange={(checked) => {
              setCurrent(!!checked);
              if (checked) {
                setValue(`${base}.endDate` as Name, '', {
                  shouldDirty: true,
                  shouldValidate: true
                });
              }
            }}
          />
          {currentLabel}
        </label>
      </div>
    </div>
  );
}
