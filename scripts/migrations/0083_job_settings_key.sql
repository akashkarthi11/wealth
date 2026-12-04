-- 0083 (owner request 2026-11-30): the Angel One timed fetch settings are kept in Settings > Environment > Jobs. They are one more row of wealth_settings:
-- setting_key 'job_broker_fetch', setting_value a short JSON text (enabled, defaultMinutes, minutes, holidayRuns, holidayMinutes), no username or password. Additive only.
-- Not applied yet: the BSS keeps the deployed defaults while the row cannot be saved, so deploying the code before this migration is safe.
ALTER TABLE wealth_settings DROP CONSTRAINT IF EXISTS wealth_settings_setting_key_check;
ALTER TABLE wealth_settings ADD CONSTRAINT wealth_settings_setting_key_check CHECK (setting_key IN ('ui_to_bff', 'bff_to_bss', 'redis', 'kafka', 'signup_code', 'job_broker_fetch'));
