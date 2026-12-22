CREATE TABLE IF NOT EXISTS "job_postings" (
  "id" text PRIMARY KEY,
  "user_id" text NOT NULL REFERENCES "accounts" ("id") ON DELETE CASCADE,
  "title" text NOT NULL,
  "employer" text NOT NULL,
  "description" text NOT NULL,
  "requirements" jsonb NOT NULL,
  "revision" integer DEFAULT 1 NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "job_postings_owner_updated_idx"
  ON "job_postings" ("user_id", "updated_at");
