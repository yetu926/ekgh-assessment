# n8n workflow — psychiatry follow-up bot (Telegram)

`eka-kotebe-psychiatry-followup.json` is a between-visits follow-up bot for
patients already under the care of the psychiatry team: medication and
appointment reminders out, a short weekly check-in back, and an alert to the
duty clinician the moment an answer or a message looks concerning.

```
Every hour, 07:00–21:00
  └─ read Patients tab
       └─ who is due? ──┬─ medication reminder (their own times)
                        ├─ appointment reminder (day before 09:00, day of 07:00)
                        └─ weekly check-in, question 1
                              └─ send → log to Outbound

Telegram message from a patient
  └─ find them by chat id
       └─ triage, in this order
            ├─ not on the roster → one fixed sentence, nothing else
            ├─ STOP             → active = NO, confirm
            ├─ crisis wording   → crisis numbers + page the clinician + log
            ├─ answer to an open check-in → score it, next question
            │                              └─ MEDIUM/HIGH → page the clinician
            └─ anything else    → AI assistant → reply → log
```

Two companion files sit beside this one:

- `followup-setup-walkthrough.md` — the ordered checklist for getting it
  running and tested against your own Telegram account.
- `followup-amharic-draft.md` — Amharic wording awaiting clinician review.

## Read this before you activate it

This is a reminder-and-triage tool, not a treatment tool, and the whole
design depends on that staying true.

- **It never gives clinical advice.** The assistant's system prompt forbids
  diagnosis, any comment on medication or dosing, and any reading of results.
  Everything clinical is handed back to the clinic with a phone number.
- **Crisis wording is matched before anything else happens** — before scoring,
  and before the model ever sees the message. That check is a plain keyword
  list, so it cannot be talked out of firing.
- **It never tells a patient somebody is reading.** Both the crisis reply and
  the system prompt say plainly that this is automated.
- **Nobody is contacted without consent.** A patient only receives anything
  while `consent` and `active` are both `YES`, and `STOP` sets `active` to
  `NO` on the next message, before any other handling.
- **It never enrols anyone.** A chat id that is not already on the `Patients`
  tab gets one sentence pointing at the clinic. The id and Telegram display
  name are parked on the `Pending` tab so staff can enrol them properly after
  taking consent; what they wrote is not stored and never reaches the model.

Two things are your responsibility and the workflow cannot do them for you:

1. **Fill in the phone numbers.** `EMERGENCY_PHONE`, `CRISIS_LINE` and
   `CLINIC_PHONE` sit at the top of both Code nodes as placeholders. A crisis
   reply that hands somebody `YOUR_CRISIS_LINE_NUMBER` is worse than no bot at
   all. Use numbers you have confirmed are answered at the hours this bot runs.
2. **Decide who watches the alerts.** A page to a clinician who is off shift
   is not an escalation path. Point `clinician_chat_id` and `clinician_email`
   at whoever is actually on duty, and agree how fast an alert gets answered
   before any patient is enrolled.

Telegram is not an encrypted medical channel. Keep the `Patients` tab to a
patient code rather than a full name where you can — `preferred_name` is only
used to address the patient, so a first name is enough — and restrict the
spreadsheet to the care team.

## Setup

### 1. The bot

Talk to `@BotFather` on Telegram, `/newbot`, and keep the token. In n8n create
a **Telegram** credential called `Telegram psychiatry bot` with that token;
both Telegram nodes and the trigger use it.

In BotFather, set `/setjoingroups` to Disable and `/setprivacy` to Enable, so
the bot only ever sees direct messages addressed to it.

### 2. Credentials

| Credential | Used by |
| --- | --- |
| `Telegram psychiatry bot` | trigger + 8 send nodes |
| `Google Sheets account` | 9 sheet nodes |
| `Gmail account` | clinician alert e-mail |
| `Anthropic account` | the chat model |

The export carries empty credential ids on purpose — pick each one in the node
after import. The Google credential from the assessment-intake workflow works
here too.

### 3. Spreadsheet

Create one spreadsheet with four tabs and replace
`YOUR_FOLLOWUP_SPREADSHEET_ID` in all nine Sheets nodes.

| Tab | Headers |
| --- | --- |
| `Patients` | import `followup-patients-headers.csv` |
| `Pending` | import `followup-pending-headers.csv` |
| `Outbound` | import `followup-outbound-headers.csv` |
| `Responses` | import `followup-responses-headers.csv` |
| `Alerts` | import `followup-alerts-headers.csv` |

**Format every chat id and timestamp column as plain text** (Format →
Number → Plain text) before you put any data in: `telegram_chat_id` and
`clinician_chat_id` on `Patients`, `chat_id` and `last_seen` on `Pending`,
`chat_id` and `timestamp` on the other three. Sheets otherwise turns a chat
id into a rounded number and a timestamp into a date cell, and both lookups
then miss.

### 4. The `Patients` tab

One row per enrolled patient.

| Column | What goes in it |
| --- | --- |
| `patient_code` | your own identifier, e.g. `P-014`. Used everywhere else |
| `preferred_name` | how the bot addresses them — a first name is enough |
| `telegram_chat_id` | see enrolment below |
| `language` | `en`, or `am` once the Amharic strings are filled in |
| `consent` | `YES` only after documented consent. Anything else = silence |
| `active` | `YES`. Set to `NO` to pause; `STOP` sets it for you |
| `enrolled_date` | for your records |
| `clinician_name` | named in messages, so the patient knows who is told |
| `clinician_chat_id` | the duty clinician's Telegram chat id |
| `clinician_email` | the fallback if Telegram fails |
| `med_times` | `08:00,20:00` — reminders fire on those hours |
| `med_text` | optional, appended to the reminder |
| `next_appointment` | `YYYY-MM-DD` |
| `checkin_weekday` | `Mon` … `Sun`, or blank for no weekly check-in |
| `notes` | yours |

