# n8n workflow — OPD appointments, rebooking and health education

`eka-kotebe-opd-appointments.json` is the appointment half of the toolkit: it
reminds OPD patients of the appointment they have, notices the ones who did not
come, offers them the next slot in the same clinic, points the ones who did come
at the health education centre for their condition, and drops everything it
cannot finish by message onto a call centre work list.

It is a Telegram bot first — one bot, the same pattern as the psychiatry
follow-up — with an SMS gateway behind it for the patients who are not on
Telegram, which in an OPD is most of them.

```
07:00 today's list · 16:00 tomorrow's list
  └─ read Appointments + Clinics
       └─ consented, not already reminded?
            └─ reminder out ─────────────────┐
                                             │
19:00, after the OPD sessions                │
  └─ read how the card room marked today     │
       ├─ ATTENDED → health education invite ┤
       ├─ NO_SHOW  → next slot in that clinic┤
       └─ unmarked → e-mail the OPD focal    │
                                             │
patient replies (Telegram or SMS)            │
  ├─ 1      → confirm the held slot ─────────┤
  ├─ 2      → "we will call you" ────────────┤
  ├─ STOP   → reminders off ─────────────────┤
  └─ anything else → point at the call centre┤
                                             │
                             ┌───────────────┘
                             └─ Telegram · SMS · nobody reachable
                                   └─ log → write back → CallQueue
```

## Read this before you activate it

**This workflow does not decide who turned up.** The card room does, by setting
`status` on each row to `ATTENDED`, `NO_SHOW` or `CANCELLED` at the end of the
session. The 19:00 run only reads that column. A row still unmarked at 19:00
produces one e-mail to the OPD focal person and **nothing is sent to that
patient** — a rebooking message to somebody who actually attended is worse than
a late one, so the workflow would rather do nothing than guess.

- **Nobody is messaged without consent.** `consent` must be `YES` on the row.
  `STOP` (or `ተወኝ`) sets it to `NO` on the next message, before anything else.
  The booking itself stands — an opt-out stops reminders, not care.
- **It gives no clinical advice and answers no clinical question.** There is no
  model in this workflow at all. A message it cannot read as `1`, `2` or `STOP`
  gets one sentence saying nobody reads this line, plus the call centre number,
  and the patient is queued for a call. What they wrote is not stored.
- **Two misses and a human takes over.** After `MAX_SMS_ATTEMPTS` the workflow
  stops offering slots by message and queues the patient for a call instead.
- **The call centre is the catch-all, not a dead end.** Patients with no phone
  and no Telegram id, patients whose clinic has no slot pattern configured,
  patients who asked to be called, and messages the bot could not read all land
  on the same `CallQueue` tab, each with a `reason`.

Two things are yours to fill in and the workflow cannot do them for you:

1. **The call centre number.** `CALL_CENTER_PHONE` sits at the top of all four
   Code nodes as `YOUR_CALL_CENTER_NUMBER`. Every patient-facing message ends
   with it. A reminder that hands somebody a placeholder is worse than none.
2. **Who opens `CallQueue` each morning.** A queue nobody works is a list of
   patients who were dropped quietly. Agree that before you enrol a clinic.

Telegram and SMS are not encrypted medical channels. The messages carry a name,
a clinic and a room, which is already more than a public channel should hold —
keep `patient_name` to a first name where you can, and restrict the spreadsheet
to the appointment desk and the call centre.

## Setup

### 1. The bot

Talk to `@BotFather` on Telegram, `/newbot`, keep the token. In n8n create a
**Telegram** credential called `Telegram appointment bot`; the trigger and the
send node both use it. In BotFather set `/setjoingroups` to Disable and
`/setprivacy` to Enable, so the bot only ever sees direct messages.

This is a **second** bot, separate from the psychiatry one. Do not reuse that
token: the two have different audiences, and a patient who opts out of one has
not opted out of the other.

### 2. Credentials

| Credential | Used by |
| --- | --- |
| `Telegram appointment bot` | the trigger + **Send via Telegram** |
| `Google Sheets account` | 15 sheet nodes |
| `Gmail account` | the OPD and call centre e-mails |
| `SMS gateway` (Header Auth) | **Send via SMS** |

The export carries empty credential ids on purpose — pick each one in the node
after import. The Google credential from the other two workflows works here too.

### 3. Spreadsheet

Create one spreadsheet with six tabs and replace
`YOUR_APPOINTMENTS_SPREADSHEET_ID` in all fifteen Sheets nodes.

| Tab | Headers | Filled by |
| --- | --- | --- |
| `Appointments` | `appointments-headers.csv` | the card room / registration |
| `Clinics` | `clinics-headers.csv` | you, once — see `clinics-example.csv` |
| `EducationCenters` | `education-centers-headers.csv` | you, once — see `education-centers-example.csv` |
| `Outbound` | `appt-outbound-headers.csv` | the workflow |
| `Responses` | `appt-responses-headers.csv` | the workflow |
| `CallQueue` | `call-queue-headers.csv` | the workflow, then the agents |

**Format `phone`, `telegram_chat_id` and every timestamp column as plain text**
(Format → Number → Plain text) before you put any data in. Sheets otherwise
turns `0911223344` into `911223344` and a chat id into a rounded number, and
every lookup then misses.

### 4. The `Clinics` tab

One row per OPD clinic. This is what makes the rest work.

| Column | What goes in it |
| --- | --- |
| `clinic_code` | your own code, e.g. `MED-OPD`. `Appointments.clinic_code` joins to it |
| `clinic_name` / `clinic_name_am` | as the patient should read it |
| `opd_block`, `room` | printed in every message, so patients go to the right door |
| `clinic_days` | `Mon,Wed` — the days the clinic actually sits |
| `slot_times` | `08:30,10:00` — a rebooking offer uses the first |
| `prep_note` / `prep_note_am` | one sentence appended to the reminder |
| `education_center_code` | joins to `EducationCenters`. Blank = no referral |
| `focal_email` | yours, for your own records |

