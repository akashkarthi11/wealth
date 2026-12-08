-- 0110 (owner request 2026-12-06): an SMS reminder can be held back to a chosen day. send_on is that day (IST); while it is set the phone is not given the message. On the day, at the phone's check-in,
-- the server re-checks the person (still owed, has a number, not reminded today), writes the final text and clears send_on, or cancels the message with a reason. Additive only: one nullable column.
ALTER TABLE wealth_sms_outbox ADD COLUMN IF NOT EXISTS send_on date;
