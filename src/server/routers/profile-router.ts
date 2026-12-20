import { z } from 'zod';
import { j, privateProcedure } from '../jstack';
import {
  profileSchema,
  type TProfileData
} from '@/features/profile/utils/form-schema';
import { db } from '../db';
import { profiles, resumes } from '../db/schema';
import { and, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import {
  Education,
  educations,
  Job,
  jobs,
  Profile
} from '../db/schema/profiles';
import {
  MAX_RESUME_CHARS,
  parseResumeToProfile
} from '../services/parse-profile';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Columns written from validated form data (create + update share this).
const profileColumns = (d: TProfileData) => ({
  firstname: d.firstname,
  lastname: d.lastname,
  headline: d.headline || null,
  email: d.email,
  contactno: d.contactno,
  country: d.country,
  city: d.city,
  linkedin: d.linkedin || null,
  github: d.github || null,
  website: d.website || null,
  summary: d.summary || null,
  skills: d.skills,
  languages: d.languages,
  projects: d.projects,
  certifications: d.certifications,
  awards: d.awards
});

async function insertChildRows(tx: Tx, profileId: string, d: TProfileData) {
  if (d.jobs.length > 0) {
    await tx.insert(jobs).values(
      d.jobs.map((job) => ({
        profileId,
        jobTitle: job.jobTitle,
        employer: job.employer,
        description: job.description || null,
        startDate: job.startDate,
        endDate: job.endDate,
        city: job.city
      }))
    );
  }
  if (d.educations.length > 0) {
    await tx.insert(educations).values(
      d.educations.map((edu) => ({
        profileId,
        school: edu.school,
        degree: edu.degree,
        field: edu.field,
        description: edu.description || null,
        startDate: edu.startDate,
        endDate: edu.endDate,
        city: edu.city
      }))
    );
  }
}

export const profileRouter = j.router({
  // Resume text → profile DRAFT. Writes nothing: the client shows the draft
  // in the profile form for review, and only createProfile persists it.
  parseResume: privateProcedure
    .input(
      z.object({
        // Small slack over the parser's own cap: it truncates and warns.
        text: z
          .string()
          .trim()
          .min(50, 'Resume text is too short to parse')
          .max(MAX_RESUME_CHARS * 2)
      })
    )
    .mutation(async ({ c, input }) => {
      const parsed = await parseResumeToProfile(input.text);
      return c.json(parsed);
    }),

  getProfiles: privateProcedure.query(async ({ c, ctx }) => {
    const { user } = ctx;

    // Fetch profiles along with related jobs and educations
    const userProfiles = (await db.query.profiles.findMany({
      where: eq(profiles.userId, user.id),
      with: {
        jobs: true, // Include related jobs
        educations: true // Include related educations
      }
    })) as ProfileWithRelations[];

    return c.json(userProfiles);
  }),

  getProfile: privateProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ c, ctx, input }) => {
      const { user } = ctx;

      const profile = (await db.query.profiles.findFirst({
        where: and(eq(profiles.id, input.id), eq(profiles.userId, user.id)),
        with: { jobs: true, educations: true }
      })) as ProfileWithRelations | undefined;

      // Returns null when not found or not owned by the caller (no IDOR).
      return c.json(profile ?? null);
    }),

  createProfile: privateProcedure
    .input(profileSchema)
    .mutation(async ({ c, ctx, input }) => {
      const { user } = ctx;

      return await db.transaction(async (tx) => {
        const [createdProfile] = await tx
          .insert(profiles)
          .values({ id: nanoid(), userId: user.id, ...profileColumns(input) })
          .returning();

        await insertChildRows(tx, createdProfile.id, input);

        const completeProfile = await tx.query.profiles.findFirst({
          where: (profiles, { eq }) => eq(profiles.id, createdProfile.id),
          with: { jobs: true, educations: true }
        });

        return c.json(completeProfile);
      });
    }),

  updateProfile: privateProcedure
    .input(z.object({ id: z.string(), ...profileSchema.shape }))
    .mutation(async ({ c, ctx, input }) => {
      const { id, ...inputData } = input;
      const { user } = ctx;

      // Ownership check: you may only update your own profile.
      const owned = await db.query.profiles.findFirst({
        where: eq(profiles.id, id)
      });
      if (!owned || owned.userId !== user.id) {
        return c.json({ error: 'Not found' }, 404);
      }

      return await db.transaction(async (tx) => {
        await tx
          .update(profiles)
          .set({ ...profileColumns(inputData), updatedAt: new Date() })
          .where(and(eq(profiles.id, id), eq(profiles.userId, user.id)));

        // Replace child rows wholesale (the form always sends the full list).
        await tx.delete(jobs).where(eq(jobs.profileId, id));
        await tx.delete(educations).where(eq(educations.profileId, id));
        await insertChildRows(tx, id, inputData);

        const completeProfile = await tx.query.profiles.findFirst({
          where: (profiles, { eq }) => eq(profiles.id, id),
          with: { jobs: true, educations: true }
        });

        return c.json(completeProfile);
      });
    }),

  deleteProfile: privateProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ c, ctx, input }) => {
      const { user } = ctx;
      const { id } = input;

      const owned = await db.query.profiles.findFirst({
        where: eq(profiles.id, id)
      });
      if (!owned || owned.userId !== user.id) {
        return c.json({ error: 'Not found' }, 404);
      }

      // Delete dependents first (resumes + jobs have no FK cascade), then the
      // profile itself. Wrapped in a transaction so it is all-or-nothing.
      await db.transaction(async (tx) => {
        await tx.delete(resumes).where(eq(resumes.profileId, id));
        await tx.delete(jobs).where(eq(jobs.profileId, id));
        await tx.delete(educations).where(eq(educations.profileId, id));
        await tx
          .delete(profiles)
          .where(and(eq(profiles.id, id), eq(profiles.userId, user.id)));
      });

      return c.json({ id });
    })
});

export type ProfileWithRelations = Profile & {
  jobs: Job[];
  educations: Education[];
};
