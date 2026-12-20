'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { loadImportDraft, type ImportDraft } from '../utils/import-draft';
import { ProfileForm } from './profile-form';

/**
 * New profile — blank, or pre-filled from an imported resume
 * (`?from=import`, draft handed over via sessionStorage).
 */
export default function CreateProfileContent() {
  const fromImport = useSearchParams().get('from') === 'import';
  // undefined = not loaded yet (sessionStorage is client-only).
  const [draft, setDraft] = React.useState<ImportDraft | null | undefined>(
    fromImport ? undefined : null
  );

  React.useEffect(() => {
    if (fromImport) setDraft(loadImportDraft());
  }, [fromImport]);

  if (draft === undefined) return <Skeleton className='h-[500px] w-full' />;
  return <ProfileForm draft={draft ?? undefined} />;
}
