'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { AlertTriangle, FileCheck2, Loader2 } from 'lucide-react';
import { Form } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ProfileWithRelations } from '@/server/routers/profile-router';
import { useCreateProfile, useUpdateProfile } from '../../api';
import {
  profileSchema,
  type TProfileData,
  type TProfileFormValues
} from '../../utils/form-schema';
import { clearImportDraft, type ImportDraft } from '../../utils/import-draft';
import { ImportWarningsProvider } from './fields';
import {
  BasicsSection,
  EducationSection,
  ExperienceSection,
  ProjectsSection,
  SkillsSection
} from './sections';
import { profileToFormValues } from './transform';

const TABS = [
  {
    key: 'basics',
    label: 'Basics',
    fields: [
      'firstname',
      'lastname',
      'headline',
      'email',
      'contactno',
      'city',
      'country',
      'linkedin',
      'github',
      'website',
      'summary'
    ]
  },
  { key: 'experience', label: 'Experience', fields: ['jobs'] },
  { key: 'education', label: 'Education', fields: ['educations'] },
  { key: 'projects', label: 'Projects', fields: ['projects'] },
  {
    key: 'skills',
    label: 'Skills & more',
    fields: ['skills', 'languages', 'certifications', 'awards']
  }
] as const;
type TabKey = (typeof TABS)[number]['key'];

const tabHasError = (errors: FieldErrors<TProfileFormValues>, key: TabKey) =>
  TABS.find((t) => t.key === key)!.fields.some(
    (f) => errors[f as keyof TProfileFormValues]
  );

type ProfileFormProps = {
  /** Editing an existing profile. */
  profile?: ProfileWithRelations;
  /** Reviewing a freshly imported resume (not yet saved). */
  draft?: ImportDraft;
};

