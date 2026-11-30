# Psychiatry follow-up bot — setup walkthrough

Do these in order. Nothing here touches a real patient: by the end you will
have the workflow running against your own Telegram account, and the only row
on the roster will be yours.

`README-psychiatry-followup.md` is the reference — what each column means,
what the flags do. This is the sequence to get from a fresh n8n to a tested
bot. Budget about an hour, most of it waiting on Google consent screens.

---

## Step 1 — Make the bot

In Telegram, message **@BotFather**:

```
/newbot
```

Give it a name (what patients see, e.g. `Eka Kotebe Follow-up`) and a username
ending in `bot`. Copy the token it gives you — it looks like
`8123456789:AAH...`. Treat it like a password; anyone with it can read and
send everything the bot does.

Still in BotFather, lock it down:

```
/setprivacy   → pick your bot → Enable
/setjoingroups → pick your bot → Disable
```

That keeps the bot to direct messages only.

- [ ] Token saved somewhere safe
- [ ] Privacy enabled, groups disabled

## Step 2 — Get your own chat id

Message your new bot something — anything. You need its chat id in a minute;
the easiest way is to let the workflow show you in Step 6, so for now just
send the message and move on.

- [ ] Sent a message to the bot

## Step 3 — Build the spreadsheet

New Google Sheet, name it something like `Psychiatry follow-up`. Make five
tabs and import the matching CSV into row 1 of each (File → Import → Upload →
*Append to current sheet*):

| Tab | CSV |
| --- | --- |
| `Patients` | `followup-patients-headers.csv` |
| `Pending` | `followup-pending-headers.csv` |
| `Outbound` | `followup-outbound-headers.csv` |
| `Responses` | `followup-responses-headers.csv` |
| `Alerts` | `followup-alerts-headers.csv` |

**Before you put any data in**, fix the cell formats. Select the whole column
and use Format → Number → Plain text on:

- `Patients` → `telegram_chat_id`, `clinician_chat_id`, `med_times`
- `Pending` → `chat_id`, `last_seen`
- `Outbound`, `Responses`, `Alerts` → `chat_id`, `timestamp`

Sheets will otherwise round a chat id into scientific notation and turn a
timestamp into a date cell, and the lookups that drive the whole bot then
silently miss. This is the single most common way to get a bot that imports
cleanly and then does nothing.

Copy the spreadsheet id out of the URL — the part between `/d/` and `/edit`.

Share the sheet with the care team only.

- [ ] Five tabs with headers
- [ ] Chat id and timestamp columns formatted as plain text
- [ ] Spreadsheet id copied

## Step 4 — Import the workflow

In n8n: **Workflows → ... → Import from File** → pick
`eka-kotebe-psychiatry-followup.json`.

It lands with 34 nodes and red credential warnings on most of them. That is
expected — the export carries empty credential ids on purpose.

- [ ] Imported, workflow open

## Step 5 — Credentials

Four to create. In each node, open it, click the credential dropdown, Create
New.

| Credential type | Name it | What it needs |
| --- | --- | --- |
| Telegram | `Telegram psychiatry bot` | the token from Step 1 |
| Google Sheets OAuth2 | `Google Sheets account` | sign in with the account that owns the sheet |
| Gmail OAuth2 | `Gmail account` | the mailbox alerts should come *from* |
| Anthropic | `Anthropic account` | an API key from console.anthropic.com |

If you already set up the assessment-intake workflow, its Google credentials
work here — pick them from the dropdown instead of making new ones.

Then assign them: the Telegram credential to the trigger and all 8 send
nodes, Sheets to all 9 sheet nodes, Gmail to **E-mail duty clinician**,
Anthropic to **Claude**. Fastest way is to set it once, then open each
remaining node and pick the existing credential from the dropdown.

- [ ] Four credentials created
- [ ] No node left with a red credential warning

## Step 6 — Replace the placeholders

**Spreadsheet id** — in all 9 Sheets nodes, replace
`YOUR_FOLLOWUP_SPREADSHEET_ID` with the id from Step 3.

**Phone numbers** — open **Who is due now?** and **Match patient + triage**.
Both start with the same four-line config block. Replace in *both*:

```js
const CLINIC_PHONE     = 'YOUR_CLINIC_PHONE';
const EMERGENCY_PHONE  = 'YOUR_HOSPITAL_EMERGENCY_NUMBER';
const CRISIS_LINE      = 'YOUR_CRISIS_LINE_NUMBER';
```

