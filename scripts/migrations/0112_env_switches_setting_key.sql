-- 0112 (owner request 2026-12-06): the Active / Inactive switches on Settings > Environment are kept when the BSS restarts. One more row of wealth_settings:
-- setting_key 'env_switches', setting_value a JSON text {redis1, redis2, kafka, kafkaRefreshSeconds, standby1, standby2}, no username or password. The main database switch is not kept
-- (when it is off the table cannot be read at boot). Additive only: the allowed keys stay and one is added.
-- Not applied yet: until it is, the switches work as before and are forgotten on a restart, and the BSS logs that they could not be saved.
ALTER TABLE wealth_settings DROP CONSTRAINT IF EXISTS wealth_settings_setting_key_check;
ALTER TABLE wealth_settings ADD CONSTRAINT wealth_settings_setting_key_check CHECK (setting_key IN ('ui_to_bff', 'bff_to_bss', 'redis', 'kafka', 'signup_code', 'job_broker_fetch', 'job_gmail_fetch', 'job_evidence', 'job_interest', 'job_research', 'job_task', 'job_database_copy', 'kafka_clusters', 'env_switches'));
