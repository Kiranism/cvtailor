'use client';

import * as React from 'react';
import {
  useFieldArray,
  useFormContext,
  useWatch,
  type FieldPath
} from 'react-hook-form';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { TProfileFormValues } from '../../utils/form-schema';
import { EntryCard, dateSummary } from './entry-card';
import {
  DateField,
  DateRangeFields,
  RichField,
  TagsField,
  TextField,
  useImportWarnings
} from './fields';

type ListName =
  | 'jobs'
  | 'educations'
  | 'projects'
  | 'certifications'
  | 'languages'
  | 'awards';

// ---------------------------------------------------------------------------
// Shared list scaffolding
// ---------------------------------------------------------------------------

function SectionHeader({
  title,
  description,
  onAdd,
  addLabel
}: {
  title: string;
  description?: string;
  onAdd?: () => void;
  addLabel?: string;
}) {
  return (
    <div className='flex items-start justify-between gap-4'>
      <div>
        <h3 className='text-base font-semibold'>{title}</h3>
        {description && (
          <p className='text-muted-foreground mt-0.5 text-sm'>{description}</p>
        )}
      </div>
      {onAdd && (
        <Button type='button' variant='outline' size='sm' onClick={onAdd}>
          <Plus className='mr-1.5 size-4' /> {addLabel}
        </Button>
      )}
    </div>
  );
}

function EmptyState({
  text,
  onAdd,
  addLabel
}: {
  text: string;
  onAdd: () => void;
  addLabel: string;
}) {
  return (
    <div className='text-muted-foreground flex flex-col items-center gap-3 rounded-lg border border-dashed py-8 text-center text-sm'>
      {text}
      <Button type='button' variant='secondary' size='sm' onClick={onAdd}>
        <Plus className='mr-1.5 size-4' /> {addLabel}
      </Button>
    </div>
  );
}

/** useFieldArray + "new entries open" + warning re-indexing on remove. */
function useList<N extends ListName>(name: N) {
  const { control, formState } = useFormContext<TProfileFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name });
  const { warningsFor, onRemoved } = useImportWarnings();
  const errors = formState.errors[name] as unknown as
    | (Record<string, unknown> | undefined)[]
    | undefined;

  return {
    fields,
    add: (value: Parameters<typeof append>[0]) => append(value),
    remove: (index: number) => {
      remove(index);
      onRemoved(name, index);
    },
    warnings: (index: number) => warningsFor(`${name}.${index}`),
    hasError: (index: number) => !!errors?.[index]
  };
}

// New entries render open: the field id isn't known until after append, so
// any id not present at mount is treated as new.
function useInitialIds(fields: { id: string }[]) {
  const initial = React.useRef<Set<string> | null>(null);
  if (initial.current === null)
    initial.current = new Set(fields.map((f) => f.id));
  return (id: string) => !initial.current!.has(id);
}

function useWatched<T>(name: FieldPath<TProfileFormValues>): T {
  const { control } = useFormContext<TProfileFormValues>();
  return useWatch({ control, name }) as T;
}

// ---------------------------------------------------------------------------
// Basics
// ---------------------------------------------------------------------------

