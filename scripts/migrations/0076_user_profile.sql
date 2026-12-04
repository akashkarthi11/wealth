-- 0076 (owner request 2026-11-27): the My profile screen. A user sets a display name and a mobile number, and two preferences: how dates are shown and which screen opens after sign-in.
-- Four nullable columns on wealth_users (null = not set). The date format is one of three codes; the home screen is the key of a menu entry. Additive only.
ALTER TABLE wealth_users ADD COLUMN IF NOT EXISTS display_name text;
ALTER TABLE wealth_users ADD COLUMN IF NOT EXISTS mobile text;
ALTER TABLE wealth_users ADD COLUMN IF NOT EXISTS pref_date_format text;
ALTER TABLE wealth_users ADD COLUMN IF NOT EXISTS pref_home text;

ALTER TABLE wealth_users DROP CONSTRAINT IF EXISTS wealth_users_display_name_check;
ALTER TABLE wealth_users ADD CONSTRAINT wealth_users_display_name_check CHECK (display_name IS NULL OR length(display_name) BETWEEN 1 AND 60);
ALTER TABLE wealth_users DROP CONSTRAINT IF EXISTS wealth_users_mobile_check;
ALTER TABLE wealth_users ADD CONSTRAINT wealth_users_mobile_check CHECK (mobile IS NULL OR mobile ~ '^[0-9+ -]{7,20}$');
ALTER TABLE wealth_users DROP CONSTRAINT IF EXISTS wealth_users_pref_date_format_check;
ALTER TABLE wealth_users ADD CONSTRAINT wealth_users_pref_date_format_check CHECK (pref_date_format IS NULL OR pref_date_format IN ('short', 'numeric', 'iso'));
ALTER TABLE wealth_users DROP CONSTRAINT IF EXISTS wealth_users_pref_home_check;
ALTER TABLE wealth_users ADD CONSTRAINT wealth_users_pref_home_check CHECK (pref_home IS NULL OR pref_home ~ '^[a-z0-9-]{1,40}$');
