-- 0064 (owner request 2026-11-27): API usage is counted per user as well, so the screen can show all users, one user or me.
-- user_id is the caller (wealth_users.id); the all-zero id means no user (scheduled jobs, sign-in, calls made by the system). Existing rows keep the all-zero id.
-- The key becomes day + kind + name + user. Nothing is removed. No foreign key: a user who is deleted keeps their past counts.
ALTER TABLE wealth_api_usage ADD COLUMN IF NOT EXISTS user_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000';
ALTER TABLE wealth_api_usage DROP CONSTRAINT IF EXISTS wealth_api_usage_pkey;
ALTER TABLE wealth_api_usage ADD CONSTRAINT wealth_api_usage_pkey PRIMARY KEY (day, kind, name, user_id);
CREATE INDEX IF NOT EXISTS wealth_api_usage_user_idx ON wealth_api_usage (user_id, day);
