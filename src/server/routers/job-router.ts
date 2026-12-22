import { and, desc, eq } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { postingSchema, postingVersionSchema } from '@/features/job/posting';
import { db } from '../db';
import { jobPostings, profiles } from '../db/schema';
import { j, privateProcedure } from '../jstack';
import {
  extractJobRequirements,
  matchJobRequirements
} from '../services/job-requirements';

export function ownedPosting(userId: string, id: string) {
  return and(eq(jobPostings.id, id), eq(jobPostings.userId, userId));
}

export const jobRouter = j.router({
  list: privateProcedure.query(async ({ c, ctx }) => {
    const postings = await db.query.jobPostings.findMany({
      columns: {
        id: true,
        title: true,
        employer: true,
        description: true,
        revision: true
      },
      where: eq(jobPostings.userId, ctx.user.id),
      orderBy: desc(jobPostings.updatedAt)
    });
    return c.json(postings);
  }),

  review: privateProcedure
    .input(
      postingSchema.extend({
        profileId: z.string(),
        saved: postingVersionSchema.optional()
      })
    )
    .mutation(async ({ c, ctx, input }) => {
      const userId = ctx.user.id;
      const profile = await db.query.profiles.findFirst({
        where: and(
          eq(profiles.id, input.profileId),
          eq(profiles.userId, userId)
        ),
        with: { jobs: true, educations: true }
      });
      if (!profile)
        throw new HTTPException(404, { message: 'Profile not found' });

      const { saved } = input;
      const existing = saved
        ? await db.query.jobPostings.findFirst({
            where: ownedPosting(userId, saved.id)
          })
        : undefined;
      if (saved && existing?.revision !== saved.revision) {
        throw new HTTPException(409, {
          message: 'This posting changed. Reload it before reviewing again.'
        });
      }

      const title = input.jd_job_title;
      const employer = input.employer;
      const description = input.jd_post_details;
      let requirements = existing?.requirements ?? [];
      if (
        !existing ||
        existing.description !== description ||
        existing.title !== title
      ) {
        try {
          requirements = await extractJobRequirements(title, description);
        } catch {
          throw new HTTPException(502, {
            message:
              'Could not analyze the job description. Try again in a moment.'
          });
        }
      }

      let posting = existing;
      const fields = { title, employer, description, requirements };
      if (!existing) {
        [posting] = await db
          .insert(jobPostings)
          .values({ id: nanoid(), userId, ...fields })
          .returning();
      } else if (
        existing.title !== title ||
        existing.employer !== employer ||
        existing.description !== description
      ) {
        [posting] = await db
          .update(jobPostings)
          .set({
            ...fields,
            revision: existing.revision + 1,
            updatedAt: new Date()
          })
          .where(
            and(
              ownedPosting(userId, existing.id),
              eq(jobPostings.revision, existing.revision)
            )
          )
          .returning();
      }
      if (!posting) {
        throw new HTTPException(409, {
          message: 'This posting changed. Reload it before reviewing again.'
        });
      }

      return c.json({
        id: posting.id,
        revision: posting.revision,
        requirements: matchJobRequirements(requirements, profile)
      });
    })
});
