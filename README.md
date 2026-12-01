# Eka Kotebe Hospital — IPC and Health Literacy Assessment Tool

A mobile-friendly, installable, offline-capable PWA for hospital facility
assessments: CASH Audit, IPC FLAT, IPPS/OPD/OR/Psychiatry/Inpatient Daily
audits, Prevention Bundle Audit, WHO Hand Hygiene (5 Moments) observation,
and the TSEDU facility assessment.

Two dashboards sit beside the modules. **Scores Dashboard** (`#scores`) shows
every module's score, the weakest sections and their unmet items, from what is
saved on the device. **Appointments Dashboard** (`#appointments`) reads the OPD
appointment-bot spreadsheet downloaded from Google Sheets as .xlsx: attendance,
unmarked appointments, reminders, rebooking, results by clinic and week, and the
call-centre queue. The file is read in memory only; it is never stored or sent.

The **OPD Documents** tab holds the final documents for the OPD appointment
bot (`n8n/`): the one-page brief, the workflow guide and setup checklist (read
in the app), the spreadsheet template, the n8n workflow and the sheet headers.
All of them are cached for offline use; open `index.html#opd-docs` to land there.

The **Health Literacy** tab (`#health-literacy`) carries the EKGH Health
Literacy Assessment Toolkit (v1.0 draft): the rapid patient screen, the exit
interview, the provider observation, the surgical consent check and the
organizational checklist, each filled in as a form and scored with the
toolkit's rules. It computes the monthly indicators (screened, HL-L,
understood, teach-back compliance against 80%, consent comprehension against
90%, OHL score by service point) and exports each tool to CSV. Records are
kept on the device only, under their own storage key, apart from the
assessment modules. The toolkit itself is in `docs/` and downloads from the tab.

**Many phones, one central sheet.** Each collector's phone keeps its own
forms, and every form is also sent to one Google Sheet at the centre, with
the collector's name. Forms wait on the phone when there is no signal and go
on their own later. Setup: [`central/SETUP.md`](central/SETUP.md); the
receiver script is [`central/collect.gs`](central/collect.gs).

No build step — plain HTML/CSS/JS. Open `index.html` via any static file
server, or "Add to Home Screen" from a phone browser for the installable app.

Data (`data.js`) is generated from KoboToolbox XLSForms and the TSEDU
checklist docx; see `scratchpad/extract_forms.py` in the working session
that produced this repo to regenerate it if the source checklists change.