**Enrolment** is deliberately manual, and the `Pending` tab is what makes it
quick. At the visit, take consent and have the patient message the bot once.
They get the not-registered reply, and their chat id, Telegram name and
`@username` appear on `Pending`. Copy the id into a new `Patients` row with
`consent = YES`, and mark the `Pending` row `enrolled`.

`Pending` is keyed on chat id, so a stranger who messages repeatedly updates
one row rather than filling the tab. Nothing on it is a patient record — it
holds no message text — but it is still a list of people who contacted a
psychiatry service, so keep it as restricted as the rest of the sheet and
clear out the rows you have dealt with.

### 5. Alert routing

Nothing to replace — both alert nodes read `clinician_chat_id` and
`clinician_email` from the patient's own row, so different patients can have
different duty clinicians. The Telegram page is set to continue on error, so a
blank or stale chat id still lets the e-mail go out.

To send alerts to a ward group instead, put the group's chat id in
`clinician_chat_id` for every row.

### 6. Activate

The workflow timezone is set to `Africa/Addis_Ababa`; the schedule is
`0 7-21 * * *`, so nothing is sent between 21:00 and 07:00.

Test it with your own chat id in a row before anyone real is on the tab. Walk
the whole check-in, then send a crisis phrase to yourself and confirm the
clinician page actually arrives.

## The check-in

Four questions, sent one at a time. The patient replies with a plain number,
so it works on any handset and needs no buttons.

| # | `question_id` | Asks about | Scale |
| --- | --- | --- | --- |
| 1 | `mood` | low mood / hopelessness over the past week | 0–3 |
| 2 | `sleep` | poor sleep over the past week | 0–3 |
| 3 | `meds` | taking medication as prescribed | 0–2 |
| 4 | `safety` | thoughts of self-harm | 0–2 |

The wording is adapted from the PHQ-style frequency anchors, but this is a
**triage prompt, not a validated instrument** — do not report the total as a
PHQ-9 score or treat it as one.

There is no stored conversation state: which question a patient is on is
worked out from how many `checkin` rows they already have in `Responses` with
today's date. That means a half-finished check-in resumes whenever they next
reply, and an unanswered one simply lapses until the next week.

### Flags

| Condition | Severity | What happens |
| --- | --- | --- |
| `safety` ≥ 1 | HIGH | questions stop, crisis numbers sent, clinician paged |
| `meds` = 2 (stopped) | MEDIUM | check-in continues, clinician paged at the end |
| `mood` + `sleep` ≥ 5 | MEDIUM | same |
| otherwise | LOW | logged, no page |

The thresholds are four plain `if` statements near the bottom of **Match
patient + triage**; change them there and nothing else needs touching.

## Translation

Every patient-facing string lives in the config block at the top of the two
Code nodes — the same block is pasted into both, so **edit both**. The four
check-in questions each have an `am:` slot that is empty; fill it and set a
patient's `language` to `am`, and they get the Amharic wording. While a slot
is empty the bot falls back to English, so a partial translation is safe.

`CRISIS_AM` holds four Amharic phrases as a starting point. Both that list and
`CRISIS_EN` are incomplete by design: **have a clinician who speaks the
patients' languages review and extend them** before you go live, including the
phrasings your patients actually use. Terms are matched case-insensitively as
substrings, so short and common beats long and precise.

`followup-amharic-draft.md` holds a full draft — the four questions, the crisis
reply, every reminder and an extended keyword list — written to be reviewed,
not pasted. It is not wired in, and will not be until a native-speaking
clinician signs it off.

The crisis reply, the not-registered reply and the system prompt are still
English-only; translate them in place if your patients need that.

## The assistant

Only a message that is not a crisis, not an answer to an open check-in and not
a one-word acknowledgement reaches the model — roughly, a patient asking
something in their own words. Acknowledgements (`done`, `ok`, `thanks`) and an
out-of-range answer get fixed replies without any model call.

Memory is the last 10 turns, keyed on the chat id. It lives in n8n, not in the
spreadsheet, and is lost on restart; the durable record is the `Responses`
tab, which gets a `message` row for every exchange the model handles.

The model is pinned to Claude Sonnet 5.5. If your Anthropic account does not
show it, pick another from the node's dropdown — nothing else depends on it.

## Notes

- The `kind` column in `Outbound` is `medication`, `appointment` or
  `checkin_start`, so you can tell at a glance whether reminders are landing.
- `Alerts` has an empty `acknowledged_by` column. Nothing writes to it; it is
  there for whoever reviews the tab to sign off that the patient was reached.
- An opt-out and a canned acknowledgement are not logged. Crisis messages,
  check-in answers and model conversations are. An unknown sender has their
  chat id noted on `Pending`, but not what they wrote.
- A patient who answers a check-in question hours or days late still has their
  answer accepted, as long as it is the same calendar day the check-in
  started. After midnight the run lapses — by design, a mood answer about the
  wrong day is worse than a missing one.
- One poll cannot double-send: the schedule fires on the hour and every rule
  matches an exact hour.