export function BasicsSection() {
  return (
    <div className='flex flex-col gap-8'>
      <div className='flex flex-col gap-4'>
        <SectionHeader title='Personal details' />
        <div className='grid gap-4 md:grid-cols-2'>
          <TextField
            name='firstname'
            label='First name'
            autoComplete='given-name'
          />
          <TextField
            name='lastname'
            label='Last name'
            autoComplete='family-name'
          />
          <TextField
            name='headline'
            label='Headline'
            placeholder='e.g. Senior Backend Engineer'
            description='Your professional title, as shown under your name.'
            className='md:col-span-2'
          />
          <TextField
            name='email'
            label='Email'
            type='email'
            autoComplete='email'
          />
          <TextField
            name='contactno'
            label='Phone'
            type='tel'
            autoComplete='tel'
            placeholder='+1 555 123 4567'
          />
          <TextField name='city' label='City' autoComplete='address-level2' />
          <TextField
            name='country'
            label='Country'
            autoComplete='country-name'
          />
        </div>
      </div>

      <div className='flex flex-col gap-4'>
        <SectionHeader title='Links' />
        <div className='grid gap-4 md:grid-cols-3'>
          <TextField
            name='linkedin'
            label='LinkedIn'
            placeholder='linkedin.com/in/you'
          />
          <TextField
            name='github'
            label='GitHub'
            placeholder='github.com/you'
          />
          <TextField
            name='website'
            label='Website / portfolio'
            placeholder='yoursite.com'
          />
        </div>
      </div>

      <div className='flex flex-col gap-4'>
        <SectionHeader
          title='Summary'
          description='Your own words. Tailored resumes start from this — the AI won’t invent achievements that aren’t in your profile.'
        />
        <RichField
          name='summary'
          label='Professional summary'
          placeholder='A short paragraph about your experience and focus…'
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Experience
// ---------------------------------------------------------------------------

function JobCard({
  index,
  isNew,
  list
}: {
  index: number;
  isNew: boolean;
  list: ReturnType<typeof useList<'jobs'>>;
}) {
  const job = useWatched<
    NonNullable<TProfileFormValues['jobs']>[number] | undefined
  >(`jobs.${index}`);
  return (
    <EntryCard
      title={job?.jobTitle || ''}
      subtitle={job?.employer}
      meta={dateSummary(job?.startDate, job?.endDate)}
      warnings={list.warnings(index)}
      hasError={list.hasError(index)}
      defaultOpen={isNew || undefined}
      removeLabel={`Remove ${job?.jobTitle || 'role'}`}
      onRemove={() => list.remove(index)}
    >
      <div className='grid gap-4 md:grid-cols-2'>
        <TextField name={`jobs.${index}.jobTitle`} label='Job title' />
        <TextField name={`jobs.${index}.employer`} label='Employer' />
        <TextField
          name={`jobs.${index}.city`}
          label='Location'
          placeholder='City or Remote'
        />
        <div className='hidden md:block' />
        <DateRangeFields
          base={`jobs.${index}`}
          currentLabel='I currently work here'
        />
        <RichField
          name={`jobs.${index}.description`}
          label='What you did'
          description='One achievement per bullet. Keep real numbers — tailoring only rephrases what’s here.'
          className='md:col-span-2'
        />
      </div>
    </EntryCard>
  );
}

export function ExperienceSection() {
  const list = useList('jobs');
  const isNew = useInitialIds(list.fields);
  const add = () =>
    list.add({
      jobTitle: '',
      employer: '',
      city: '',
      startDate: '',
      endDate: '',
      description: ''
    });
  return (
    <div className='flex flex-col gap-4'>
      <SectionHeader
        title='Work experience'
        description='Most recent first.'
        onAdd={add}
        addLabel='Add role'
      />
      {list.fields.length === 0 ? (
        <EmptyState text='No roles yet.' onAdd={add} addLabel='Add role' />
      ) : (
        list.fields.map((f, i) => (
          <JobCard key={f.id} index={i} isNew={isNew(f.id)} list={list} />
        ))
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Education
// ---------------------------------------------------------------------------

function EducationCard({
  index,
  isNew,
  list
}: {
  index: number;
  isNew: boolean;
  list: ReturnType<typeof useList<'educations'>>;
}) {
  const edu = useWatched<
    NonNullable<TProfileFormValues['educations']>[number] | undefined
  >(`educations.${index}`);
  return (
    <EntryCard
      title={edu?.school || ''}
      subtitle={[edu?.degree, edu?.field].filter(Boolean).join(', ')}
      meta={dateSummary(edu?.startDate, edu?.endDate)}
      warnings={list.warnings(index)}
      hasError={list.hasError(index)}
      defaultOpen={isNew || undefined}
      removeLabel={`Remove ${edu?.school || 'education'}`}
      onRemove={() => list.remove(index)}
    >
      <div className='grid gap-4 md:grid-cols-2'>
        <TextField name={`educations.${index}.school`} label='School' />
        <TextField
          name={`educations.${index}.degree`}
          label='Degree'
          placeholder='e.g. BSc'
        />
        <TextField name={`educations.${index}.field`} label='Field of study' />
        <TextField name={`educations.${index}.city`} label='Location' />
        <DateRangeFields
          base={`educations.${index}`}
          currentLabel='I currently study here'
        />
        <RichField
          name={`educations.${index}.description`}
          label='Details'
          placeholder='GPA, honours, relevant coursework…'
          className='md:col-span-2'
        />
      </div>
    </EntryCard>
  );
}

export function EducationSection() {
  const list = useList('educations');
  const isNew = useInitialIds(list.fields);
  const add = () =>
    list.add({
      school: '',
      degree: '',
      field: '',
      city: '',
      startDate: '',
      endDate: '',
      description: ''
    });
  return (
    <div className='flex flex-col gap-4'>
      <SectionHeader title='Education' onAdd={add} addLabel='Add education' />
      {list.fields.length === 0 ? (
        <EmptyState
          text='No education yet.'
          onAdd={add}
          addLabel='Add education'
        />
      ) : (
        list.fields.map((f, i) => (
          <EducationCard key={f.id} index={i} isNew={isNew(f.id)} list={list} />
        ))
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

function ProjectCard({
  index,
  isNew,
  list
}: {
  index: number;
  isNew: boolean;
  list: ReturnType<typeof useList<'projects'>>;
}) {
  const p = useWatched<
    NonNullable<TProfileFormValues['projects']>[number] | undefined
  >(`projects.${index}`);
  return (
    <EntryCard
      title={p?.name || ''}
      subtitle={(p?.technologies ?? []).slice(0, 4).join(', ')}
      warnings={list.warnings(index)}
      hasError={list.hasError(index)}
      defaultOpen={isNew || undefined}
      removeLabel={`Remove ${p?.name || 'project'}`}
      onRemove={() => list.remove(index)}
    >
      <div className='grid gap-4 md:grid-cols-2'>
        <TextField name={`projects.${index}.name`} label='Project name' />
        <TextField
          name={`projects.${index}.link`}
          label='Link'
          placeholder='github.com/you/project'
        />
        <TagsField
          name={`projects.${index}.technologies`}
          label='Technologies'
          placeholder='React, Postgres, AWS…'
          className='md:col-span-2'
        />
        <RichField
          name={`projects.${index}.description`}
          label='Description'
          className='md:col-span-2'
        />
      </div>
    </EntryCard>
  );
}

export function ProjectsSection() {
  const list = useList('projects');
  const isNew = useInitialIds(list.fields);
  const add = () =>
    list.add({ name: '', description: '', link: '', technologies: [] });
  return (
    <div className='flex flex-col gap-4'>
      <SectionHeader
        title='Projects'
        description='Side projects, open source, freelance or academic work.'
        onAdd={add}
        addLabel='Add project'
      />
      {list.fields.length === 0 ? (
        <EmptyState
          text='No projects yet.'
          onAdd={add}
          addLabel='Add project'
        />
      ) : (
        list.fields.map((f, i) => (
          <ProjectCard key={f.id} index={i} isNew={isNew(f.id)} list={list} />
        ))
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Skills & more: skills, languages, certifications, awards
// ---------------------------------------------------------------------------

function CertificationCard({
  index,
  isNew,
  list
}: {
  index: number;
  isNew: boolean;
  list: ReturnType<typeof useList<'certifications'>>;
}) {
  const c = useWatched<
    { name?: string; issuer?: string; date?: string } | undefined
  >(`certifications.${index}`);
  return (
    <EntryCard
      title={c?.name || ''}
      subtitle={c?.issuer}
      meta={dateSummary(c?.date, c?.date)}
      hasError={list.hasError(index)}
      defaultOpen={isNew || undefined}
      removeLabel={`Remove ${c?.name || 'certification'}`}
      onRemove={() => list.remove(index)}
    >
      <div className='grid gap-4 md:grid-cols-2'>
        <TextField
          name={`certifications.${index}.name`}
          label='Certification'
        />
        <TextField name={`certifications.${index}.issuer`} label='Issuer' />
        <DateField name={`certifications.${index}.date`} label='Date' />
        <TextField
          name={`certifications.${index}.link`}
          label='Credential link'
        />
      </div>
    </EntryCard>
  );
}

function AwardCard({
  index,
  isNew,
  list
}: {
  index: number;
  isNew: boolean;
  list: ReturnType<typeof useList<'awards'>>;
}) {
  const a = useWatched<
    { title?: string; issuer?: string; date?: string } | undefined
  >(`awards.${index}`);
  return (
    <EntryCard
      title={a?.title || ''}
      subtitle={a?.issuer}
      meta={dateSummary(a?.date, a?.date)}
      hasError={list.hasError(index)}
      defaultOpen={isNew || undefined}
      removeLabel={`Remove ${a?.title || 'award'}`}
      onRemove={() => list.remove(index)}
    >
      <div className='grid gap-4 md:grid-cols-2'>
        <TextField name={`awards.${index}.title`} label='Award' />
        <TextField name={`awards.${index}.issuer`} label='Issuer' />
        <DateField name={`awards.${index}.date`} label='Date' />
        <TextField name={`awards.${index}.description`} label='Description' />
      </div>
    </EntryCard>
  );
}

function LanguagesList() {
  const list = useList('languages');
  const add = () => list.add({ name: '', proficiency: '' });
  return (
    <div className='flex flex-col gap-3'>
      <SectionHeader title='Languages' onAdd={add} addLabel='Add language' />
      {list.fields.length === 0 ? (
        <p className='text-muted-foreground text-sm'>No languages added.</p>
      ) : (
        <div className='flex flex-col gap-3'>
          {list.fields.map((f, i) => (
            <div
              key={f.id}
              className='grid grid-cols-[1fr_1fr_auto] items-end gap-3'
            >
              <TextField
                name={`languages.${i}.name`}
                label='Language'
                hideLabel={i > 0}
              />
              <TextField
                name={`languages.${i}.proficiency`}
                label='Level'
                placeholder='e.g. Native, C1, Fluent'
                hideLabel={i > 0}
              />
              <Button
                type='button'
                variant='ghost'
                size='icon'
                className='text-muted-foreground hover:text-destructive mb-0.5'
                aria-label='Remove language'
                onClick={() => list.remove(i)}
              >
                <X className='size-4' />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SkillsSection() {
  const certs = useList('certifications');
  const certNew = useInitialIds(certs.fields);
  const awards = useList('awards');
  const awardNew = useInitialIds(awards.fields);
  const addCert = () => certs.add({ name: '', issuer: '', date: '', link: '' });
  const addAward = () =>
    awards.add({ title: '', issuer: '', date: '', description: '' });

  return (
    <div className='flex flex-col gap-8'>
      <div className='flex flex-col gap-3'>
        <SectionHeader
          title='Skills'
          description='Tailored resumes only use skills from this list — add everything you can genuinely talk about in an interview.'
        />
        <TagsField
          name='skills'
          label='Skills'
          placeholder='Type a skill and press Enter, or paste a comma-separated list'
        />
      </div>

      <LanguagesList />

      <div className='flex flex-col gap-3'>
        <SectionHeader
          title='Certifications'
          onAdd={addCert}
          addLabel='Add certification'
        />
        {certs.fields.length === 0 ? (
          <p className='text-muted-foreground text-sm'>
            No certifications added.
          </p>
        ) : (
          certs.fields.map((f, i) => (
            <CertificationCard
              key={f.id}
              index={i}
              isNew={certNew(f.id)}
              list={certs}
            />
          ))
        )}
      </div>

      <div className='flex flex-col gap-3'>
        <SectionHeader title='Awards' onAdd={addAward} addLabel='Add award' />
        {awards.fields.length === 0 ? (
          <p className='text-muted-foreground text-sm'>No awards added.</p>
        ) : (
          awards.fields.map((f, i) => (
            <AwardCard
              key={f.id}
              index={i}
              isNew={awardNew(f.id)}
              list={awards}
            />
          ))
        )}
      </div>
    </div>
  );
}
