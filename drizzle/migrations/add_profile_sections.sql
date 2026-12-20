-- Profile sections that a real resume contains but the profile had no home
-- for (they were silently dropped on import, then invented by the generator).
-- Mirrors src/server/db/schema/profiles.ts. Idempotent and purely additive:
-- nullable columns, so code that predates them keeps working.

ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "headline" text;
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "summary" text;
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "skills" jsonb;
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "languages" jsonb;
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "projects" jsonb;
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "certifications" jsonb;
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "awards" jsonb;
