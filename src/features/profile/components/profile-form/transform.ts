import type { ProfileWithRelations } from '@/server/routers/profile-router';
import { emptyProfile, type TProfileData } from '../../utils/form-schema';

const arr = <T>(v: T[] | null | undefined): T[] => (Array.isArray(v) ? v : []);

/** DB profile (nullable jsonb, legacy rows) → complete form values. */
export function profileToFormValues(
  profile?: ProfileWithRelations | null
): TProfileData {
  if (!profile) return emptyProfile();
  return {
    firstname: profile.firstname ?? '',
    lastname: profile.lastname ?? '',
    headline: profile.headline ?? '',
    email: profile.email ?? '',
    contactno: profile.contactno ?? '',
    country: profile.country ?? '',
    city: profile.city ?? '',
    linkedin: profile.linkedin ?? '',
    github: profile.github ?? '',
    website: profile.website ?? '',
    summary: profile.summary ?? '',
    jobs: arr(profile.jobs).map((job) => ({
      id: job.id,
      jobTitle: job.jobTitle ?? '',
      employer: job.employer ?? '',
      city: job.city ?? '',
      startDate: job.startDate ?? '',
      endDate: job.endDate ?? '',
      description: job.description ?? ''
    })),
    educations: arr(profile.educations).map((edu) => ({
      id: edu.id,
      school: edu.school ?? '',
      degree: edu.degree ?? '',
      field: edu.field ?? '',
      city: edu.city ?? '',
      startDate: edu.startDate ?? '',
      endDate: edu.endDate ?? '',
      description: edu.description ?? ''
    })),
    projects: arr(profile.projects).map((p) => ({
      name: p.name ?? '',
      description: p.description ?? '',
      link: p.link ?? '',
      technologies: arr(p.technologies)
    })),
    skills: arr(profile.skills),
    languages: arr(profile.languages),
    certifications: arr(profile.certifications),
    awards: arr(profile.awards)
  };
}
