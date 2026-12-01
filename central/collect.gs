/**
 * IPC and Health Literacy Assessment Tool — central collection sheet.
 *
 * Paste this whole file into Extensions → Apps Script of ONE Google Sheet,
 * set the access code below, and deploy it as a web app (see SETUP.md).
 * Every phone then sends its forms here:
 *   - one tab per form (CASH Audit, IPC FLAT, HL Tool 1 …), one row per form sent;
 *   - each row says who sent it (Collector), from which phone, and when;
 *   - a form sent again with the same record id (an edited Health Literacy
 *     record, or a retry over a bad connection) replaces its row.
 *
 * The access code lives only here, in your Google account. Never commit a
 * copy of this file with the real code in it: the app's repository is public.
 */

var ACCESS_CODE = "PUT-YOUR-CODE-HERE";

var INFO_LABELS = { date: "Date", hospital: "Hospital", assessor: "Assessor / filled by", patient: "Patient" };

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (!ACCESS_CODE || ACCESS_CODE === "PUT-YOUR-CODE-HERE") return reply_("error: access code not set in the script");
    var p = JSON.parse(e.postData.contents);
    if (String(p.code || "") !== ACCESS_CODE) return reply_("wrong access code");

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var name = tabName_(p.title);
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);

    var row = {};
    row["Record id"] = p.id || "";
    row["Received"] = new Date();
    row["Sent from phone"] = p.submittedAt ? new Date(p.submittedAt) : "";
    row["Collector"] = p.collector || "";
    row["Phone"] = p.device || "";
    var info = p.info || {};
    Object.keys(info).forEach(function (k) { row[INFO_LABELS[k] || k] = info[k]; });
    var seen = {};
    (p.answers || []).forEach(function (a) {
      var key = String(a.label || "");
      if (seen[key]) { seen[key]++; key += " (" + seen[key] + ")"; } else { seen[key] = 1; }
      row[key] = a.value;
    });

    // Header: add any column this form has that the tab does not yet.
    var header = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0] : [];
    var missing = Object.keys(row).filter(function (k) { return header.indexOf(k) < 0; });
    if (missing.length) {
      sh.getRange(1, header.length + 1, 1, missing.length).setValues([missing]).setFontWeight("bold");
      header = header.concat(missing);
      sh.setFrozenRows(1);
    }
    var values = header.map(function (h) { return h in row ? safe_(row[h]) : ""; });

    // Same record id → replace that row; otherwise add a new one.
    var target = sh.getLastRow() + 1;
    var idCol = header.indexOf("Record id") + 1;
    if (p.id && sh.getLastRow() > 1) {
      var ids = sh.getRange(2, idCol, sh.getLastRow() - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) {
        if (ids[i][0] === p.id) { target = i + 2; break; }
      }
    }
    sh.getRange(target, 1, 1, values.length).setValues([values]);
    return reply_("ok");
  } catch (err) {
    return reply_("error: " + err.message);
  } finally {
    lock.releaseLock();
  }
}

/** Opening the web app address in a browser shows this, to check it is live. */
function doGet() {
  return reply_("The IPC and Health Literacy central sheet is running.");
}

function reply_(text) {
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.TEXT);
}

function tabName_(title) {
  var t = String(title || "Untitled").replace(/[\[\]\*\?\/\\:]/g, "-").trim();
  return t.slice(0, 95) || "Untitled";
}

// Text that starts with = + - @ would run as a formula in Sheets; keep it as text.
function safe_(v) {
  if (typeof v === "string" && /^[=+\-@]/.test(v)) return "'" + v;
  return v == null ? "" : v;
}
