-- 0107 (owner request 2026-12-06): reminders sent as SMS by the owner's own phone. The server queues a message here; the Wealth SMS app takes it on its next check-in, sends it with the phone's SIM and
-- reports back. Nothing is sent by the server itself. Additive only: one new table and one nullable column on wealth_sms_devices.
--   status          queued | taken | sent | failed | cancelled
--   person_id       null for the owner's own test message
--   prev_reminded_at  wealth_people.last_reminded_at before this reminder took the day, put back when the send fails or is cancelled
--   attempts        how often a taken message went back to queued because the phone did not confirm (once, then failed)
CREATE TABLE IF NOT EXISTS wealth_sms_outbox (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES wealth_users(id) ON DELETE CASCADE,
  person_id        uuid REFERENCES wealth_people(id),
  to_number        text NOT NULL CHECK (length(to_number) BETWEEN 8 AND 20),
  body             text NOT NULL CHECK (length(body) BETWEEN 1 AND 300),
  kind             text NOT NULL CHECK (kind IN ('reminder', 'test')),
  status           text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'taken', 'sent', 'failed', 'cancelled')),
  device_id        uuid REFERENCES wealth_sms_devices(id),
  attempts         integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  prev_reminded_at timestamptz,
  taken_at         timestamptz,
  sent_at          timestamptz,
  error            text CHECK (error IS NULL OR length(error) <= 200),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  crtd_dt          timestamptz NOT NULL DEFAULT now(),
  crtd_by          integer NOT NULL DEFAULT 1,
  updt_dt          timestamptz NOT NULL DEFAULT now(),
  updt_by          integer NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS wealth_sms_outbox_user_status_idx ON wealth_sms_outbox (user_id, status, created_at);
CREATE INDEX IF NOT EXISTS wealth_sms_outbox_person_idx ON wealth_sms_outbox (person_id, created_at DESC) WHERE person_id IS NOT NULL;

-- Whether the phone app can send SMS (the permission is granted); null for an app build that does not say.
ALTER TABLE wealth_sms_devices ADD COLUMN IF NOT EXISTS can_send boolean;

-- The audit columns' trigger comes from 0054. Where 0054 is not applied yet it adds the trigger to this table itself when it runs.
DO $do$
BEGIN
  IF to_regprocedure('wealth_add_audit(text)') IS NOT NULL THEN
    PERFORM wealth_add_audit('wealth_sms_outbox');
  END IF;
END $do$;
