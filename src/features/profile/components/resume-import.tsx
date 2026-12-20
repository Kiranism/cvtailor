'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDropzone, type FileRejection } from 'react-dropzone';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  ClipboardPaste,
  FileText,
  Loader2,
  ShieldCheck,
  UploadCloud,
  X
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { useParseResume } from '../api';
import {
  ACCEPTED_RESUME_TYPES,
  MAX_RESUME_FILE_BYTES,
  ResumeReadError,
  extractResumeText,
  type ExtractedResume
} from '../utils/extract-resume-text';
import { saveImportDraft, type ImportDraft } from '../utils/import-draft';

const MAX_PASTE_CHARS = 40_000;
const MIN_PASTE_CHARS = 50;

type Phase = 'idle' | 'reading' | 'parsing' | 'done' | 'error';
type Mode = 'file' | 'paste';

const formatBytes = (n: number) =>
  n < 1024 * 1024
    ? `${Math.max(1, Math.round(n / 1024))} KB`
    : `${(n / 1024 / 1024).toFixed(1)} MB`;

export function ResumeImport() {
  const router = useRouter();
  const { mutateAsync: parseResume } = useParseResume();
  const [mode, setMode] = useState<Mode>('file');
  const [phase, setPhase] = useState<Phase>('idle');
  const [file, setFile] = useState<File | null>(null);
  const [extracted, setExtracted] = useState<ExtractedResume | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pasted, setPasted] = useState('');
  // Bumped on cancel/reset so a late response from an abandoned run is ignored.
  const runId = useRef(0);

  const busy = phase === 'reading' || phase === 'parsing';

  const reset = () => {
    runId.current++;
    setPhase('idle');
    setFile(null);
    setExtracted(null);
    setError(null);
  };

  const fail = (message: string) => {
    setPhase('error');
    setError(message);
  };

  const parseAndReview = async (
    text: string,
    source: ImportDraft['source'],
    run: number
  ) => {
    setPhase('parsing');
    try {
      const parsed = await parseResume(text);
      if (run !== runId.current) return;
      if (!parsed || !('profile' in parsed)) {
        throw new Error('bad response');
      }
      saveImportDraft({ ...parsed, source });
      setPhase('done');
      router.push('/dashboard/profile/create?from=import');
    } catch {
      if (run !== runId.current) return;
      fail(
        'We couldn’t structure your resume this time. Try again — or paste the text if it keeps failing.'
      );
    }
  };

  const handleFile = async (f: File) => {
    const run = ++runId.current;
    setFile(f);
    setError(null);
    setPhase('reading');
    try {
      const result = await extractResumeText(f);
      if (run !== runId.current) return;
      setExtracted(result);
      await parseAndReview(
        result.text,
        { name: f.name, kind: result.kind },
        run
      );
    } catch (err) {
      if (run !== runId.current) return;
      fail(
        err instanceof ResumeReadError
          ? err.message
          : 'We couldn’t read this file. Try another export, or paste the text instead.'
      );
    }
  };

  const onDrop = (accepted: File[], rejected: FileRejection[]) => {
    if (busy) return;
    if (rejected.length > 0) {
      const code = rejected[0].errors[0]?.code;
      fail(
        code === 'file-too-large'
          ? `That file is over ${formatBytes(MAX_RESUME_FILE_BYTES)}. Try a smaller export.`
          : code === 'too-many-files'
            ? 'Drop one resume at a time.'
            : 'Please upload a PDF, DOCX or TXT file.'
      );
      return;
    }
    if (accepted[0]) void handleFile(accepted[0]);
  };

  const { getRootProps, getInputProps, isDragActive, isDragReject, open } =
    useDropzone({
      onDrop,
      accept: ACCEPTED_RESUME_TYPES as unknown as Record<string, string[]>,
      maxSize: MAX_RESUME_FILE_BYTES,
      multiple: false,
      disabled: busy,
      noClick: phase !== 'idle' && phase !== 'error',
      noKeyboard: phase !== 'idle' && phase !== 'error'
    });

  const submitPaste = () => {
    const text = pasted.trim();
    if (text.length < MIN_PASTE_CHARS) return;
    const run = ++runId.current;
    setError(null);
    void parseAndReview(text, { name: 'Pasted text', kind: 'paste' }, run);
  };

  return (
    <div className='flex flex-col gap-6'>
      {/* Mode switch */}
      <div
        role='tablist'
        aria-label='Import method'
        className='bg-muted inline-flex w-fit rounded-lg p-1'
      >
        {(
          [
            { key: 'file', label: 'Upload file', icon: UploadCloud },
            { key: 'paste', label: 'Paste text', icon: ClipboardPaste }
          ] as const
        ).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            role='tab'
            type='button'
            aria-selected={mode === key}
            disabled={busy}
            onClick={() => {
              reset();
              setMode(key);
            }}
            className={cn(
              'inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50',
              mode === key
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Icon className='size-4' />
            {label}
          </button>
        ))}
      </div>

      {mode === 'file' ? (
        <div
          {...getRootProps({
            'aria-label': 'Resume file drop zone'
          })}
          className={cn(
            'relative flex min-h-[260px] flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors outline-none',
            'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]',
            phase === 'idle' || phase === 'error'
              ? 'hover:border-primary/60 hover:bg-accent/30 cursor-pointer'
              : 'cursor-default',
            isDragActive && !isDragReject && 'border-primary bg-primary/5',
            isDragReject && 'border-destructive bg-destructive/5'
          )}
        >
          <input {...getInputProps()} />

          {file && phase !== 'error' ? (
            <ImportProgress
              file={file}
              extracted={extracted}
              phase={phase}
              onCancel={reset}
            />
          ) : (
            <>
              <div className='bg-primary/10 text-primary mb-4 flex size-14 items-center justify-center rounded-full'>
                <UploadCloud className='size-7' />
              </div>
              <p className='text-base font-medium'>
                {isDragActive
                  ? isDragReject
                    ? 'That file type isn’t supported'
                    : 'Drop to import'
                  : 'Drag and drop your resume here'}
              </p>
              <p className='text-muted-foreground mt-1 text-sm'>
                or{' '}
                <button
                  type='button'
                  onClick={(e) => {
                    e.stopPropagation();
                    open();
                  }}
                  className='text-primary font-medium underline-offset-4 hover:underline'
                >
                  browse files
                </button>
              </p>
              <p className='text-muted-foreground mt-4 text-xs'>
                PDF, DOCX or TXT · up to {formatBytes(MAX_RESUME_FILE_BYTES)}
              </p>
            </>
          )}
        </div>
      ) : (
        <div className='flex flex-col gap-3'>
          <label htmlFor='resume-paste' className='text-sm font-medium'>
            Resume text
          </label>
          <Textarea
            id='resume-paste'
            value={pasted}
            onChange={(e) =>
              setPasted(e.target.value.slice(0, MAX_PASTE_CHARS))
            }
            disabled={busy}
            placeholder={
              'Paste the full text of your resume — name and contact details, experience, education, skills, projects…'
            }
            className='min-h-[280px] resize-y text-sm leading-relaxed'
          />
          <div className='flex items-center justify-between gap-4'>
            <span
              className={cn(
                'text-muted-foreground text-xs tabular-nums',
                pasted.length >= MAX_PASTE_CHARS && 'text-destructive'
              )}
            >
              {pasted.length.toLocaleString()} /{' '}
              {MAX_PASTE_CHARS.toLocaleString()} characters
            </span>
            <div className='flex items-center gap-2'>
              {busy && (
                <Button type='button' variant='ghost' onClick={reset}>
                  Cancel
                </Button>
              )}
              <Button
                type='button'
                onClick={submitPaste}
                disabled={busy || pasted.trim().length < MIN_PASTE_CHARS}
              >
                {busy && <Loader2 className='mr-2 size-4 animate-spin' />}
                {busy ? 'Extracting sections…' : 'Import text'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {phase === 'error' && error && (
        <Alert variant='destructive'>
          <AlertCircle className='size-4' />
          <AlertTitle>Import didn’t work</AlertTitle>
          <AlertDescription>
            <p>{error}</p>
            <div className='mt-3 flex flex-wrap gap-2'>
              {mode === 'file' && file && (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => void handleFile(file)}
                >
                  Try again
                </Button>
              )}
              {mode === 'file' && (
                <Button
                  size='sm'
                  variant='ghost'
                  onClick={() => {
                    reset();
                    setMode('paste');
                  }}
                >
                  Paste text instead
                </Button>
              )}
            </div>
          </AlertDescription>
        </Alert>
      )}

      <p className='text-muted-foreground flex items-start gap-2 text-xs'>
        <ShieldCheck className='mt-0.5 size-4 shrink-0' />
        Your file is read in your browser. Only its text is sent to our AI,
        which copies your content into the profile without rewriting it. Nothing
        is saved until you review it and click Save.
      </p>
    </div>
  );
}

function ImportProgress({
  file,
  extracted,
  phase,
  onCancel
}: {
  file: File;
  extracted: ExtractedResume | null;
  phase: Phase;
  onCancel: () => void;
}) {
  const readDetail = extracted
    ? [
        extracted.kind === 'pdf'
          ? `${extracted.pageCount} page${extracted.pageCount === 1 ? '' : 's'}`
          : null,
        extracted.linkCount > 0
          ? `${extracted.linkCount} link${extracted.linkCount === 1 ? '' : 's'}`
          : null
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  const steps: {
    label: string;
    detail?: string;
    state: 'todo' | 'active' | 'done';
  }[] = [
    {
      label: 'Reading file',
      detail: readDetail || undefined,
      state: phase === 'reading' ? 'active' : 'done'
    },
    {
      label: 'Finding your experience, education, skills and projects',
      detail: phase === 'parsing' ? 'Usually 10–30 seconds' : undefined,
      state:
        phase === 'reading' ? 'todo' : phase === 'parsing' ? 'active' : 'done'
    },
    {
      label: 'Opening your profile for review',
      state: phase === 'done' ? 'active' : 'todo'
    }
  ];

  return (
    <div className='flex w-full max-w-md flex-col gap-5 text-left'>
      <div className='bg-background flex items-center gap-3 rounded-lg border p-3'>
        <FileText className='text-primary size-8 shrink-0' />
        <div className='min-w-0 flex-1'>
          <p className='truncate text-sm font-medium'>{file.name}</p>
          <p className='text-muted-foreground text-xs'>
            {formatBytes(file.size)}
          </p>
        </div>
        {phase !== 'done' && (
          <Button
            type='button'
            variant='ghost'
            size='icon'
            aria-label='Cancel import'
            onClick={(e) => {
              e.stopPropagation();
              onCancel();
            }}
          >
            <X className='size-4' />
          </Button>
        )}
      </div>

      <ol className='flex flex-col gap-3' aria-live='polite'>
        {steps.map((s) => (
          <li key={s.label} className='flex items-start gap-3'>
            {s.state === 'done' ? (
              <CheckCircle2 className='text-primary mt-0.5 size-4 shrink-0' />
            ) : s.state === 'active' ? (
              <Loader2 className='text-primary mt-0.5 size-4 shrink-0 animate-spin' />
            ) : (
              <Circle className='text-muted-foreground/50 mt-0.5 size-4 shrink-0' />
            )}
            <div>
              <p
                className={cn(
                  'text-sm',
                  s.state === 'todo' ? 'text-muted-foreground' : 'font-medium'
                )}
              >
                {s.label}
              </p>
              {s.detail && (
                <p className='text-muted-foreground text-xs'>{s.detail}</p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
