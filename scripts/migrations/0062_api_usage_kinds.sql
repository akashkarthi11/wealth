-- API usage kinds (owner request 2026-11-27): the "internal" count is split into 'bff' (our BFF APIs, reported by the BFF) and 'bss' (our BSS APIs), 'external'
-- stays the third-party APIs we call, and scheduled jobs are counted as 'job' (calls = runs). Only the allowed values of wealth_api_usage.kind change; any
-- row saved as 'internal' is a BSS count and becomes 'bss'. Nothing is removed.
UPDATE wealth_api_usage SET kind = 'bss' WHERE kind = 'internal';

ALTER TABLE wealth_api_usage DROP CONSTRAINT IF EXISTS wealth_api_usage_kind_check;
ALTER TABLE wealth_api_usage ADD CONSTRAINT wealth_api_usage_kind_check CHECK (kind IN ('bff', 'bss', 'external', 'job'));
