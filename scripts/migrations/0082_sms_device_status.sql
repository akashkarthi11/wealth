-- 0082 (owner request 2026-11-30): what the Wealth SMS app reports about itself with each call, so the website can show whether automatic sending runs on that phone.
-- Additive only: six nullable columns on wealth_sms_devices. Never the SMS text; last_sms_seen holds a sender id and a time, as the app shows them.
ALTER TABLE wealth_sms_devices
  ADD COLUMN IF NOT EXISTS app_version   text CHECK (app_version IS NULL OR length(app_version) <= 20),
  ADD COLUMN IF NOT EXISTS auto_sending  text CHECK (auto_sending IS NULL OR auto_sending IN ('on', 'limited', 'off')),
  ADD COLUMN IF NOT EXISTS sync_minutes  integer CHECK (sync_minutes IS NULL OR sync_minutes BETWEEN 0 AND 1440),
  ADD COLUMN IF NOT EXISTS last_sms_seen text CHECK (last_sms_seen IS NULL OR length(last_sms_seen) <= 160),
  ADD COLUMN IF NOT EXISTS last_catch_up text CHECK (last_catch_up IS NULL OR length(last_catch_up) <= 160),
  ADD COLUMN IF NOT EXISTS status_at     timestamptz;
