import { pgTable, text, timestamp, serial, jsonb } from 'drizzle-orm/pg-core';
import { accounts } from './accounts';
import { relations } from 'drizzle-orm';

// Shapes of the list sections stored as jsonb on `profiles`. Everything a
// resume can contain lives on the profile so resume generation can SELECT from
// real candidate data instead of inventing it.
export type ProfileProject = {
  name: string;
  description: string; // "- " bullet lines (see features/resume/utils/rich-text)
  link: string;
  technologies: string[];
};
export type ProfileCertification = {
  name: string;
  issuer: string;
  date: string; // YYYY-MM | YYYY | ''
  link: string;
};
export type ProfileLanguage = { name: string; proficiency: string };
export type ProfileAward = {
  title: string;
  issuer: string;
  date: string;
  description: string;
};

// Main profiles table
export const profiles = pgTable('profiles', {
  id: text('id').primaryKey().notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => accounts.id),
  firstname: text('firstname').notNull(),
  lastname: text('lastname').notNull(),
  email: text('email').notNull(),
  contactno: text('contact_no').notNull(),
  country: text('country').notNull(),
  city: text('city').notNull(),
  linkedin: text('linkedin'),
  github: text('github'),
  website: text('website'),
  // Added in drizzle/migrations/add_profile_sections.sql (nullable: rows
  // created before it read as null and are treated as empty).
  headline: text('headline'),
  summary: text('summary'),
  skills: jsonb('skills').$type<string[]>(),
  languages: jsonb('languages').$type<ProfileLanguage[]>(),
  projects: jsonb('projects').$type<ProfileProject[]>(),
  certifications: jsonb('certifications').$type<ProfileCertification[]>(),
  awards: jsonb('awards').$type<ProfileAward[]>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull()
});

// Jobs table with reference to profile
export const jobs = pgTable('jobs', {
  id: serial('id').primaryKey(),
  profileId: text('profile_id')
    .notNull()
    .references(() => profiles.id),
  jobTitle: text('job_title'),
  employer: text('employer'),
  description: text('description'),
  // Dates: 'YYYY-MM' (current), 'YYYY-MM-DD' (legacy rows) or 'YYYY'. An
  // empty endDate with a startDate means the role is current ("Present").
  startDate: text('start_date'),
  endDate: text('end_date'),
  city: text('city'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull()
});

// Education table with reference to profile
export const educations = pgTable('educations', {
  id: serial('id').primaryKey(),
  profileId: text('profile_id')
    .notNull()
    .references(() => profiles.id, { onDelete: 'cascade' }),
  school: text('school'),
  degree: text('degree'),
  field: text('field'),
  description: text('description'),
  startDate: text('start_date'), // same date formats as jobs
  endDate: text('end_date'),
  city: text('city'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull()
});

// Define relationships for profiles
export const profilesRelations = relations(profiles, ({ many }) => ({
  jobs: many(jobs),
  educations: many(educations)
}));

// Define relationships for jobs
export const jobsRelations = relations(jobs, ({ one }) => ({
  profile: one(profiles, {
    fields: [jobs.profileId],
    references: [profiles.id]
  })
}));

// Define relationships for educations
export const educationsRelations = relations(educations, ({ one }) => ({
  profile: one(profiles, {
    fields: [educations.profileId],
    references: [profiles.id]
  })
}));

// Type inference
export type Profile = typeof profiles.$inferSelect;
export type NewProfile = typeof profiles.$inferInsert;
export type Job = typeof jobs.$inferSelect;
export type NewJob = typeof jobs.$inferInsert;
export type Education = typeof educations.$inferSelect;
export type NewEducation = typeof educations.$inferInsert;
