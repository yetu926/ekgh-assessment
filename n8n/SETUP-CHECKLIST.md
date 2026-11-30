# Setting up the OPD appointment workflow — step by step

Keep this open beside n8n and tick each box as you finish it.

---

## Before you start

Open the right workflow. There are two copies with the same name.

1. Click **Overview** in the left sidebar
2. Click the **Workflows** tab
3. Open **Eka Kotebe — OPD appointments, rebooking and health education**
4. Check the box called **Send via Telegram** (blue paper-plane icon, middle right)
   - **No red triangle** → right copy, carry on
   - **Red triangle** → wrong copy, go back and open the other one

---

## Part 1 — The 15 Google Sheets boxes

### The action, in full

For each green box in the list below:

1. **Double-click** the box on the canvas.
   A panel slides in from the right.

2. Look at **Credential** at the top.
   It should already say **Google Sheets account**.
   If it is empty, click the dropdown and choose **Google Sheets account**.

3. Look at **Document**, lower down. It has two parts:
   a small selector saying **By ID**, and a text box saying
   `YOUR_APPOINTMENTS_SPREADSHEET_ID`.

4. Click the selector that says **By ID**.
   Three choices appear: *From list*, *By URL*, *By ID*.
   Choose **From list**.

5. The text box becomes a dropdown. Click it.
   A list of your Google spreadsheets appears.
   Choose **appointments-spreadsheet-template**.

6. Look at **Sheet**, just below Document.
   Check it matches the table below for this box.
   It should already be correct. Do not change it if it is.

7. Click the **✕** at the top right to close the panel.

8. The red triangle on that box disappears.

Press **⌘ S** after every three or four boxes.

### The 15 boxes

| # | Box name | Where it is | Sheet should say |
| --- | --- | --- | --- |
| 1 | Read clinic directory | green note, top | `Clinics` |
| 2 | Read appointments | green note, top | `Appointments` |
| 3 | Read clinic slots | blue note | `Clinics` |
| 4 | Read education centres | blue note | `EducationCenters` |
| 5 | Read today's clinic | blue note | `Appointments` |
| 6 | Read clinic slots (reply) | purple note | `Clinics` |
| 7 | Find appointment | purple note | `Appointments` |
| 8 | Log reply | below purple note | `Responses` |
| 9 | Log message | middle right | `Outbound` |
| 10 | Mark reminder sent | far right column | `Appointments` |
| 11 | Mark attended + referred | far right column | `Appointments` |
| 12 | Mark no-show + slot held | far right column | `Appointments` |
| 13 | Apply the new appointment | far right column | `Appointments` |
| 14 | Stop reminders | far right column | `Appointments` |
| 15 | Queue for the call centre | bottom, red note | `CallQueue` |

If a Sheet box is ever empty, type the name from this table by hand.

---

## Part 2 — The two email boxes

These have an **M** (Gmail) icon.

### E-mail OPD focal person
*Top middle, just left of the "One way out" note.*

1. Double-click it
2. **Credential** → choose **Gmail account**
3. Find the field **To** — it says `opd.focal@ekakotebe.example`
4. Delete that and type the real email of whoever runs the OPD card room
5. Close with **✕**

### Tell the call centre
*Bottom right, at the end of the row.*

1. Double-click it
2. **Credential** → choose **Gmail account**
3. **To** — replace `call.center@ekakotebe.example` with the real call centre email
4. Close with **✕**

---

## Part 3 — Your call centre phone number

Four boxes have a `{ }` icon. Each one contains a line near the top:

```
const CALL_CENTER_PHONE = 'YOUR_CALL_CENTER_NUMBER';
```

Replace `YOUR_CALL_CENTER_NUMBER` with the real number, keeping the
single quotes around it. For example:

```
const CALL_CENTER_PHONE = '+251 11 123 4567';
```

The four boxes:

| Box | Where |
| --- | --- |
| Who needs a reminder? | green note, top, last box |
| Close the clinic day | blue note, last box |
| Normalise reply | purple note |
| Match + decide | purple note, last box |

Every message a patient receives ends with this number. If it is left as
the placeholder, patients are told to ring `YOUR_CALL_CENTER_NUMBER`.

---

## Part 4 — Leave these alone for now

- **Send via SMS** — only needed when you have an SMS provider.
  Telegram works without it.
- **Patient reply (SMS gateway)** — same.

---

## Part 5 — Fill in your real clinics

Open the Google Sheet, go to the **Clinics** tab, and replace the two
example rows with your real OPD clinics.

| Column | What to put |
| --- | --- |
| `clinic_code` | your own short code, e.g. `MED-OPD` |
| `clinic_name` | as a patient should read it, in English |
| `clinic_name_am` | the same in Amharic |
| `opd_block` | e.g. `Block B` |
| `room` | e.g. `Room 12` |
| `clinic_days` | the days it sits, e.g. `Mon,Wed` |
| `slot_times` | e.g. `08:30,10:00` |
| `prep_note` | one sentence of advice, English |
| `prep_note_am` | the same in Amharic |
| `education_center_code` | matches a row on `EducationCenters`, or leave blank |

A clinic with no `clinic_days` and `slot_times` cannot have a new
appointment offered, so its no-shows go to the call centre instead.

Then do the same on the **EducationCenters** tab.

---

## Part 6 — Do not do these yet

- Do not press **Publish**
- Do not turn the workflow **Active**
- Do not put a real patient on the `Appointments` tab

Nothing is sent while the workflow is off. Test it with your own phone
number and your own name in one row first.

---

## Still to decide, with other people

1. **Who marks attendance every day** in the card room. Without this,
   nothing past the reminder works.
2. **Who opens the CallQueue tab** each morning and rings those patients.
3. **Whether patient names and phone numbers may sit in Google Sheets**,
   which means on Google's servers, outside Ethiopia.
