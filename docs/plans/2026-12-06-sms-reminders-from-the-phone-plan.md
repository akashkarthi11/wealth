# SMS reminders sent from the owner's phone

| Field | Value |
|---|---|
| Date | 2026-12-06 |
| Status | **Draft for owner review** — no code until decisions D1–D6 are answered and the e-mail reminders work (migration 0106) is pushed |
| Owner request | "can i initiate msg from this app to other via mobile number from app" · "no with sms app we have auto initiate" · "make md of plan" |
| Builds on | Migration `0106_people_contact_reminders.sql` (`wealth_people.mobile`, `email`, `last_reminded_at`), the e-mail reminder endpoint `/reminders/email` and its once-per-day claim (`claimReminder` / `releaseReminder`), both uncommitted in another session at the time of writing |
| Standing rules | [rules.md](../../rules.md): no deletes; migrations additive; production writes and deploys need owner approval; secrets never printed |

## 1. What it does

The owner presses **Remind by SMS** on a Lend person, or a rule queues a reminder before a due date. The Wealth SMS app on the
owner's Android phone picks the message up on its next check-in, sends it with the phone's own SIM, and reports back. The person
gets a normal SMS from the owner's number with the amount owed and the payment link. Nothing is sent by the server itself.

What it is not: WhatsApp cannot be sent silently from an app, so WhatsApp stays a tap-to-send link.

## 2. Flow

```
Lend page            BSS                         Phone app (every sync tick, 1–3 min)
Remind by SMS  ───►  queue row (status queued)
                     ◄── push: status + SMS read ───  sends bank SMS as today
                     ─── push result + outbox ────►   gets up to N queued messages
                                                      SmsManager.sendTextMessage per message
                     ◄── /sms-ingest/sent ─────────   sent / failed per message id
                     row → sent (sent_at) or failed (error)
Lend page shows "Reminded by SMS · 6 Dec 10:14" or "SMS failed: no SIM"
```

The app already calls `/api/sms-ingest/push` on every tick with `SmsPhoneStatusDto` and the new bank messages. The outbox
rides on that call, so the phone needs no new timer and no new endpoint to poll. One new call reports delivery.

## 3. Server (BSS, wealth-common)

### 3.1 Migration `0107_sms_outbox.sql` (additive)

```sql
CREATE TABLE IF NOT EXISTS wealth_sms_outbox (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL,
  person_id   uuid NOT NULL,
  to_number   text NOT NULL,            -- from wealth_people.mobile at queue time
  body        text NOT NULL,            -- final text, max 300 chars (2 SMS segments)
  kind        text NOT NULL,            -- 'reminder' now; 'test' for the owner's own number
  status      text NOT NULL DEFAULT 'queued',   -- queued | taken | sent | failed | cancelled
  device_id   uuid,                     -- wealth_sms_devices.id that took it
  taken_at    timestamptz,
  sent_at     timestamptz,
  error       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_sms_outbox_user_status ON wealth_sms_outbox (user_id, status, created_at);
```

No change to `wealth_people`: the mobile number and `last_reminded_at` from 0106 are reused.

### 3.2 Queueing (PeopleService)

`POST /people/reminders/sms` `{ personId }` (owner, signed in):

1. Person exists, open, not hidden, has `mobile`, owes more than zero.
2. The owner has at least one linked phone with `auto_sending = 'on'` seen in the last 30 minutes; else `SMS_PHONE_OFFLINE` and nothing is queued (the owner is told to open the app).
3. `claimReminder(userId, personId, startOfTodayIST)` — the same once-per-day claim as e-mail. **D1** decides whether e-mail and SMS share the day or get one each.
4. Daily cap: at most `SMS_OUTBOX_PER_DAY` (20) rows queued today per user; `SMS_DAILY_LIMIT` when exceeded.
5. Body from one template (no free text, so the SIM never sends arbitrary content):
   `"{ownerName}: ₹{owed} is pending with me. Pay here {payLink} — Wealth"`, cut to 300 characters. `payLink` is the person's
   `/pay` page with the amount, as the Lend "Payment link" button builds it today.
