// Dashboards — two read-only tabs.
//
// ScoresDashboard: every assessment module at a glance, from what is already
// saved on this device (via window.__assessmentApp, set by app.js).
//
// ApptsDashboard: the OPD appointment-bot spreadsheet, loaded from a file the
// user downloads from Google Sheets. The file is read on this device only,
// kept in memory for this visit, and never stored or sent anywhere.

(function () {
  "use strict";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function pctText(p) { return p == null ? "N/A" : (Math.round(p * 10) / 10) + "%"; }

  function colorFor(p) {
    if (p == null) return "NA";
    if (p === 100) return "GREEN";
    if (p > 50) return "YELLOW";
    return "RED";
  }

  function badge(color, text) {
    return '<span class="score-badge badge-' + color + '">' + esc(text || color) + "</span>";
  }

  function bar(p, color) {
    var w = p == null ? 0 : Math.max(0, Math.min(100, p));
    return '<div class="dash-bar"><div class="dash-bar-fill fill-' + color + '" style="width:' + w + '%"></div></div>';
  }

  function ratio(a, b) { return b > 0 ? Math.round((a / b) * 1000) / 10 : null; }

  // =====================================================================
  // Assessment scores dashboard
  // =====================================================================
  function moduleSummary(api, key) {
    var mod = MODULES[key];
    if (mod.observationFields) {
      var hh = api.handHygieneCompliance(api.observationsFor(key));
      return {
        key: key, title: mod.title, kind: "hh",
        pct: hh.pct, color: hh.color,
        started: hh.total > 0,
        progressText: hh.total + " opportunities observed",
        detail: hh.actionsPerformed + " of " + hh.total + " with hand hygiene",
        completion: null, sections: [],
      };
    }
    var answers = api.answersFor(key);
    var overall = api.moduleScore(key);
    var pct = overall.pct, color = overall.color;
    if (mod.weighted) {
      var w = api.weightedModuleScore(key);
      pct = w.pct; color = w.color;
    }
    var sections = (mod.sections || []).map(function (s) {
      var sc = api.sectionScore(s.items, answers);
      var unmet = s.items.filter(function (it) { return answers[it.name] === "0"; });
      return { title: s.title, part: s.part || "", weight: s.weight, score: sc, unmet: unmet };
    });
    var bundles = mod.patientBundle ? api.bundleEntriesFor(key).length : null;
    return {
      key: key, title: mod.title, kind: mod.weighted ? "weighted" : "plain",
      unit: api.unitAudited ? api.unitAudited(key) : "",
      pct: overall.answered > 0 ? pct : null,
      color: overall.answered > 0 ? color : "NA",
      started: overall.answered > 0 || (bundles || 0) > 0,
      completion: overall.total > 0 ? Math.round((overall.answered / overall.total) * 100) : 0,
      progressText: overall.answered + " of " + overall.total + " scored",
      detail: overall.app > 0 ? overall.yes + " met of " + overall.app + " applicable" : "Nothing applicable scored yet",
      bundles: bundles,
      sections: sections,
    };
  }

  function renderScores(root) {
    var api = window.__assessmentApp;
    if (!api) { root.innerHTML = '<section class="card"><p>Loading…</p></section>'; return; }
    var state = api.getState();
    var info = state.info || {};
    var mods = api.moduleKeys.map(function (k) { return moduleSummary(api, k); });
    var started = mods.filter(function (m) { return m.started; });
    var scored = started.filter(function (m) { return m.pct != null; });
    var avg = scored.length ? Math.round(scored.reduce(function (a, m) { return a + m.pct; }, 0) / scored.length * 10) / 10 : null;
    var counts = { GREEN: 0, YELLOW: 0, RED: 0 };
    scored.forEach(function (m) { if (counts[m.color] != null) counts[m.color]++; });

    // Weakest sections across all started modules.
    var weak = [];
    mods.forEach(function (m) {
      m.sections.forEach(function (s) {
        if (s.score.app > 0 && s.score.pct < 100) weak.push({ mod: m, s: s });
      });
    });
    weak.sort(function (a, b) { return a.s.score.pct - b.s.score.pct; });

    var unmetTotal = 0;
    mods.forEach(function (m) { m.sections.forEach(function (s) { unmetTotal += s.unmet.length; }); });

    var html = "";

    html +=
      '<section class="card dash-head">' +
        '<header class="card-head"><h2>Assessment Scores Dashboard</h2>' +
        '<span class="hint">' + esc(info.hospital || "Hospital not named yet") +
        (info.date ? " · assessed " + esc(info.date) : "") + "</span></header>" +
        '<div class="kpi-row">' +
          kpi("Modules started", started.length + " / " + mods.length) +
          kpi("Average score", pctText(avg), colorFor(avg)) +
          kpi("Green · Yellow · Red", counts.GREEN + " · " + counts.YELLOW + " · " + counts.RED) +
          kpi("Unmet items", String(unmetTotal), unmetTotal ? "RED" : null) +
        "</div>" +
        '<p class="dash-note">GREEN = 100% · YELLOW = 51–99% · RED = 0–50%. Scores update as you fill in each module; nothing here is sent anywhere.</p>' +
      "</section>";

    html +=
      '<section class="card">' +
        '<header class="card-head"><h2>Modules</h2><span class="hint">Tap a module to open it</span></header>' +
        '<div class="mod-grid">' +
        mods.map(function (m) {
          return (
            '<button type="button" class="mod-tile' + (m.started ? "" : " not-started") + '" data-open-module="' + esc(m.key) + '">' +
              '<span class="mod-title">' + esc(m.title) + "</span>" +
              (m.unit ? '<span class="mod-unit">' + esc(m.unit) + "</span>" : "") +
              '<span class="mod-score">' + (m.started ? esc(pctText(m.pct)) : "—") + " " + badge(m.color, m.started ? m.color : "Not started") + "</span>" +
              (m.completion != null
                ? bar(m.completion, "PROGRESS") + '<span class="mod-meta">' + esc(m.progressText) + (m.bundles ? " · " + m.bundles + " patient bundle" + (m.bundles > 1 ? "s" : "") : "") + "</span>"
                : '<span class="mod-meta">' + esc(m.progressText) + "</span>") +
              '<span class="mod-meta">' + esc(m.detail) + (m.kind === "weighted" ? " · weighted" : "") + "</span>" +
            "</button>"
          );
        }).join("") +
        "</div>" +
      "</section>";

    html +=
      '<section class="card">' +
        '<header class="card-head"><h2>Needs attention</h2><span class="hint">Lowest-scoring sections first</span></header>' +
        (weak.length
          ? '<ul class="weak-list">' + weak.slice(0, 12).map(function (w) {
              return (
                "<li>" +
                  '<div class="weak-top"><strong>' + esc(w.s.title) + "</strong>" + badge(w.s.score.color, pctText(w.s.score.pct)) + "</div>" +
                  '<span class="mod-meta">' + esc(w.mod.title) + (w.mod.unit ? " (" + esc(w.mod.unit) + ")" : "") + (w.s.part ? " · Part " + esc(w.s.part) : "") + " · " + w.s.score.yes + " of " + w.s.score.app + " met</span>" +
                  bar(w.s.score.pct, w.s.score.color) +
                  (w.s.unmet.length
                    ? '<details><summary>' + w.s.unmet.length + " unmet item" + (w.s.unmet.length > 1 ? "s" : "") + "</summary><ul>" +
                      w.s.unmet.map(function (it) { return "<li>" + esc(it.label) + "</li>"; }).join("") + "</ul></details>"
                    : "") +
                "</li>"
              );
            }).join("") + "</ul>" +
            (weak.length > 12 ? '<p class="dash-note">' + (weak.length - 12) + " more sections below 100% — see each module's breakdown below.</p>" : "")
          : '<p class="dash-empty">No section below 100% yet. Score some items and they will show up here.</p>') +
      "</section>";

    var withSections = mods.filter(function (m) { return m.started && m.sections.length; });
    if (withSections.length) {
      html +=
        '<section class="card">' +
          '<header class="card-head"><h2>Section breakdown</h2><span class="hint">Every section of every started module</span></header>' +
          withSections.map(function (m) {
            return (
              '<details class="mod-breakdown"><summary><span>' + esc(m.title) + "</span>" + badge(m.color, pctText(m.pct)) + "</summary>" +
                '<table class="dash-table"><thead><tr><th>Section</th><th>Met / applicable</th><th>Score</th></tr></thead><tbody>' +
                m.sections.map(function (s) {
                  return (
                    "<tr><td>" + (s.part ? '<span class="mod-meta">Part ' + esc(s.part) + "</span> " : "") + esc(s.title) +
                    (s.weight != null ? ' <span class="mod-meta">(weight ' + esc(s.weight) + ")</span>" : "") + "</td>" +
                    "<td>" + (s.score.answered ? s.score.yes + " / " + s.score.app : "—") + "</td>" +
                    "<td>" + (s.score.answered ? badge(s.score.color, pctText(s.score.pct)) : '<span class="mod-meta">not scored</span>') + "</td></tr>"
                  );
                }).join("") +
                "</tbody></table>" +
              "</details>"
            );
          }).join("") +
        "</section>";
    }

    html +=
      '<section class="card dash-tools"><button type="button" class="btn" data-dash-print>🖨 Print / Save as PDF</button></section>';

    root.innerHTML = html;
  }

  function kpi(label, value, color) {
    return (
      '<div class="kpi' + (color ? " kpi-" + color : "") + '">' +
        '<span class="kpi-value">' + esc(value) + "</span>" +
        '<span class="kpi-label">' + esc(label) + "</span>" +
      "</div>"
    );
  }

  var scoresWired = new WeakSet();
  window.ScoresDashboard = {
    render: function (root) {
      renderScores(root);
      if (scoresWired.has(root)) return;
      scoresWired.add(root);
      root.addEventListener("click", function (e) {
        var tile = e.target.closest("[data-open-module]");
        if (tile && window.__assessmentApp) { window.__assessmentApp.openModule(tile.getAttribute("data-open-module")); return; }
        if (e.target.closest("[data-dash-print]")) window.print();
      });
    },
  };

  // =====================================================================
  // OPD appointments dashboard
  // =====================================================================
  var APPTS = { appointments: null, callQueue: null, outbound: null, source: "", from: "", to: "" };

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function isoDate(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function today() { return isoDate(new Date()); }
  function addDays(iso, n) { var d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() + n); return isoDate(d); }

  // Sheets keeps dates as YYYY-MM-DD text, but a sheet edited by hand may
  // hold real dates or other spellings. Anything unreadable stays "".
  function normDate(v) {
    if (v == null || v === "") return "";
    if (v instanceof Date && !isNaN(v)) return isoDate(v);
    var s = String(v).trim();
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
    if (m) return m[1] + "-" + pad(+m[2]) + "-" + pad(+m[3]);
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
    if (m) return m[3] + "-" + pad(+m[2]) + "-" + pad(+m[1]);
    var d = new Date(s);
    return isNaN(d) ? "" : isoDate(d);
  }

  function normStatus(v) {
    var s = String(v || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
    if (s === "NOSHOW" || s === "MISSED") return "NO_SHOW";
    if (!s) return "BOOKED";
    return s;
  }

  function filled(v) { return v != null && String(v).trim() !== ""; }

  function lowerKeys(rows) {
    return rows.map(function (r) {
      var o = {};
      Object.keys(r).forEach(function (k) { o[String(k).trim().toLowerCase()] = r[k]; });
      return o;
    });
  }

  function detectKind(rows) {
    var keys = rows.length ? Object.keys(rows[0]) : [];
    if (keys.indexOf("reason") >= 0 && keys.indexOf("created_at") >= 0) return "callQueue";
    if (keys.indexOf("kind") >= 0 && keys.indexOf("message") >= 0) return "outbound";
    if (keys.indexOf("appointment_date") >= 0 || keys.indexOf("status") >= 0) return "appointments";
    return null;
  }

  function loadWorkbook(wb, name) {
    var found = { appointments: null, callQueue: null, outbound: null };
    wb.SheetNames.forEach(function (sn) {
      var rows = lowerKeys(XLSX.utils.sheet_to_json(wb.Sheets[sn], { defval: "", raw: true }));
      var byName = { appointments: "appointments", callqueue: "callQueue", outbound: "outbound" }[sn.replace(/\s+/g, "").toLowerCase()];
      var kind = byName || detectKind(rows);
      if (kind && !found[kind]) found[kind] = rows;
    });
    if (!found.appointments && !found.callQueue) {
      throw new Error("No Appointments or CallQueue tab was found in " + name + ".");
    }
    // A single CSV only fills its own part; keep what was loaded before.
    if (found.appointments) APPTS.appointments = found.appointments;
    if (found.callQueue) APPTS.callQueue = found.callQueue;
    if (found.outbound) APPTS.outbound = found.outbound;
    APPTS.source = name;
  }

  function readFile(file, done) {
    if (typeof XLSX === "undefined") {
      done("The spreadsheet reader has not loaded. Open the app once with internet so it can be saved for offline use.");
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var wb = XLSX.read(new Uint8Array(reader.result), { type: "array", cellDates: true });
        loadWorkbook(wb, file.name);
        done(null);
      } catch (err) {
        done(err.message || "This file could not be read.");
      }
    };
    reader.onerror = function () { done("This file could not be read."); };
    reader.readAsArrayBuffer(file);
  }

  // Made-up rows so the dashboard can be tried before any real data exists.
  function sampleData() {
    var clinics = ["MED-OPD", "PSY-OPD", "SUR-OPD", "PED-OPD"];
    var t = today();
    var appts = [], queue = [], out = [];
    var seed = 7;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (var i = 0; i < 160; i++) {
      var date = addDays(t, Math.floor(rnd() * 35) - 28);
      var past = date < t;
      var r = rnd();
      var status = !past ? "BOOKED" : r < 0.66 ? "ATTENDED" : r < 0.86 ? "NO_SHOW" : r < 0.92 ? "CANCELLED" : "BOOKED";
      var tg = rnd() < 0.3;
      var consent = rnd() < 0.9 ? "YES" : "NO";
      var clinic = clinics[Math.floor(rnd() * clinics.length)];
      appts.push({
        appointment_id: "S" + i, clinic_code: clinic, appointment_date: date, status: status,
        channel: tg ? "telegram" : "sms", telegram_chat_id: tg ? "x" : "", phone: "x", consent: consent,
        reminder_sent: consent === "YES" && rnd() < 0.85 ? date + "/08:30" : "",
        health_ed_sent: status === "ATTENDED" && rnd() < 0.7 ? date : "",
        rebooking_sent: status === "NO_SHOW" && rnd() < 0.6 ? date : "",
        rebooked_to: "", no_show_attempts: status === "NO_SHOW" ? "1" : "0",
      });
      if (status === "NO_SHOW" && rnd() < 0.35) {
        var reasons = ["No phone or Telegram on file", "Missed twice — call instead of message", "Patient asked to be called about rebooking", "Clinic has no slot pattern configured"];
        var closed = rnd() < 0.5;
        queue.push({
          created_at: date, clinic_code: clinic, reason: reasons[Math.floor(rnd() * reasons.length)],
          priority: rnd() < 0.3 ? "high" : "normal", closed_at: closed ? addDays(date, 1) : "",
          call_outcome: closed ? "rebooked" : "",
        });
      }
    }
    appts.forEach(function (a) {
      if (a.reminder_sent) out.push({ kind: "reminder", channel: a.channel });
      if (a.health_ed_sent) out.push({ kind: "health_education", channel: a.channel });
      if (a.rebooking_sent) out.push({ kind: "rebooking", channel: a.channel });
    });
    APPTS.appointments = appts;
    APPTS.callQueue = queue;
    APPTS.outbound = out;
    APPTS.source = "Sample data (made up)";
  }

  function inRange(date) {
    if (!date) return !APPTS.from && !APPTS.to;
    if (APPTS.from && date < APPTS.from) return false;
    if (APPTS.to && date > APPTS.to) return false;
    return true;
  }

  function computeAppts() {
    var t = today();
    var rows = (APPTS.appointments || []).map(function (r) {
      return {
        clinic: String(r.clinic_code || "").trim() || "(no clinic)",
        date: normDate(r.appointment_date),
        status: normStatus(r.status),
        consent: String(r.consent || "").trim().toUpperCase(),
        channel: String(r.channel || "").trim().toLowerCase() ||
          (filled(r.telegram_chat_id) ? "telegram" : filled(r.phone) ? "sms" : "none"),
        reminded: filled(r.reminder_sent),
        healthEd: filled(r.health_ed_sent),
        rebookOffered: filled(r.rebooking_sent) || filled(r.rebooked_to),
      };
    }).filter(function (r) { return inRange(r.date); });

    function tally(list) {
      var o = { total: list.length, attended: 0, noShow: 0, cancelled: 0, unmarked: 0, upcoming: 0, reminded: 0, consent: 0, healthEd: 0, rebook: 0 };
      list.forEach(function (r) {
        var pending = r.status === "BOOKED" || r.status === "RESCHEDULED";
        if (r.status === "ATTENDED") o.attended++;
        else if (r.status === "NO_SHOW") o.noShow++;
        else if (r.status === "CANCELLED") o.cancelled++;
        else if (pending && r.date && r.date < t) o.unmarked++;
        else if (pending) o.upcoming++;
        if (r.reminded) o.reminded++;
        if (r.consent === "YES") o.consent++;
        if (r.healthEd) o.healthEd++;
        if (r.rebookOffered) o.rebook++;
      });
      o.attendance = ratio(o.attended, o.attended + o.noShow);
      return o;
    }

    var byClinic = {};
    rows.forEach(function (r) { (byClinic[r.clinic] = byClinic[r.clinic] || []).push(r); });
    var clinics = Object.keys(byClinic).sort().map(function (c) { var t2 = tally(byClinic[c]); t2.clinic = c; return t2; });

    var channels = {};
    rows.forEach(function (r) { channels[r.channel] = (channels[r.channel] || 0) + 1; });

    // Weekly trend of attendance among marked appointments.
    var weeks = {};
    rows.forEach(function (r) {
      if (!r.date || (r.status !== "ATTENDED" && r.status !== "NO_SHOW")) return;
      var d = new Date(r.date + "T00:00:00");
      var monday = addDays(r.date, -((d.getDay() + 6) % 7));
      var w = weeks[monday] = weeks[monday] || { a: 0, n: 0 };
      if (r.status === "ATTENDED") w.a++; else w.n++;
    });
    var trend = Object.keys(weeks).sort().slice(-8).map(function (k) {
      return { week: k, attended: weeks[k].a, noShow: weeks[k].n, pct: ratio(weeks[k].a, weeks[k].a + weeks[k].n) };
    });

    var q = (APPTS.callQueue || []).map(function (r) {
      return {
        created: normDate(r.created_at),
        reason: String(r.reason || "").trim() || "(no reason given)",
        priority: String(r.priority || "").trim().toLowerCase() || "normal",
        open: !filled(r.closed_at),
        outcome: String(r.call_outcome || "").trim(),
      };
    });
    var qOpen = q.filter(function (r) { return r.open; });
    var reasons = {};
    qOpen.forEach(function (r) { reasons[r.reason] = (reasons[r.reason] || 0) + 1; });
    var oldest = qOpen.map(function (r) { return r.created; }).filter(Boolean).sort()[0] || "";
    var oldestDays = oldest ? Math.round((new Date(t) - new Date(oldest)) / 86400000) : null;

    var kinds = {};
    (APPTS.outbound || []).forEach(function (r) {
      var k = String(r.kind || "").trim() || "(unknown)";
      var ch = String(r.channel || "").trim().toLowerCase() || "(unknown)";
      kinds[k] = kinds[k] || { total: 0, ch: {} };
      kinds[k].total++;
      kinds[k].ch[ch] = (kinds[k].ch[ch] || 0) + 1;
    });

    return {
      all: tally(rows), clinics: clinics, channels: channels, trend: trend,
      queue: { total: q.length, open: qOpen.length, high: qOpen.filter(function (r) { return r.priority === "high"; }).length, reasons: reasons, oldestDays: oldestDays, closed: q.length - qOpen.length },
      kinds: kinds,
    };
  }

  function attendanceColor(p) {
    if (p == null) return "NA";
    if (p >= 80) return "GREEN";
    if (p >= 60) return "YELLOW";
    return "RED";
  }

  function loaderHtml(message, isError) {
    return (
      '<section class="card dash-head">' +
        '<header class="card-head"><h2>OPD Appointments Dashboard</h2>' +
        '<span class="hint">Reminders, attendance, rebooking and the call-centre queue</span></header>' +
        '<ol class="dash-steps">' +
          "<li>Open the appointments spreadsheet in Google Sheets.</li>" +
          "<li><kbd>File</kbd> → <kbd>Download</kbd> → <strong>Microsoft Excel (.xlsx)</strong>. That one file carries every tab.</li>" +
          "<li>Choose it below.</li>" +
        "</ol>" +
        '<div class="dash-load">' +
          '<label class="btn primary dash-file">Choose spreadsheet (.xlsx or .csv)' +
            '<input type="file" accept=".xlsx,.xls,.csv" data-appts-file hidden></label>' +
          '<button type="button" class="btn" data-appts-sample>Try with sample data</button>' +
          (APPTS.appointments || APPTS.callQueue ? '<button type="button" class="btn-link" data-appts-clear>Clear loaded data</button>' : "") +
        "</div>" +
        (message ? '<p class="' + (isError ? "dash-error" : "dash-note") + '">' + esc(message) + "</p>" : "") +
        '<p class="dash-note">🔒 The file is read on this device only. It is not saved and not sent anywhere — closing or reloading the app clears it.</p>' +
      "</section>"
    );
  }

  function renderAppts(root, message, isError) {
    var html = loaderHtml(message, isError);
    if (!APPTS.appointments && !APPTS.callQueue) { root.innerHTML = html; return; }

    var d = computeAppts();
    var a = d.all;

    html +=
      '<section class="card">' +
        '<header class="card-head"><h2>' + esc(APPTS.source) + "</h2>" +
        '<span class="hint">' + (APPTS.appointments ? APPTS.appointments.length + " appointment rows" : "No Appointments tab") +
        (APPTS.callQueue ? " · " + APPTS.callQueue.length + " call-queue rows" : "") + "</span></header>" +
        '<div class="dash-range">' +
          '<label>From<input type="date" data-appts-from value="' + esc(APPTS.from) + '"></label>' +
          '<label>To<input type="date" data-appts-to value="' + esc(APPTS.to) + '"></label>' +
          '<span class="dash-quick">' +
            '<button type="button" class="btn-link" data-appts-range="7">Last 7 days</button>' +
            '<button type="button" class="btn-link" data-appts-range="30">Last 30 days</button>' +
            '<button type="button" class="btn-link" data-appts-range="all">All dates</button>' +
          "</span>" +
        "</div>" +
      "</section>";

    if (APPTS.appointments) {
      html +=
        '<section class="card">' +
          '<header class="card-head"><h2>Attendance</h2><span class="hint">Attendance rate = attended ÷ (attended + no-show)</span></header>' +
          '<div class="kpi-row">' +
            kpi("Appointments", String(a.total)) +
            kpi("Attendance rate", pctText(a.attendance), attendanceColor(a.attendance)) +
            kpi("Attended", String(a.attended)) +
            kpi("No-show", String(a.noShow), a.noShow ? "RED" : null) +
            kpi("Cancelled", String(a.cancelled)) +
            kpi("Upcoming", String(a.upcoming)) +
          "</div>" +
          (a.unmarked
            ? '<p class="dash-warn">⚠ <strong>' + a.unmarked + " past appointment" + (a.unmarked > 1 ? "s are" : " is") +
              " still not marked</strong> ATTENDED, NO_SHOW or CANCELLED. The bot sends nothing to these patients until the card room marks them.</p>"
            : '<p class="dash-note">Every past appointment in this range has been marked by the card room.</p>') +
        "</section>";

      html +=
        '<section class="card">' +
          '<header class="card-head"><h2>Messages</h2><span class="hint">From the columns the bot writes back</span></header>' +
          '<div class="kpi-row">' +
            kpi("Consent on record", pctText(ratio(a.consent, a.total)), null) +
            kpi("Reminded", a.reminded + " (" + pctText(ratio(a.reminded, a.total)) + ")") +
            kpi("Rebooking offered", a.rebook + " of " + a.noShow + " no-shows") +
            kpi("Health-education invites", a.healthEd + " of " + a.attended + " attended") +
          "</div>" +
          '<div class="chip-row">' + Object.keys(d.channels).sort().map(function (c) {
            return '<span class="chip">' + esc(c) + ": <strong>" + d.channels[c] + "</strong></span>";
          }).join("") + "</div>" +
          (Object.keys(d.kinds).length
            ? '<table class="dash-table"><thead><tr><th>Message kind</th><th>Sent</th><th>By channel</th></tr></thead><tbody>' +
              Object.keys(d.kinds).sort().map(function (k) {
                return "<tr><td>" + esc(k) + "</td><td>" + d.kinds[k].total + "</td><td>" +
                  Object.keys(d.kinds[k].ch).map(function (c) { return esc(c) + " " + d.kinds[k].ch[c]; }).join(" · ") + "</td></tr>";
              }).join("") + "</tbody></table>" +
              '<p class="dash-note">From the Outbound tab — messages the bot attempted, for all dates.</p>'
            : "") +
        "</section>";

      html +=
        '<section class="card">' +
          '<header class="card-head"><h2>By clinic</h2></header>' +
          '<div class="dash-scroll"><table class="dash-table"><thead><tr>' +
            "<th>Clinic</th><th>Appts</th><th>Attended</th><th>No-show</th><th>Attendance</th><th>Not marked</th><th>Reminded</th>" +
          "</tr></thead><tbody>" +
          d.clinics.map(function (c) {
            return (
              "<tr><td><strong>" + esc(c.clinic) + "</strong></td><td>" + c.total + "</td><td>" + c.attended + "</td><td>" + c.noShow + "</td>" +
              "<td>" + badge(attendanceColor(c.attendance), pctText(c.attendance)) + "</td>" +
              "<td>" + (c.unmarked ? '<span class="dash-flag">' + c.unmarked + "</span>" : "0") + "</td>" +
              "<td>" + pctText(ratio(c.reminded, c.total)) + "</td></tr>"
            );
          }).join("") +
          "</tbody></table></div>" +
        "</section>";

      if (d.trend.length) {
        html +=
          '<section class="card">' +
            '<header class="card-head"><h2>Attendance by week</h2><span class="hint">Last ' + d.trend.length + " weeks with marked appointments</span></header>" +
            '<ul class="trend-list">' +
            d.trend.map(function (w) {
              var c = attendanceColor(w.pct);
              return (
                '<li><span class="trend-week">Week of ' + esc(w.week) + "</span>" + bar(w.pct, c) +
                '<span class="trend-val">' + pctText(w.pct) + ' <span class="mod-meta">(' + w.attended + "/" + (w.attended + w.noShow) + ")</span></span></li>"
              );
            }).join("") +
            "</ul>" +
          "</section>";
      }
    }

    if (APPTS.callQueue) {
      var q = d.queue;
      html +=
        '<section class="card">' +
          '<header class="card-head"><h2>Call-centre queue</h2><span class="hint">All dates · open = no closed_at yet</span></header>' +
          '<div class="kpi-row">' +
            kpi("Open", String(q.open), q.open ? "YELLOW" : "GREEN") +
            kpi("High priority open", String(q.high), q.high ? "RED" : null) +
            kpi("Closed", String(q.closed)) +
            kpi("Oldest open", q.oldestDays == null ? "—" : q.oldestDays + " day" + (q.oldestDays === 1 ? "" : "s"), q.oldestDays > 2 ? "RED" : null) +
          "</div>" +
          (q.open
            ? '<table class="dash-table"><thead><tr><th>Why the patient is waiting for a call</th><th>Open</th></tr></thead><tbody>' +
              Object.keys(q.reasons).sort(function (x, y) { return q.reasons[y] - q.reasons[x]; }).map(function (r) {
                return "<tr><td>" + esc(r) + "</td><td>" + q.reasons[r] + "</td></tr>";
              }).join("") + "</tbody></table>"
            : '<p class="dash-note">Nobody is waiting for a call.</p>') +
          (q.total && q.closed === 0 && q.open > 5
            ? '<p class="dash-warn">⚠ No call in this queue has ever been closed. Check that someone opens CallQueue each morning.</p>'
            : "") +
        "</section>";
    }

    html += '<section class="card dash-tools"><button type="button" class="btn" data-dash-print>🖨 Print / Save as PDF</button></section>';
    root.innerHTML = html;
  }

  var apptsWired = new WeakSet();
  window.ApptsDashboard = {
    render: function (root) {
      renderAppts(root);
      if (apptsWired.has(root)) return;
      apptsWired.add(root);

      root.addEventListener("change", function (e) {
        var f = e.target.closest("[data-appts-file]");
        if (f && f.files && f.files[0]) {
          var file = f.files[0];
          readFile(file, function (err) {
            renderAppts(root, err || "Loaded " + file.name + ".", !!err);
          });
          return;
        }
        if (e.target.matches("[data-appts-from]")) { APPTS.from = e.target.value; renderAppts(root); }
        if (e.target.matches("[data-appts-to]")) { APPTS.to = e.target.value; renderAppts(root); }
      });

      root.addEventListener("click", function (e) {
        if (e.target.closest("[data-appts-sample]")) { sampleData(); APPTS.from = ""; APPTS.to = ""; renderAppts(root, "Showing made-up sample data. Load your own spreadsheet to see real numbers."); return; }
        if (e.target.closest("[data-appts-clear]")) {
          APPTS.appointments = APPTS.callQueue = APPTS.outbound = null;
          APPTS.source = APPTS.from = APPTS.to = "";
          renderAppts(root, "Cleared.");
          return;
        }
        var rng = e.target.closest("[data-appts-range]");
        if (rng) {
          var v = rng.getAttribute("data-appts-range");
          if (v === "all") { APPTS.from = ""; APPTS.to = ""; }
          else { APPTS.to = today(); APPTS.from = addDays(APPTS.to, -(+v - 1)); }
          renderAppts(root);
          return;
        }
        if (e.target.closest("[data-dash-print]")) window.print();
      });
    },
  };
})();
