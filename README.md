# Eka Kotebe Hospital — CASH/IPC/IPPS Assessment Toolkit

A mobile-friendly, installable, offline-capable PWA for hospital facility
assessments: CASH Audit, IPC FLAT, IPPS/OPD/OR/Psychiatry/Inpatient Daily
audits, Prevention Bundle Audit, WHO Hand Hygiene (5 Moments) observation,
and the TSEDU facility assessment.

The **OPD Documents** tab holds the final documents for the OPD appointment
bot (`n8n/`): the one-page brief, the workflow guide and setup checklist (read
in the app), the spreadsheet template, the n8n workflow and the sheet headers.
All of them are cached for offline use; open `index.html#opd-docs` to land there.

No build step — plain HTML/CSS/JS. Open `index.html` via any static file
server, or "Add to Home Screen" from a phone browser for the installable app.

Data (`data.js`) is generated from KoboToolbox XLSForms and the TSEDU
checklist docx; see `scratchpad/extract_forms.py` in the working session
that produced this repo to regenerate it if the source checklists change.
