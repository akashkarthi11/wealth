-- 0086 (owner request 2026-11-30): a user can connect up to five Gmail mailboxes. The first stays the provider 'gmail-user'; the other four are 'gmail-user-2' to 'gmail-user-5',
-- one wealth_user_connections row each (its own token and address), so each needs its provider row here (the user table links to wealth_connections). Additive only: four rows, no column or table changes.
INSERT INTO wealth_connections (provider, label, base_url, enabled, priority, scope) VALUES
  ('gmail-user-2', 'Gmail mailbox 2 (per user)', 'https://gmail.googleapis.com', true, 2, 'user'),
  ('gmail-user-3', 'Gmail mailbox 3 (per user)', 'https://gmail.googleapis.com', true, 2, 'user'),
  ('gmail-user-4', 'Gmail mailbox 4 (per user)', 'https://gmail.googleapis.com', true, 2, 'user'),
  ('gmail-user-5', 'Gmail mailbox 5 (per user)', 'https://gmail.googleapis.com', true, 2, 'user')
ON CONFLICT (provider) DO NOTHING;