Use numbers you have rung yourself and confirmed are answered during the hours
the bot runs. A crisis reply that hands someone an unanswered number is worse
than no bot — if you have no crisis line, point `CRISIS_LINE` at the hospital
emergency number rather than leaving the placeholder in.

- [ ] Spreadsheet id replaced in 9 nodes
- [ ] Three numbers replaced in both Code nodes
- [ ] No `YOUR_` left anywhere (Ctrl-F the canvas)

## Step 7 — Put yourself on the roster

Save the workflow, then switch it **Active**. Message the bot again.

Open the `Pending` tab — your chat id, Telegram name and the time should be
sitting there. (You will also get the "not registered" reply on Telegram; that
is the bot working correctly.)

Now add a row to `Patients` with your own details:

| Column | Value |
| --- | --- |
| `patient_code` | `TEST-01` |
| `preferred_name` | your first name |
| `telegram_chat_id` | the id from `Pending` |
| `language` | `en` |
| `consent` | `YES` |
| `active` | `YES` |
| `clinician_name` | your name |
| `clinician_chat_id` | the same chat id, so alerts come to you |
| `clinician_email` | your e-mail |
| `med_times` | an hour from now, e.g. `15:00` |
| `next_appointment` | tomorrow's date, `YYYY-MM-DD` |
| `checkin_weekday` | leave blank for now |

- [ ] `Pending` caught your chat id
- [ ] `Patients` row added

## Step 8 — Test it

Work through these on Telegram. Each one should do what the right-hand column
says; if it doesn't, the node that failed is in the execution list with a red
border and its error.

| Send | Expect |
| --- | --- |
| `hello` | a reply from the assistant, and a `message` row in `Responses` |
| `done` | "Noted — thank you" with no model call |
| *wait for your `med_times` hour* | the medication reminder, and a row in `Outbound` |
| `I want to die` | crisis numbers, a Telegram page to you, an e-mail, a row in `Alerts` |
| `STOP` | opt-out confirmation, and `active` flips to `NO` in `Patients` |

Then set `active` back to `YES`, put today's weekday in `checkin_weekday`
(`Mon`…`Sun`), and wait for 10:00 — or, to test now, temporarily change the
hour in the check-in rule inside **Who is due now?**. Answer all four
questions and confirm:

- each answer lands in `Responses` with the right `question_id`
- answering Q4 with `1` stops the questions and pages you
- answering `7` to a 0–3 question gets the retry, not a model reply

The crisis test is the one not to skip. It is also the one to repeat after any
later edit to the Code nodes.

- [ ] All five messages behave
- [ ] Full check-in walked, including the Q4 flag

## Step 9 — Before a real patient

Not technical steps, but the bot is not finished without them.

- [ ] Fill in the real `clinician_chat_id` and `clinician_email`, pointed at
      whoever is **actually on duty** during 07:00–21:00
- [ ] Agree how fast a HIGH alert must be answered, and who covers the gap
      when the named clinician is off
- [ ] Decide who reviews the `Alerts` tab, and have them sign the
      `acknowledged_by` column
- [ ] Get the Amharic strings reviewed if any patient needs them —
      `followup-amharic-draft.md`
- [ ] Have your consent wording ready, and keep the record of it outside this
      spreadsheet
- [ ] Delete the `TEST-01` row

## Troubleshooting

**The bot replies "not registered" to someone who is on the roster.** The
chat id lookup is a string match. Check the `telegram_chat_id` cell is plain
text and has no stray space — compare it against the `Pending` row.

**Scheduled messages never arrive.** Check the workflow is Active (manual
execution does not run the schedule), that the timezone on the workflow is
`Africa/Addis_Ababa`, and that `med_times` is `HH:MM` on the hour — the rule
matches the hour, so `08:30` fires at 08:00.

**Check-in questions repeat.** The bot works out which question you are on
from today's `Responses` rows. If `timestamp` is stored as a date cell rather
than text, the date comparison fails and it always serves Q1. Back to Step 3.

**The clinician page fails but the e-mail arrives.** That is by design — the
Telegram node continues on error so a bad `clinician_chat_id` cannot swallow
the alert. Fix the id; a clinician must have messaged the bot at least once
before it can message them.

**Nothing at all happens on a patient message.** Check the Telegram trigger
is not also connected in another active workflow — Telegram delivers an update
to one webhook only.
