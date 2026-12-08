-- 0106: how to reach a person who owes money, and when they were last reminded by email.
--   wealth_people.mobile            digits with an optional leading + (WhatsApp and SMS reminders are sent from the owner's own phone)
--   wealth_people.email             where the email reminder goes
--   wealth_people.last_reminded_at  set when an email reminder is sent; one email reminder per person per day
-- Additive; nothing is deleted.
ALTER TABLE wealth_people ADD COLUMN IF NOT EXISTS mobile text;
ALTER TABLE wealth_people ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE wealth_people ADD COLUMN IF NOT EXISTS last_reminded_at timestamptz;
