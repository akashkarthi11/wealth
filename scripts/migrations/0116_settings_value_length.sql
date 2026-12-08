-- 0116 (owner request 2026-12-08): wealth_settings.setting_value may be up to 2000 characters, not 300. The kafka_clusters row (clusters with encrypted passwords and the purpose choices) reached 299,
-- so choosing a cluster for one more Kafka topic failed with a check violation. Widening only: every existing value still fits.
ALTER TABLE wealth_settings DROP CONSTRAINT IF EXISTS wealth_settings_setting_value_check;
ALTER TABLE wealth_settings ADD CONSTRAINT wealth_settings_setting_value_check CHECK (length(setting_value) BETWEEN 1 AND 2000);
