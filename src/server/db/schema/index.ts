import { accounts } from './accounts';
import { users } from './users';
import {
  profiles,
  jobs,
  educations,
  profilesRelations,
  jobsRelations,
  educationsRelations
} from './profiles';
import { resumes } from './resumes';
import { resumeChatMessages } from './resume-chat-messages';
// Better Auth tables (generated via `@better-auth/cli generate`).
// NOTE: `account` (singular) is Better Auth's OAuth-account table and is
// distinct from the app's own `accounts` (plural) identity table.
import {
  user,
  session,
  account,
  verification,
  userRelations,
  sessionRelations,
  accountRelations
} from './auth';

export {
  // App tables
  accounts,
  users,
  profiles,
  jobs,
  educations,
  resumes,
  resumeChatMessages,

  // App relations
  profilesRelations,
  jobsRelations,
  educationsRelations,

  // Better Auth tables
  user,
  session,
  account,
  verification,

  // Better Auth relations
  userRelations,
  sessionRelations,
  accountRelations
};

export { jobPostings } from './job-postings';
