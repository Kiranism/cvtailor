import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp
} from 'drizzle-orm/pg-core';
import type { Requirement } from '@/features/job/posting';
import { accounts } from './accounts';

export const jobPostings = pgTable(
  'job_postings',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    employer: text('employer').notNull(),
    description: text('description').notNull(),
    requirements: jsonb('requirements').$type<Requirement[]>().notNull(),
    revision: integer('revision').default(1).notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull()
  },
  (table) => [
    index('job_postings_owner_updated_idx').on(table.userId, table.updatedAt)
  ]
);