A clinic with no `clinic_days` or `slot_times` cannot have a slot proposed for
it, so its no-shows go straight to the call centre with that as the reason.

### 5. The `EducationCenters` tab

One row per centre and topic — this is the leg that replaces the "ask for a
Google review" step in the original clinic flow. A patient who attended gets the
centre, the topic, the day and the time, and is told no registration is needed.
A clinic with no centre mapped simply sends nothing.

### 6. Placeholders to replace

| Where | Placeholder |
| --- | --- |
| all four Code nodes | `YOUR_CALL_CENTER_NUMBER`, and `HOSPITAL_NAME` / `HOSPITAL_NAME_AM` if this is not Eka Kotebe |
| all 15 Sheets nodes | `YOUR_APPOINTMENTS_SPREADSHEET_ID` |
| **Send via SMS** | `https://YOUR_SMS_GATEWAY/api/send` and the JSON body |
| **Tell the call centre** | `call.center@ekakotebe.example` |
| **E-mail OPD focal person** | `opd.focal@ekakotebe.example` |

### 7. The SMS leg

**Send via SMS** is a plain HTTP POST with a Header Auth credential, because
every Ethiopian gateway wants a different body. Replace the URL and the three
fields in the JSON body with your provider's. If you are running Telegram only
for now, leave it as it is — items only reach that node when a patient has a
phone number and no chat id.

For inbound SMS, point the gateway's reply callback at the
**Patient reply (SMS gateway)** webhook. It reads `from` / `msisdn` / `sender`
and `text` / `message` / `content` / `body`, which covers most of them; if yours
sends something else, add it to the list in **Normalise reply**.

### 8. Activate

The workflow timezone is `Africa/Addis_Ababa`. Reminders run `0 7,16 * * *` and
the clinic close runs `0 19 * * *`.

Test it with your own chat id and your own number in a row before any patient is
on the tab. Walk the whole thing: let a reminder go out, mark the row `NO_SHOW`,
run the 19:00 node by hand, and reply `1` to the slot it offers you. Check that
`Appointments` really moved to the new date.

## The messages

Five, all of them in English and Amharic, all of them in the Code nodes.

| `kind` | When | Ends with |
| --- | --- | --- |
| `reminder` | 07:00 same-day, 16:00 day-before | arrive early, bring your card, call if you cannot come |
| `health_education` | attended | centre, topic, day, time — no registration needed |
| `rebooking` | did not attend | the held slot, `1` to confirm, `2` for a call |
| `confirmation` | patient replied `1` | the confirmed date, time and room |
| `optout` | patient replied `STOP` | reminders off, the booking stands |

Dates are printed in both calendars — `ጥቅምት 26 2019 (2026-11-05)` — converted in
the Code nodes, so a patient reading Ethiopian dates and a clerk reading the
sheet are looking at the same day. Everything stored in the sheet is Gregorian
`YYYY-MM-DD`; nothing but the printed label is converted.

The Amharic is written to be read by patients, not reviewed by a translator —
**have someone on the OPD desk read all five aloud before you go live**, and fix
them in place. Each string is in the config area of its Code node.

## How it writes back

Every message leaves through one node, `Channel?`, which is why there is one log
and one place to change the channel. After it is sent, `What was sent?` routes on
`kind` and one column is written:

| `kind` | Column written on `Appointments` |
| --- | --- |
| `reminder` | `reminder_sent` += `<date>/<slot>` — this is what stops a second one |
| `health_education` | `health_ed_sent` = timestamp |
| `rebooking` | `status`, `no_show_attempts`, `rebooked_to`, `rebooking_sent` |
| `confirmation` | `appointment_date`, `appointment_time`, `status`, counters cleared |
| `optout` | `consent` = `NO` |

`rebooked_to` holds the slot that was offered. A later `1` confirms exactly that
slot and nothing else — if the column is empty, the reply is treated as "call
me" rather than guessed at.

## Notes

- Both send nodes are set to carry on past an error, so one stale chat id or one
  dead number cannot stop the run. That makes `Outbound` a record of what was
  **attempted**, not of what was delivered. If your gateway returns delivery
  receipts, add a column and a second webhook.
- The Sheets nodes read the whole `Appointments` tab and filter in code. That is
  fine for a few thousand rows and slow beyond it. When it starts to drag,
  replace the three read nodes with a filtered lookup, or point them at the HMIS
  instead — nothing downstream cares where the rows came from.
- **A no-show escalated to the call centre does not get `no_show_attempts`
  written back**, because the write-back sits after the send and that patient is
  not sent anything. The count is on the `CallQueue` row in the `attempts`
  column; the agent carries it onto the new booking. If that matters to you,
  wire a second write-back off the `none` output of `Channel?`.
- `CallQueue` ends with `assigned_to`, `call_outcome`, `new_appointment_date`,
  `new_appointment_time` and `closed_at`, all empty. Nothing writes to them —
  they are there for the agents, and they are what tells you whether the queue
  is being worked.
- An unmatched sender is logged on `Responses` by chat id or number, with
  `route = unknown` and an empty `text_in`. The id is kept so you can see
  somebody is trying to reach the hospital this way; what they wrote is not.
- A reminder is keyed on `<date>/<slot>`, so moving an appointment to a new date
  makes it eligible for a fresh reminder without any clearing by hand. The
  confirmation path clears `reminder_sent` anyway.