6. INSERT `queued`; evict the people cache.

Cancel: `POST /people/reminders/sms/cancel` `{ outboxId }` while `queued`.

A scheduled rule ("remind N days before due") is **D4**; the first release is manual only.

### 3.3 Hand-off to the phone (SmsService)

- `SmsPushResultDto` gets `List<SmsOutboxItemDto> outbox` (`id`, `to`, `body`). On every push, after the bank messages are
  stored, up to `SMS_OUTBOX_BATCH` (5) rows with `status = 'queued'` for that user are moved to `taken` with `device_id` and
  `taken_at`, in one `UPDATE … RETURNING` so two phones never take the same row.
- `POST /sms-ingest/sent` `{ token, results: [{ id, ok, error }] }` → `sent` with `sent_at`, or `failed` with the error. A
  `failed` row calls `releaseReminder` so the owner can try again the same day.
- Reaper: a row `taken` for more than 15 minutes with no report goes back to `queued` once, then `failed` ("phone did not
  confirm"). Runs inside the existing BFF minute tick that already calls the BSS (`/internal/...`), no new job.

### 3.4 Lend page data

`PersonDto` gains `lastSmsAt`, `lastSmsStatus`, `lastSmsError`, `smsQueued` (count). The people overview query joins the
newest outbox row per person.

## 4. Phone app (wealth-sms-android, build 28)

- `AndroidManifest`: `android.permission.SEND_SMS`. Asked once at link time with a plain explanation; if refused, the app
  reports `auto_sending` as today and tells the server `canSend = false` in `SmsPhoneStatusDto`, so the server never queues.
- `Sender.push` reads `outbox` from the push result. For each item: `SmsManager.getDefault().sendTextMessage(to, null, body,
  sentIntent, null)`; a `PendingIntent` result receiver maps `RESULT_OK` / `RESULT_ERROR_*` to ok or an error text. Multi-part
  bodies use `divideMessage` + `sendMultipartTextMessage`.
- Results are reported at once with `/sms-ingest/sent`; on network failure they are kept in the existing local queue and
  retried on the next tick (same mechanism as unsent bank SMS).
- The app's status line shows "Sent 1 reminder at 10:14 am" and the About card lists the last 5 sends.
- Dual SIM: the default SMS subscription is used. **D5** decides whether to let the owner pick a SIM.
- A hard client-side cap mirrors the server: never more than 5 per tick and 20 per day, whatever the server sends.

## 5. Web (wealth-ui-dev)

- Lend person card: **Remind by SMS** beside Share link and Payment link, enabled only when the person has a mobile number,
  owes money, and the phone is online. Disabled state explains why ("Add a mobile number", "Phone app is offline").
- After queueing: "Queued · the phone sends it within about a minute", then "Reminded by SMS · 6 Dec 10:14" or
  "SMS failed: {error} · Try again".
- SMS card (phone health): "Can send SMS: yes/no", sends today, last send.
- Settings > Reminders: the template preview with the owner's name, and the daily cap (read only).

## 6. Rollout

1. Other session pushes 0106 + e-mail reminders (prerequisite).
2. Migration 0107 applied to the live database on the BFF server (owner approval).
3. BSS + common pushed through the relay, CI deploys, health checked.
4. App build 28 published; owner installs, grants SEND_SMS.
5. **Test send to the owner's own number first** (`kind = 'test'`, button on the SMS card). Only after that is the Lend
   button enabled.
6. Web deployed to Vercel.

## 7. Risks and limits

- **Play Protect.** An app that reads and sends SMS is in the most-restricted class. Expect a stronger install warning on
  build 28 and assume the pending Play Protect appeal will not succeed while SEND_SMS is in the app. Sideload stays the route.
- **Carrier spam filters.** Identical texts to many numbers from one SIM can get the number rate-limited. The caps (5 per
  tick, 20 per day, one per person per day) and the single template keep volume low.
- **Cost.** Each SMS is billed to the owner's plan; the pay link makes most texts 2 segments.
- **Phone must be on and online.** If it is off, reminders wait as `queued`; the Lend page says so. Nothing is sent twice:
  a row is taken once, and a lost report ends as `failed`, never re-sent silently.
- **Wrong number.** The number is whatever is saved on the person; the first release shows it on the confirmation dialog
  before queueing.
- **Privacy.** The body carries the owner's name, the amount and the pay link, nothing else about the person. Outbox rows are
  kept (no delete rule) and visible only to the owner.

## 8. Decisions for the owner

| # | Question | Default if not answered |
|---|---|---|
| D1 | Does one reminder per person per day cover e-mail **and** SMS together, or one of each? | Together (one claim) |
| D2 | Template text — keep the one in §3.2, or your wording? | §3.2 wording |
| D3 | Daily cap 20 and 5 per tick — fine? | Yes |
| D4 | Automatic reminders before a due date (e.g. 3 days before, then on the day) in this release, or manual only first? | Manual only |
| D5 | Dual SIM: default SIM only, or a SIM picker in the app? | Default SIM |
| D6 | Keep the Play Protect appeal going without SEND_SMS (build 27), and ship SMS sending as a separate build line? | One build line (28 has SEND_SMS) |

## 9. Estimate

| Part | Work |
|---|---|
| Migration 0107, DAO, queue/cancel/sent endpoints, outbox in push, reaper, tests | BSS + common, about half a day |
| App build 28: permission, sender, result receiver, status, caps | about half a day, plus the owner's install and test send |
| Lend button, states, SMS card fields | web, about a quarter day |

## 10. Implementation notes (2026-12-06)

Built with the defaults D1 to D6 (one daily claim shared with e-mail, the §3.2 template, caps of 20 a day and 5 per check-in, manual only, default SIM, one build line with SEND_SMS).

- Migration numbers matched the plan: 0106 (people contact and `last_reminded_at`, shipped with the e-mail reminders) and 0107 (`wealth_sms_outbox`, `wealth_sms_devices.can_send`). Both applied to the live local database on 2026-12-06; Neon (standby) is over its quota, so neither is applied there.
- Built on `claimReminder` / `releaseReminder` of the e-mail reminder; a failed, cancelled or never-confirmed message gives the person's day back.
- Deviations from the text above:
  - "Phone online" is not a fixed 30 minutes: a phone counts as online when it checked in within twice its own check-in interval (at least 30, at most 150 minutes), because the default check-in interval is 30 minutes. A phone whose automatic sending is "limited" counts too; only "off" does not.
  - The overview carries `smsReady` (a phone that can send checked in recently); the Remind by SMS button stays disabled, with its reason, until it is true. Nothing needs switching on by hand.
  - The phone keeps its own per-message state, so a message taken a second time (result lost on the way) is reported, never sent twice.
  - A test message goes to the owner's own profile mobile number (Settings, Connections, SMS card, "Send test SMS", shown once the phone reports it can send).
- Android source is `wealth-sms-android` (Outbox.java, SmsSentReceiver.java, Config, SyncJob, MainActivity, manifest). It cannot be compiled on the development PC (no Android SDK); GitHub Actions builds it.
- Tests: BSS `SmsReminderServiceImpleTest`, `SmsOutboxHandoffTest`; BFF `SmsReminderValidatorTest`.
- Result: pushed 2026-12-06; GitHub built it as build 30 (versionCode is the run number, so not 28), signed with the release key, in the release "latest" (wealth-sms.apk). Migration 0107 applied to the live local database after a backup; BSS, BFF and the web app are live.
