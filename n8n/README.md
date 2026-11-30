# n8n workflow — assessment intake

There are three workflows in this folder, independent of each other and
sharing only the Google credential:

| Workflow | Does | Setup |
| --- | --- | --- |
| `eka-kotebe-assessment-intake.json` | scores dropped IPC assessment exports, files them, alerts on RED | below |
| `eka-kotebe-psychiatry-followup.json` | between-visits reminders and triage for psychiatry patients | `README-psychiatry-followup.md` |
| `eka-kotebe-opd-appointments.json` | OPD appointment reminders, no-show rebooking, health education referral, call centre queue | `README-opd-appointments.md` |

The rest of this file is the assessment intake workflow.

`eka-kotebe-assessment-intake.json` is the server-side half of the toolkit.
The PWA stays offline-first and unchanged: an assessor still taps
**Export to JSON** and drops the file into a shared Google Drive folder.
From there n8n takes over.

```
Drive folder (new .json)
  └─ one file at a time
       ├─ score every module  ──┬─ append 1 row  → Register tab
       │                        └─ append N rows → ItemDetail tab
       ├─ build <hospital>_<date>_assessment.xlsx
       │     ├─ e-mail it to the CEO + CASH focal person
       │     └─ upload it to the reports folder
       ├─ if any module is RED (≤50%) → alert the IPC team
       └─ move the raw .json to the archive folder
```

Non-`.json` files in the folder are left alone, so an assessor dropping the
XLSX export as well does no harm.

## Setup

### 1. Credentials

One Google OAuth2 app with the Drive, Sheets and Gmail scopes covers all
seven Google nodes. In n8n create the three credentials
(`Google Drive account`, `Google Sheets account`, `Gmail account`) and pick
them in each node after import — the exported file carries empty credential
ids on purpose.

### 2. Drive folders

Create three folders and copy each id out of its URL
(`https://drive.google.com/drive/folders/<id>`):

| Folder | Used by | Placeholder to replace |
| --- | --- | --- |
| Intake — assessors drop exports here | Google Drive Trigger | `YOUR_DRIVE_INTAKE_FOLDER_ID` |
| Archive — processed raw JSON | Archive source file | `YOUR_DRIVE_ARCHIVE_FOLDER_ID` |
| Reports — generated XLSX | Upload XLSX to Drive | `YOUR_DRIVE_REPORTS_FOLDER_ID` |

Share the intake folder with the assessors; they only ever need that one.

### 3. Register spreadsheet

Create one spreadsheet with three tabs and replace
`YOUR_REGISTER_SPREADSHEET_ID` in all three Sheets nodes
(the id sits between `/d/` and `/edit` in the URL).

| Tab | Headers | How |
| --- | --- | --- |
| `Register` | 48 columns | import `register-headers.csv` into row 1 |
| `ItemDetail` | 19 columns | import `item-detail-headers.csv` into row 1 |
| `ItemDictionary` | 9 columns, 875 rows | import `item-dictionary.csv` |

`ItemDictionary` is what makes the detail tab readable: the JSON export
carries answers keyed by field name (`s1_management_commitme_1`), not by the
criterion wording, so the workflow joins the labels back in. It is generated
from `data.js`, and `item_name` is only unique *within* a module — the lookup
keys on `module_key` + `item_name`. Regenerate it whenever the source
checklists change and `data.js` is rebuilt.

### 4. Alert recipient

Replace `ipc.team@ekakotebe.example` in **Send RED alert** with the real IPC
team address. To use a channel instead, delete that node and drop in a Slack
or Telegram node in its place, keeping the same two connections — the message
body is already prepared as `alertHtml` on the **Score assessment** output.

The report e-mail needs no address: it goes to the CEO and CASH focal
addresses captured in the assessment itself. When neither is filled in it
falls back to `FALLBACK_REPORT_TO`, at the top of the **Score assessment**
node — point that at a real mailbox too.

### 5. Activate

Save, then toggle **Active**. The trigger polls once a minute.

Test it first with a real export: run **Score assessment** on a dropped file
with the workflow inactive (manual executions return the most recent matching
file, so put exactly one `.json` in the intake folder before you hit execute).

## Scoring

The **Score assessment** Code node reproduces the formula in `app.js`:

```
pct = (Met or Yes) ÷ applicable items × 100      N/A and blanks excluded
GREEN 100 · YELLOW 51–99 · RED 0–50 · NA nothing applicable scored
```

Three modules need their own handling:

- **Hand hygiene** — compliance is actions performed ÷ opportunities
  recorded; one detail row per opportunity, carrying the moments that applied,
  the professional category and whether gloves were worn. A missed
  opportunity counts as a gap.
- **Prevention bundle** — answers live per patient, so every patient entry is
  pooled into one module score and each detail row keeps its MRN and room.
- **TSEDU** — weighted across thematic areas whose weights live in `data.js`
  and are *not* in the export, so the figure the app itself calculated is
  carried through unchanged. Every other module is recomputed from the raw
  answers.

`overall_pct` is the mean of the modules that have a score; modules nobody
touched stay `NA` and are left out of the mean rather than counted as zero.

## Notes

- The trigger can report several files in one poll, so everything runs inside
  a batch-of-one loop. Each file gets its own register row, XLSX and e-mail.
- Moving the raw file to the archive folder is what stops a file being
  processed twice. If you would rather keep files in place, delete that node
  and connect **Any module RED?** straight back to **Loop over files** — then
  add a dedup check, or the file re-triggers on every edit.
- The three Sheets nodes auto-map input fields to columns and are set to add a
  column for anything unrecognised, so a future field in `data.js` shows up in
  the sheet instead of erroring.
