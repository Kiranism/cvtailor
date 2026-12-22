'use client';

import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { RequirementReview } from '@/features/job/requirement-review';
import {
  JOB_DESCRIPTION_LIMIT,
  postingSchema,
  type RequirementMatch
} from '@/features/job/posting';
import { client } from '@/lib/client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useCreateResume } from '../api';
import type { TResumeFormValues } from '../utils/form-schema';

const emptyPosting = { jd_job_title: '', employer: '', jd_post_details: '' };
const postingsKey = ['job-postings'];
const sectionHeading =
  /^(?:about (?:the role|us)|responsibilities|what you(?:'ll| will) do|(?:minimum |preferred |required )?qualifications|(?:minimum |preferred |required )?requirements|nice.to.haves?|benefits|what we offer)\s*:?$/i;

type SavedPosting = { id: string; revision: number };

export function ResumeCreateForm({ profileId }: { profileId: string | null }) {
  const { mutateAsync: createResume, isPending: isCreating } =
    useCreateResume();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isNavigating, setIsNavigating] = useState(false);
  const [saved, setSaved] = useState<SavedPosting>();
  const [requirements, setRequirements] = useState<RequirementMatch[]>();
  const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState('');
  const postings = useQuery({
    queryKey: postingsKey,
    queryFn: async () => {
      const response = await client.job.list.$get();
      if (!response.ok) throw new Error('Could not load saved postings');
      return response.json();
    }
  });

  const form = useForm<TResumeFormValues>({
    resolver: zodResolver(postingSchema),
    defaultValues: emptyPosting
  });
  const description = form.watch('jd_post_details');
  const headings = description
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => sectionHeading.test(line));

  const busy = form.formState.isSubmitting || isCreating || isNavigating;

  const loadPosting = (id: string) => {
    const posting = postings.data?.find((item) => item.id === id);
    setSaved(posting && { id: posting.id, revision: posting.revision });
    setError('');
    setRequirements(undefined);
    form.reset(
      posting
        ? {
            jd_job_title: posting.title,
            employer: posting.employer,
            jd_post_details: posting.description
          }
        : emptyPosting
    );
  };

  const onSubmit = async (data: TResumeFormValues) => {
    if (!profileId) return;
    setError('');

    try {
      if (requirements && saved) {
        const resume = await createResume({
          ...data,
          profileId,
          review: { ...saved, selected }
        });
        toast.success('Resume created');
        setIsNavigating(true);
        router.push(`/dashboard/resume/edit/${resume.id}`);
        return;
      }

      const response = await client.job.review.$post({
        ...data,
        profileId,
        saved
      });
      if (!response.ok) {
        const body = await (response as Response).json().catch(() => null);
        throw new Error(body?.message || 'Could not review this posting');
      }
      const review = await response.json();
      setSaved({ id: review.id, revision: review.revision });
      setRequirements(review.requirements);
      setSelected(
        review.requirements.flatMap((item, index) =>
          item.evidence ? [index] : []
        )
      );
      void queryClient.invalidateQueries({ queryKey: postingsKey });
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Something went wrong. Try again.'
      );
    }
  };

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className='flex flex-col gap-6'
      >
        <fieldset disabled={busy} className='min-w-0 space-y-5'>
          {requirements ? (
            <>
              <div className='flex flex-wrap items-start justify-between gap-2'>
                <div>
                  <p className='font-medium'>
                    {form.getValues('jd_job_title')}
                  </p>
                  <p className='text-muted-foreground text-sm'>
                    {form.getValues('employer')}
                  </p>
                </div>
                <Button
                  type='button'
                  variant='outline'
                  onClick={() => {
                    setRequirements(undefined);
                    setError('');
                  }}
                >
                  Edit posting
                </Button>
              </div>
              <RequirementReview
                requirements={requirements}
                selected={selected}
                onToggle={(index) =>
                  setSelected((current) =>
                    current.includes(index)
                      ? current.filter((item) => item !== index)
                      : [...current, index]
                  )
                }
              />
            </>
          ) : (
            <>
              {!!postings.data?.length && (
                <label className='flex flex-col gap-2 text-sm font-medium'>
                  Saved job postings
                  <select
                    className='bg-background border-input w-full rounded-md border px-3 py-2'
                    value={saved?.id ?? ''}
                    onChange={(event) => loadPosting(event.target.value)}
                  >
                    <option value=''>New job posting</option>
                    {postings.data.map((posting) => (
                      <option key={posting.id} value={posting.id}>
                        {posting.title} · {posting.employer}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {postings.isError && (
                <p className='text-muted-foreground text-sm'>
                  Could not load saved postings.
                </p>
              )}
              <div className='grid gap-4 sm:grid-cols-2'>
                {(
                  [
                    ['jd_job_title', 'Job title', 'Software Engineer'],
                    ['employer', 'Employer', 'Company name']
                  ] as const
                ).map(([name, label, placeholder]) => (
                  <FormField
                    key={name}
                    control={form.control}
                    name={name}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{label}</FormLabel>
                        <FormControl>
                          <Input
                            placeholder={placeholder}
                            maxLength={200}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ))}
              </div>
              <FormField
                control={form.control}
                name='jd_post_details'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Job description</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder='Paste the job posting'
                        className='min-h-64 resize-y'
                        maxLength={JOB_DESCRIPTION_LIMIT}
                        {...field}
                      />
                    </FormControl>
                    <div className='text-muted-foreground flex flex-wrap justify-between gap-2 text-xs'>
                      <span>Reviewing saves this posting for reuse.</span>
                      <span>
                        {description.length.toLocaleString()} /{' '}
                        {JOB_DESCRIPTION_LIMIT.toLocaleString()} characters
                      </span>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {!!headings.length && (
                <div className='text-muted-foreground rounded-lg border p-3 text-sm'>
                  <p className='text-foreground mb-1 font-medium'>
                    Posting sections
                  </p>
                  <ul className='flex flex-wrap gap-x-4 gap-y-1'>
                    {[...new Set(headings)].map((heading) => (
                      <li key={heading}>{heading.replace(/:$/, '')}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </fieldset>
        {error && (
          <p role='alert' className='text-destructive text-sm'>
            {error}
          </p>
        )}
        <div className='flex justify-end'>
          <Button type='submit' disabled={!profileId || busy}>
            {busy && <Loader2 className='h-4 w-4 animate-spin' />}
            {requirements
              ? isNavigating
                ? 'Opening resume…'
                : busy
                  ? 'Creating resume…'
                  : 'Create resume'
              : busy
                ? 'Reviewing posting…'
                : 'Review requirements'}
          </Button>
        </div>
      </form>
    </Form>
  );
}
