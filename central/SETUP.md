# Central sheet — one-time setup

Many people collect on their own phones. Each phone keeps its own forms
(they can always open and read them), and every form is also sent to **one
Google Sheet** at the centre, where all phones' data lands together.

```
Phone A ─┐
Phone B ─┼──►  Central Google Sheet   (one tab per form, one row per form sent,
Phone C ─┘                              with the collector's name and the time)
```

No signal? The phone keeps the form and sends it by itself when signal
comes back.

## A. At the centre (once, about 10 minutes)

1. Open [sheets.google.com](https://sheets.google.com) with the CHSD Google
   account and create a blank sheet. Name it
   **IPC and Health Literacy — Central data**.
2. In that sheet: **Extensions → Apps Script**. Delete what is there and
   paste the whole of [`collect.gs`](collect.gs).
3. On the line `var ACCESS_CODE = "PUT-YOUR-CODE-HERE";` replace
   `PUT-YOUR-CODE-HERE` with a code of your own (for example 8 to 10 letters
   and numbers). Click **Save**.
4. Click **Deploy → New deployment**. Gear icon → **Web app**.
   - Description: `Central collection`
   - Execute as: **Me**
   - Who has access: **Anyone**
   Click **Deploy**, then **Authorize access** and allow it with the same
   Google account.
5. Copy the **Web app URL** (it ends in `/exec`). Open it in a browser once:
   it should say *The IPC and Health Literacy central sheet is running.*

Keep the URL and the code. Give them only to your data collectors.

> "Anyone" means anyone who has the address can *send* a form if they also
> know the code. Nobody can *read* the sheet unless you share the sheet itself.

## B. On each collector's phone (once, 2 minutes)

1. Open **https://yetu926.github.io/ekgh-assessment/** in the phone's
   browser and choose **Add to Home Screen**. It installs as **IPC & HL Tool**.
2. Open the app and connect it — in either place:
   - **Health Literacy** tab → **Central sheet** card, or
   - any assessment module → scroll to **Send to the central dashboard**.
3. Enter the **address**, the **access code** and **your own name**, then
   **Save**. The status turns green: *Connected*.

## C. Every day

- **Health Literacy forms** are sent automatically when you tap **Save**.
  Editing a saved form and saving again updates the same row at the centre.
- **Assessment modules** (CASH, IPC FLAT, daily audits…): when finished, tap
  **Send this assessment**.
- The status line shows how many forms are waiting. **Send waiting now**
  tries again at once.
- On the phone, everything the collector filled in stays available to read.

## D. Reading the data at the centre

Open the central sheet. Each form has its own tab (for example
`HL Tool 1 - Rapid patient health literacy screen`, `CASH Audit`). Columns:
record id, received time, time sent from the phone, **Collector**, phone id,
date, hospital, who filled it in, then every question and the result.
Use **Data → Create a filter** to look at one collector, one month or one
service point, or download it with **File → Download → Microsoft Excel**.

## If something goes wrong

| The phone says | Do this |
| --- | --- |
| *That address does not look right* | Copy the Web app URL again; it must end in `/exec`. |
| *The access code was refused* | The code on the phone differs from the one in the script. |
| *The central sheet could not save it* | Open Apps Script → **Executions** to see the error. The form stays on the phone. |
| Nothing arrives after you edit the script | Deploy again: **Deploy → Manage deployments → Edit → Version: New version → Deploy**. The address stays the same. |
