-- 0081 (owner request 2026-11-30): the SMS sender names of each bank are shared, not typed per phone. A row says "an SMS whose sender id contains SENDER_NAME
-- is from a bank whose name contains BANK_NAME". Approved rows are given to every phone; a user with a bank that has none suggests a name, which works for
-- that user at once (pending) and for everyone once an admin approves it on Settings > SMS senders. Additive: one table, seed rows, one menu row.
CREATE TABLE IF NOT EXISTS wealth_bank_senders (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_name    text NOT NULL CHECK (length(bank_name) BETWEEN 2 AND 60),
  sender_name  text NOT NULL CHECK (sender_name ~ '^[A-Z0-9-]{2,20}$'),
  status       text NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'rejected')),
  suggested_by uuid REFERENCES wealth_users(id) ON DELETE SET NULL,
  decided_by   uuid REFERENCES wealth_users(id) ON DELETE SET NULL,
  decided_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  crtd_dt      timestamptz NOT NULL DEFAULT now(),
  crtd_by      integer NOT NULL DEFAULT 1,
  updt_dt      timestamptz NOT NULL DEFAULT now(),
  updt_by      integer NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS wealth_bank_senders_uq ON wealth_bank_senders (upper(bank_name), sender_name);
CREATE INDEX IF NOT EXISTS wealth_bank_senders_status_idx ON wealth_bank_senders (status);

-- Common Indian bank sender ids (the part after the operator prefix, e.g. VM-HDFCBK-S). BANK_NAME is the short word found in the account's bank name.
INSERT INTO wealth_bank_senders (bank_name, sender_name) VALUES
  ('HDFC', 'HDFCBK'), ('HDFC', 'HDFCBN'),
  ('ICICI', 'ICICIB'), ('ICICI', 'ICICIT'),
  ('SBI', 'SBIINB'), ('SBI', 'SBIUPI'), ('SBI', 'SBIPSG'), ('SBI', 'SBICRD'), ('SBI', 'SBIBNK'),
  ('STATE BANK', 'SBIINB'), ('STATE BANK', 'SBIUPI'), ('STATE BANK', 'SBIPSG'), ('STATE BANK', 'SBIBNK'),
  ('AXIS', 'AXISBK'),
  ('KOTAK', 'KOTAKB'),
  ('IDFC', 'IDFCFB'),
  ('YES', 'YESBNK'),
  ('INDUSIND', 'INDUSB'),
  ('FEDERAL', 'FEDBNK'),
  ('CANARA', 'CANBNK'),
  ('BARODA', 'BOBTXN'), ('BARODA', 'BOBSMS'),
  ('PNB', 'PNBSMS'),
  ('UNION', 'UNIONB'),
  ('SLICE', 'SLICE'),
  ('AMEX', 'AMEXIN'),
  ('AU SMALL', 'AUBANK')
ON CONFLICT DO NOTHING;

INSERT INTO wealth_menus (menu_key, parent_key, label, route, menu_group, sort_order, admin_only, active)
VALUES ('settings-sms-senders', 'settings', 'SMS senders', '/settings/sms-senders', 'Tools', 25, true, true) ON CONFLICT (menu_key) DO NOTHING;

-- The audit columns' trigger comes from 0054. Where 0054 is not applied yet it adds the trigger to this table itself when it runs.
DO $do$
BEGIN
  IF to_regprocedure('wealth_add_audit(text)') IS NOT NULL THEN
    PERFORM wealth_add_audit('wealth_bank_senders');
  END IF;
END $do$;
