import { z } from 'zod';

export const JOB_DESCRIPTION_LIMIT = 20_000;

export const postingSchema = z.object({
  jd_job_title: z.string().trim().min(3, 'Enter a job title').max(200),
  employer: z.string().trim().min(1, 'Enter an employer').max(200),
  jd_post_details: z
    .string()
    .trim()
    .min(3, 'Paste a job description')
    .max(JOB_DESCRIPTION_LIMIT)
});

export const requirementSchema = z.object({
  term: z.string().trim().min(1).max(200),
  importance: z.enum(['required', 'preferred']),
  kind: z.enum([
    'skill',
    'experience',
    'education',
    'responsibility',
    'seniority',
    'certification',
    'other'
  ]),
  quote: z.string().trim().min(1).max(600)
});

export const requirementsSchema = z.array(requirementSchema).max(32);
export type Requirement = z.infer<typeof requirementSchema>;

export type RequirementMatch = Requirement & {
  evidence: { section: string; text: string; listed: boolean } | null;
};

export const postingVersionSchema = z.object({
  id: z.string().min(1).max(100),
  revision: z.number().int().positive()
});
