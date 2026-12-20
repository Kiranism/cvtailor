import { z } from 'zod';
import { isPartialDate } from '@/lib/dates';

// Validation is deliberately permissive about SHAPE (real resumes have
// two-letter names, international phone numbers, year-only dates, no degree)
// and strict only where bad data would break the product: an entry needs an
// identity, and dates must be in the stored partial-date format.

const partialDate = z
  .string()
  .refine(isPartialDate, { message: 'Use a month and year' });

const optionalText = z.string().trim().optional().default('');

// End must not precede start. Compared at the shared precision, so a
// year-only end ("2019") never conflicts with a month start ("2019-05").
const endNotBeforeStart = (start: string, end: string) => {
  if (!start || !end) return true;
  const n = Math.min(start.length, end.length, 7);
  return end.slice(0, n) >= start.slice(0, n);
};

export const jobSchema = z
  .object({
    id: z.number().optional(), // existing row id during updates
    jobTitle: optionalText,
    employer: optionalText,
    description: optionalText,
    startDate: partialDate.default(''),
    // '' + a startDate = current role ("Present")
    endDate: partialDate.default(''),
    city: optionalText
  })
  .refine((j) => j.jobTitle || j.employer, {
    message: 'Add a job title or an employer',
    path: ['jobTitle']
  })
  .refine((j) => endNotBeforeStart(j.startDate, j.endDate), {
    message: 'End date is before the start date',
    path: ['endDate']
  });

export const educationSchema = z
  .object({
    id: z.number().optional(),
    school: optionalText,
    degree: optionalText,
    field: optionalText,
    description: optionalText,
    startDate: partialDate.default(''),
    endDate: partialDate.default(''),
    city: optionalText
  })
  .refine((e) => e.school || e.degree, {
    message: 'Add a school or a degree',
    path: ['school']
  })
  .refine((e) => endNotBeforeStart(e.startDate, e.endDate), {
    message: 'End date is before the start date',
    path: ['endDate']
  });

export const projectSchema = z.object({
  name: z.string().trim().min(1, { message: 'Add a project name' }),
  description: optionalText,
  link: optionalText,
  technologies: z.array(z.string().trim().min(1)).default([])
});

export const certificationSchema = z.object({
  name: z.string().trim().min(1, { message: 'Add a certification name' }),
  issuer: optionalText,
  date: partialDate.default(''),
  link: optionalText
});

export const languageSchema = z.object({
  name: z.string().trim().min(1, { message: 'Add a language' }),
  proficiency: optionalText
});

export const awardSchema = z.object({
  title: z.string().trim().min(1, { message: 'Add an award title' }),
  issuer: optionalText,
  date: partialDate.default(''),
  description: optionalText
});

export const profileSchema = z.object({
  firstname: z.string().trim().min(1, { message: 'Add your first name' }),
  lastname: optionalText,
  headline: optionalText,
  email: z
    .string()
    .trim()
    .refine((v) => v === '' || z.string().email().safeParse(v).success, {
      message: 'Enter a valid email address'
    })
    .default(''),
  // Free text: "+44 20 7946 0958", "(555) 123-4567 ext. 2" are all valid.
  contactno: z
    .string()
    .trim()
    .max(40, { message: 'Phone number is too long' })
    .default(''),
  country: optionalText,
  city: optionalText,
  linkedin: optionalText,
  github: optionalText,
  website: optionalText,
  summary: optionalText,
  jobs: z.array(jobSchema).default([]),
  educations: z.array(educationSchema).default([]),
  projects: z.array(projectSchema).default([]),
  skills: z.array(z.string().trim().min(1)).default([]),
  languages: z.array(languageSchema).default([]),
  certifications: z.array(certificationSchema).default([]),
  awards: z.array(awardSchema).default([])
});

export const updateProfileSchema = profileSchema.extend({
  id: z.string()
});

// Form values (input side: defaults may be absent before validation).
export type TProfileFormValues = z.input<typeof profileSchema>;
// Validated, defaults applied — what the server persists.
export type TProfileData = z.output<typeof profileSchema>;
export type TUpdateProfileFormValues = z.input<typeof updateProfileSchema>;
export type TJobFormValues = z.input<typeof jobSchema>;
export type TEducationFormValues = z.input<typeof educationSchema>;

export const emptyProfile = (): TProfileData => ({
  firstname: '',
  lastname: '',
  headline: '',
  email: '',
  contactno: '',
  country: '',
  city: '',
  linkedin: '',
  github: '',
  website: '',
  summary: '',
  jobs: [],
  educations: [],
  projects: [],
  skills: [],
  languages: [],
  certifications: [],
  awards: []
});
