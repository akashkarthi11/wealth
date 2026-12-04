-- 0090 (owner request 2026-12-01): the news research job settings are kept in Settings > Environment > Jobs. They are one more row of wealth_settings:
-- setting_key 'job_research', setting_value a short JSON text (enabled, intervalHours), no username or password. Additive only: the allowed keys stay and one is added.
-- Not applied yet: until it is, the BSS keeps the deployed defaults (on, every 3 hours) and the card on the Environment screen cannot save a change. Deploying the code first is safe.
ALTER TABLE wealth_settings DROP CONSTRAINT IF EXISTS wealth_settings_setting_key_check;
ALTER TABLE wealth_settings ADD CONSTRAINT wealth_settings_setting_key_check CHECK (setting_key IN ('ui_to_bff', 'bff_to_bss', 'redis', 'kafka', 'signup_code', 'job_broker_fetch', 'job_gmail_fetch', 'job_evidence', 'job_interest', 'job_research'));
