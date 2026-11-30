// OPD Documents — the final OPD appointment-bot documents, inside the app.
// Lists every document; Markdown guides open in an in-app reader, the brief
// opens as its own page, and the files people import elsewhere download.
// All paths are pre-cached by service-worker.js so this works offline.

(function () {
  "use strict";

  var GROUPS = [
    {
      title: "Read first",
      hint: "For the hospital leadership and the OPD head.",
      docs: [
        {
          title: "OPD appointment bot — brief",
          desc: "One page: what the service does, what a patient receives, test results, what it needs from the hospital, and the decisions to make before the first patient.",
          path: "n8n/opd-appointment-brief.html",
          kind: "page",
        },
      ],
    },
    {
      title: "Guides",
      hint: "For whoever sets the workflow up and looks after it.",
      docs: [
        {
          title: "Workflow guide — reminders, rebooking and health education",
          desc: "How the workflow runs, the safety rules, credentials, the six spreadsheet tabs, placeholders, the SMS leg, the five messages and how it writes back.",
          path: "n8n/README-opd-appointments.md",
          kind: "md",
        },
        {
          title: "Setup checklist — step by step",
          desc: "Tick-box walkthrough in n8n: the 15 Google Sheets boxes, the two e-mail boxes, the call centre number, clinics, and what not to do yet.",
          path: "n8n/SETUP-CHECKLIST.md",
          kind: "md",
        },
      ],
    },
    {
      title: "Files to import",
      hint: "Download these and load them into Google Sheets or n8n.",
      docs: [
        {
          title: "Appointments spreadsheet template",
          desc: "All six tabs with their headers; phone and id columns already set to plain text, with example clinics and education centres.",
          path: "n8n/appointments-spreadsheet-template.xlsx",
          kind: "file",
          ext: "XLSX",
        },
        {
          title: "n8n workflow — OPD appointments",
          desc: "Import into n8n (Workflows → Import from file). Credentials and placeholders are blank on purpose.",
          path: "n8n/eka-kotebe-opd-appointments.json",
          kind: "file",
          ext: "JSON",
        },
      ],
    },
    {
      title: "Sheet headers and examples",
      hint: "One CSV per tab, if you build the spreadsheet by hand instead of from the template.",
      docs: [
        { title: "Appointments — headers", path: "n8n/appointments-headers.csv", kind: "file", ext: "CSV" },
        { title: "Clinics — headers", path: "n8n/clinics-headers.csv", kind: "file", ext: "CSV" },
        { title: "Clinics — example rows", path: "n8n/clinics-example.csv", kind: "file", ext: "CSV" },
        { title: "EducationCenters — headers", path: "n8n/education-centers-headers.csv", kind: "file", ext: "CSV" },
        { title: "EducationCenters — example rows", path: "n8n/education-centers-example.csv", kind: "file", ext: "CSV" },
        { title: "Outbound — headers", path: "n8n/appt-outbound-headers.csv", kind: "file", ext: "CSV" },
        { title: "Responses — headers", path: "n8n/appt-responses-headers.csv", kind: "file", ext: "CSV" },
        { title: "CallQueue — headers", path: "n8n/call-queue-headers.csv", kind: "file", ext: "CSV" },
      ],
    },
  ];

  function allPaths() {
    var out = [];
    GROUPS.forEach(function (g) { g.docs.forEach(function (d) { out.push(d.path); }); });
    return out;
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function fileName(path) { return path.split("/").pop(); }

  // -------------------------------------------------------------------
  // Minimal Markdown → HTML, enough for the guides in n8n/: headings,
  // paragraphs, lists (one level of nesting), tables, fenced code, rules,
  // and inline bold / italic / code. Input is escaped before formatting.
  // -------------------------------------------------------------------
  function inline(text) {
    var codes = [];
    var s = esc(text).replace(/`([^`]+)`/g, function (_, c) {
      codes.push(c);
      return "\u0000" + (codes.length - 1) + "\u0000";
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
         .replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\w)/g, "$1<em>$2</em>");
    return s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return "<code>" + codes[+i] + "</code>"; });
  }

  function splitRow(line) {
    return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(function (c) { return c.trim(); });
  }

  function renderMarkdown(md) {
    var lines = md.replace(/\r\n?/g, "\n").split("\n");
    var html = [];
    var i = 0;

    while (i < lines.length) {
      var line = lines[i];

      if (/^```/.test(line)) {
        var code = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
        i++;
        html.push("<pre><code>" + esc(code.join("\n")) + "</code></pre>");
        continue;
      }
      if (/^\s*$/.test(line)) { i++; continue; }
      if (/^---+\s*$/.test(line)) { html.push("<hr>"); i++; continue; }

      var h = /^(#{1,4})\s+(.*)$/.exec(line);
      if (h) {
        var lvl = h[1].length;
        html.push("<h" + lvl + ">" + inline(h[2]) + "</h" + lvl + ">");
        i++;
        continue;
      }

      if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
        var head = splitRow(line);
        i += 2;
        var rows = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(splitRow(lines[i])); i++; }
        html.push(
          '<div class="doc-table"><table><thead><tr>' +
          head.map(function (c) { return "<th>" + inline(c) + "</th>"; }).join("") +
          "</tr></thead><tbody>" +
          rows.map(function (r) {
            return "<tr>" + r.map(function (c) { return "<td>" + inline(c) + "</td>"; }).join("") + "</tr>";
          }).join("") +
          "</tbody></table></div>"
        );
        continue;
      }

      var listRe = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
      if (listRe.test(line)) {
        var top = listRe.exec(line);
        var ordered = /\d/.test(top[2]);
        var items = [];
        while (i < lines.length) {
          var m = listRe.exec(lines[i]);
          if (m && m[1].length < 2) {
            items.push({ text: m[3], sub: [], subOrdered: false });
            i++;
          } else if (m && items.length) {
            var last = items[items.length - 1];
            last.subOrdered = /\d/.test(m[2]);
            last.sub.push(m[3]);
            i++;
          } else if (items.length && /^\s{2,}\S/.test(lines[i])) {
            var cur = items[items.length - 1];
            if (cur.sub.length) cur.sub[cur.sub.length - 1] += " " + lines[i].trim();
            else cur.text += "<br>" + lines[i].trim();
            i++;
          } else if (items.length && /^\s*$/.test(lines[i]) && i + 1 < lines.length && listRe.test(lines[i + 1])) {
            i++;
          } else {
            break;
          }
        }
        var tag = ordered ? "ol" : "ul";
        html.push("<" + tag + ">" + items.map(function (it) {
          var body = it.text.split("<br>").map(inline).join("<br>");
          if (it.sub.length) {
            var st = it.subOrdered ? "ol" : "ul";
            body += "<" + st + ">" + it.sub.map(function (s) { return "<li>" + inline(s) + "</li>"; }).join("") + "</" + st + ">";
          }
          return "<li>" + body + "</li>";
        }).join("") + "</" + tag + ">");
        continue;
      }

      var para = [];
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^(#{1,4}\s|```|---+\s*$|\s*\||(\s*)([-*]|\d+\.)\s)/.test(lines[i])) {
        para.push(lines[i].trim());
        i++;
      }
      if (!para.length) { para.push(line.trim()); i++; }
      html.push("<p>" + inline(para.join(" ")) + "</p>");
    }
    return html.join("\n");
  }

  // -------------------------------------------------------------------
  // Views
  // -------------------------------------------------------------------
  function docCardHtml(d) {
    var action;
    if (d.kind === "md") {
      action = '<button type="button" class="btn primary" data-doc-open="' + esc(d.path) + '">Read</button>' +
               '<a class="btn" href="' + esc(d.path) + '" download="' + esc(fileName(d.path)) + '">Download</a>';
    } else if (d.kind === "page") {
      action = '<a class="btn primary" href="' + esc(d.path) + '" target="_blank" rel="noopener">Open</a>';
    } else {
      action = '<a class="btn" href="' + esc(d.path) + '" download="' + esc(fileName(d.path)) + '">Download ' + esc(d.ext || "") + "</a>";
    }
    var tag = d.kind === "md" ? "Guide" : d.kind === "page" ? "Brief" : (d.ext || "File");
    return (
      '<li class="doc-item">' +
        '<div class="doc-main">' +
          '<span class="doc-tag">' + esc(tag) + "</span>" +
          "<strong>" + esc(d.title) + "</strong>" +
          (d.desc ? "<p>" + esc(d.desc) + "</p>" : "") +
          '<span class="doc-file">' + esc(fileName(d.path)) + "</span>" +
        "</div>" +
        '<div class="doc-actions">' + action + "</div>" +
      "</li>"
    );
  }

  function renderList(root) {
    root.innerHTML =
      '<section class="card docs-intro">' +
        '<header class="card-head"><h2>OPD Documents</h2>' +
        '<span class="hint">Appointment reminders and no-show rebooking · final set</span></header>' +
        "<p>Everything for the OPD appointment bot in one place. Guides open here in the app; " +
        "the spreadsheet template and workflow file download for Google Sheets and n8n. " +
        "All of it is saved on this device and opens without internet.</p>" +
      "</section>" +
      GROUPS.map(function (g) {
        return (
          '<section class="card docs-group">' +
            '<header class="card-head"><h2>' + esc(g.title) + '</h2><span class="hint">' + esc(g.hint) + "</span></header>" +
            '<ul class="doc-list">' + g.docs.map(docCardHtml).join("") + "</ul>" +
          "</section>"
        );
      }).join("");
  }

  function findDoc(path) {
    var found = null;
    GROUPS.forEach(function (g) { g.docs.forEach(function (d) { if (d.path === path) found = d; }); });
    return found;
  }

  function renderReader(root, path) {
    var d = findDoc(path);
    root.innerHTML =
      '<section class="card doc-reader">' +
        '<div class="doc-reader-bar">' +
          '<button type="button" class="btn-link" data-doc-back>&larr; All OPD documents</button>' +
          '<span class="doc-reader-actions">' +
            '<a class="btn-link" href="' + esc(path) + '" download="' + esc(fileName(path)) + '">Download</a>' +
            '<button type="button" class="btn-link" data-doc-print>Print</button>' +
          "</span>" +
        "</div>" +
        '<article class="doc-body"><p class="hint">Loading ' + esc(d ? d.title : fileName(path)) + "…</p></article>" +
      "</section>";
    window.scrollTo(0, 0);
    var body = root.querySelector(".doc-body");
    fetch(path)
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (text) { body.innerHTML = renderMarkdown(text); })
      .catch(function () {
        body.innerHTML = '<p class="doc-error">This document could not be opened. Connect to the internet once and reload, so the app can save it for offline use.</p>';
      });
  }

  var wired = new WeakSet();

  function render(root) {
    renderList(root);
    if (wired.has(root)) return;
    wired.add(root);
    root.addEventListener("click", function (e) {
      if (!document.body.classList.contains("view-opdDocs")) return;
      var open = e.target.closest("[data-doc-open]");
      if (open) { renderReader(root, open.getAttribute("data-doc-open")); return; }
      if (e.target.closest("[data-doc-back]")) { renderList(root); window.scrollTo(0, 0); return; }
      if (e.target.closest("[data-doc-print]")) { window.print(); }
    });
  }

  window.OpdDocs = { render: render, paths: allPaths, renderMarkdown: renderMarkdown };
})();
