-- 0077 (owner request 2026-11-27): the sign-up access code can be set in Settings > Environment. It is one more row of wealth_settings:
-- setting_value 'saved' (password_enc holds the code, encrypted), 'closed' (no sign-up) or 'deployed' (use the server's WEALTH_ACCESS_KEY). Additive only.
ALTER TABLE wealth_settings DROP CONSTRAINT IF EXISTS wealth_settings_setting_key_check;
ALTER TABLE wealth_settings ADD CONSTRAINT wealth_settings_setting_key_check CHECK (setting_key IN ('ui_to_bff', 'bff_to_bss', 'redis', 'kafka', 'signup_code'));