export function ProfileForm({ profile, draft }: ProfileFormProps) {
  const router = useRouter();
  const { mutateAsync: createProfile, isPending: isCreating } =
    useCreateProfile();
  const { mutateAsync: updateProfile, isPending: isUpdating } =
    useUpdateProfile();
  const saving = isCreating || isUpdating;
  const [tab, setTab] = React.useState<TabKey>('basics');

  const form = useForm<TProfileFormValues, unknown, TProfileData>({
    resolver: zodResolver(profileSchema),
    defaultValues: draft ? draft.profile : profileToFormValues(profile),
    mode: 'onTouched'
  });
  const { errors, isDirty } = form.formState;

  // Live counts for the tab labels.
  const watched = useWatch({ control: form.control });
  const counts: Partial<Record<TabKey, number>> = {
    experience: watched.jobs?.length ?? 0,
    education: watched.educations?.length ?? 0,
    projects: watched.projects?.length ?? 0,
    skills:
      (watched.skills?.length ?? 0) +
      (watched.certifications?.length ?? 0) +
      (watched.languages?.length ?? 0) +
      (watched.awards?.length ?? 0)
  };

  // Warn before losing an unsaved import or unsaved edits.
  const hasUnsaved = !!draft || isDirty;
  React.useEffect(() => {
    if (!hasUnsaved || saving) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsaved, saving]);

  const onValid = async (data: TProfileData) => {
    try {
      if (profile) {
        await updateProfile({ id: profile.id, ...data });
        toast.success('Profile saved');
      } else {
        await createProfile(data);
        clearImportDraft();
        toast.success('Profile created');
      }
      router.push('/dashboard/profile');
      router.refresh();
    } catch (error) {
      toast.error('Couldn’t save your profile. Please try again.');
    }
  };

  const onInvalid = (errs: FieldErrors<TProfileFormValues>) => {
    const bad = TABS.filter((t) => tabHasError(errs, t.key));
    if (bad.length > 0) {
      setTab(bad[0].key);
      toast.error(
        `Please fix the highlighted fields in ${bad.map((t) => t.label).join(', ')}.`
      );
    }
  };

  const sectionCounts = draft
    ? (
        [
          [draft.profile.jobs.length, 'role', 'roles'],
          [draft.profile.educations.length, 'school', 'schools'],
          [draft.profile.projects.length, 'project', 'projects'],
          [draft.profile.skills.length, 'skill', 'skills'],
          [
            draft.profile.certifications.length,
            'certification',
            'certifications'
          ]
        ] as const
      )
        .filter(([n]) => n > 0)
        .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)
    : [];
  const generalWarnings = draft?.warnings.filter(
    (w) => !/^(jobs|educations|projects)\.\d+$/.test(w.path)
  );

  return (
    <ImportWarningsProvider initial={draft?.warnings ?? []}>
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onValid, onInvalid)}
          className='flex flex-col gap-6'
          noValidate
        >
          {draft && (
            <div className='bg-card flex flex-col gap-3 rounded-xl border p-4'>
              <div className='flex items-start gap-3'>
                <FileCheck2 className='text-primary mt-0.5 size-5 shrink-0' />
                <div className='min-w-0'>
                  <p className='text-sm font-medium'>
                    Review your imported profile
                  </p>
                  <p className='text-muted-foreground text-sm'>
                    From{' '}
                    <span className='font-medium'>{draft.source.name}</span>
                    {sectionCounts.length > 0 && (
                      <> — we found {sectionCounts.join(', ')}.</>
                    )}{' '}
                    Check each tab, then save. Nothing is stored until you do.
                  </p>
                </div>
              </div>
              {generalWarnings && generalWarnings.length > 0 && (
                <ul className='flex flex-col gap-1 pl-8 text-sm text-amber-700 dark:text-amber-300'>
                  {generalWarnings.map((w) => (
                    <li key={w.path + w.message} className='flex gap-2'>
                      <AlertTriangle className='mt-0.5 size-4 shrink-0' />
                      {w.message}
                    </li>
                  ))}
                </ul>
              )}
              {draft.unmapped.length > 0 && (
                <details className='pl-8 text-sm'>
                  <summary className='text-muted-foreground cursor-pointer'>
                    {draft.unmapped.length} section
                    {draft.unmapped.length === 1 ? '' : 's'} we couldn’t place (
                    {draft.unmapped
                      .map((u) => u.heading || 'Untitled')
                      .join(', ')}
                    )
                  </summary>
                  <div className='mt-2 flex flex-col gap-3'>
                    {draft.unmapped.map((u, i) => (
                      <div
                        key={i}
                        className='bg-background rounded-md border p-3'
                      >
                        <p className='text-xs font-semibold uppercase'>
                          {u.heading}
                        </p>
                        <p className='text-muted-foreground mt-1 whitespace-pre-line'>
                          {u.content}
                        </p>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          )}

          {/* Section tabs */}
          <div
            role='tablist'
            aria-label='Profile sections'
            className='bg-muted flex gap-1 overflow-x-auto rounded-lg p-1'
          >
            {TABS.map((t) => {
              const active = tab === t.key;
              const err = tabHasError(errors, t.key);
              const count = counts[t.key];
              return (
                <button
                  key={t.key}
                  type='button'
                  role='tab'
                  id={`tab-${t.key}`}
                  aria-selected={active}
                  aria-controls={`panel-${t.key}`}
                  onClick={() => setTab(t.key)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
                    active
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {t.label}
                  {count !== undefined && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 text-xs tabular-nums',
                        active ? 'bg-muted' : 'bg-background/60'
                      )}
                    >
                      {count}
                    </span>
                  )}
                  {err && (
                    <span
                      className='bg-destructive size-1.5 rounded-full'
                      aria-label='has errors'
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* All panels stay mounted (hidden) so field arrays keep their state
              and validation errors on other tabs can still be reported. */}
          {TABS.map((t) => (
            <div
              key={t.key}
              role='tabpanel'
              id={`panel-${t.key}`}
              aria-labelledby={`tab-${t.key}`}
              hidden={tab !== t.key}
              className='min-h-[320px]'
            >
              {t.key === 'basics' && <BasicsSection />}
              {t.key === 'experience' && <ExperienceSection />}
              {t.key === 'education' && <EducationSection />}
              {t.key === 'projects' && <ProjectsSection />}
              {t.key === 'skills' && <SkillsSection />}
            </div>
          ))}

          {/* Sticky save bar */}
          <div className='bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky bottom-0 z-10 -mx-1 flex items-center justify-end gap-2 border-t px-1 py-3 backdrop-blur'>
            <Button
              type='button'
              variant='ghost'
              onClick={() => {
                if (draft) clearImportDraft();
                router.push('/dashboard/profile');
              }}
            >
              {draft ? 'Discard' : 'Cancel'}
            </Button>
            <Button type='submit' disabled={saving}>
              {saving && <Loader2 className='mr-2 size-4 animate-spin' />}
              {profile ? 'Save changes' : 'Save profile'}
            </Button>
          </div>
        </form>
      </Form>
    </ImportWarningsProvider>
  );
}
