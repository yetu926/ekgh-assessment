// IPC and Health Literacy Assessment Tool — rendering + scoring engine
// Depends on data.js (SCALES, MODULES) loaded first.

(function () {
  "use strict";

  var STORAGE_KEY = "cashIppsIpcTool.v2";

  // Explicit display/export order for all modules.
  var MODULE_KEYS = [
    "cash", "ipcFlat", "ippsDaily", "opdDaily", "orDaily", "psychiatryDaily",
    "inpatientDaily", "preventionBundle", "handHygiene", "tsedu",
  ];

  var LEGEND_TEXT = {
    met_unmet: {
      choices: [
        { cls: "met", label: "Met", desc: "Criterion fully satisfied at the time of assessment." },
        { cls: "unmet", label: "Unmet", desc: "Criterion not satisfied." },
        { cls: "na", label: "N/A", desc: "Not applicable to this facility or context." },
      ],
      definition:
        "Each item is scored Met, Unmet, or N/A. Section and module scores are calculated as (Met ÷ Applicable items) × 100 — N/A items are excluded.",
    },
    ynna: {
      choices: [
        { cls: "met", label: "Yes", desc: "Standard/practice observed or confirmed." },
        { cls: "unmet", label: "No", desc: "Standard/practice not observed or not confirmed." },
        { cls: "na", label: "N/A", desc: "Not applicable to this unit or context." },
      ],
      definition:
        "Each item is scored Yes, No, or N/A. Section and module scores are calculated as (Yes ÷ Applicable items) × 100 — N/A items are excluded.",
    },
    yesno: {
      choices: [
        { cls: "met", label: "Yes", desc: "Action performed / indication applies." },
        { cls: "unmet", label: "No", desc: "Action not performed / indication does not apply." },
      ],
      definition:
        "WHO “My 5 Moments for Hand Hygiene” observation: record every opportunity, which moment(s) applied, and whether hand hygiene was performed (handrub/handwash) or missed. Compliance = actions performed ÷ total opportunities recorded.",
    },
  };

  var COLOR_MEANING = "GREEN = 100% compliant · YELLOW = 51–99% · RED = 0–50% · N/A = no applicable items scored yet.";

  // ---------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------
  function emptyState() {
    return {
      info: {},
      assessors: [{}, {}, {}, {}, {}],
      answers: {},        // { moduleKey: { itemName: value } }
      remarks: {},        // { moduleKey: { remarkFieldName: value } }
      headers: {},        // { moduleKey: { fieldName: value } }
      bundleEntries: {},  // { moduleKey: [ {id, mrn, room, answers:{}, remarks:{}} ] }
      observations: {},   // { moduleKey: [ {id, values:{}} ] }
      activeModule: "cash",
      ipcFlatPart: "I",
    };
  }

  var STATE = loadState();

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyState();
      var parsed = JSON.parse(raw);
      var merged = emptyState();
      Object.assign(merged, parsed);
      merged.answers = parsed.answers || {};
      merged.remarks = parsed.remarks || {};
      merged.headers = parsed.headers || {};
      merged.bundleEntries = parsed.bundleEntries || {};
      merged.observations = parsed.observations || {};
      return merged;
    } catch (e) {
      return emptyState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(STATE));
  }

  function answersFor(moduleKey, patientId) {
    if (patientId) {
      var p = findBundleEntry(moduleKey, patientId);
      if (!p) return null;
      p.answers = p.answers || {};
      return p.answers;
    }
    STATE.answers[moduleKey] = STATE.answers[moduleKey] || {};
    return STATE.answers[moduleKey];
  }

  function remarksFor(moduleKey, patientId) {
    if (patientId) {
      var p = findBundleEntry(moduleKey, patientId);
      if (!p) return null;
      p.remarks = p.remarks || {};
      return p.remarks;
    }
    STATE.remarks[moduleKey] = STATE.remarks[moduleKey] || {};
    return STATE.remarks[moduleKey];
  }

  function headerFor(moduleKey) {
    STATE.headers[moduleKey] = STATE.headers[moduleKey] || {};
    return STATE.headers[moduleKey];
  }

  // ---------------------------------------------------------------------
  // Write-in OPDs and wards
  //
  // The OPD and ward pick-lists come from the Kobo forms and are fixed. When
  // the hospital opens a new OPD or ward, the auditor adds it once with
  // "+ Add a new OPD / ward"; it is kept on this phone and offered in every
  // module that uses the same list (all ward lists share one set). It is kept
  // apart from the assessment data, so "Reset all data" does not remove it.
  // ---------------------------------------------------------------------
  var CUSTOM_KEY = "cashIppsIpcTool.customChoices";
  var ADD_VALUE = "__add_new__";
  var LIST_WORDS = {
    opd_unit: { noun: "OPD", example: "e.g. Dental OPD" },
    ward: { noun: "ward", example: "e.g. 5th Floor, Maternity ward" },
  };

  function listWords(list) {
    return LIST_WORDS[list] || { noun: "option", example: "" };
  }

  function customChoices(list) {
    try {
      var all = JSON.parse(localStorage.getItem(CUSTOM_KEY) || "{}") || {};
      return Array.isArray(all[list]) ? all[list] : [];
    } catch (e) { return []; }
  }

  function setCustomChoices(list, names) {
    try {
      var all = JSON.parse(localStorage.getItem(CUSTOM_KEY) || "{}") || {};
      all[list] = names;
      localStorage.setItem(CUSTOM_KEY, JSON.stringify(all));
    } catch (e) {}
  }

  function findHeaderField(moduleKey, name) {
    return ((MODULES[moduleKey] || {}).headerFields || []).filter(function (f) { return f.name === name; })[0] || null;
  }

  /** Built-in value, or the written-in name itself (stored as its own value). */
  function headerValueLabel(field, value) {
    if (!value) return "";
    var hit = (field.choices || []).filter(function (c) { return c.value === value; })[0];
    return hit ? hit.label : value;
  }

  /** [label, value] for every filled-in audit detail of a module. */
  function headerPairs(moduleKey) {
    var mod = MODULES[moduleKey] || {};
    var header = headerFor(moduleKey);
    return (mod.headerFields || [])
      .filter(function (f) { return header[f.name] !== undefined && header[f.name] !== ""; })
      .map(function (f) { return [f.label, f.type === "select" ? headerValueLabel(f, header[f.name]) : header[f.name]]; });
  }

  function bundleEntriesFor(moduleKey) {
    STATE.bundleEntries[moduleKey] = STATE.bundleEntries[moduleKey] || [];
    return STATE.bundleEntries[moduleKey];
  }

  function findBundleEntry(moduleKey, id) {
    return bundleEntriesFor(moduleKey).filter(function (p) { return p.id === id; })[0];
  }

  function observationsFor(moduleKey) {
    STATE.observations[moduleKey] = STATE.observations[moduleKey] || [];
    return STATE.observations[moduleKey];
  }

  // ---------------------------------------------------------------------
  // Scoring helpers (mirrors the KoboToolbox calculate formulas)
  // ---------------------------------------------------------------------
  function sectionScore(items, answers) {
    var yes = 0, app = 0, answered = 0;
    items.forEach(function (it) {
      var v = answers[it.name];
      if (v !== undefined && v !== "") {
        answered++;
        if (v !== "2") {
          app++;
          if (v === "1") yes++;
        }
      }
    });
    var pct = app > 0 ? Math.round((yes / app) * 1000) / 10 : null;
    var color;
    if (app === 0) color = "NA";
    else if (pct === 100) color = "GREEN";
    else if (pct > 50) color = "YELLOW";
    else color = "RED";
    return { yes: yes, app: app, pct: pct, color: color, answered: answered, total: items.length };
  }

  function moduleScore(moduleKey) {
    var mod = MODULES[moduleKey];
    var answers = answersFor(moduleKey);
    var allItems = [];
    (mod.sections || []).forEach(function (s) { allItems = allItems.concat(s.items); });
    return sectionScore(allItems, answers);
  }

  // Weighted composite across thematic-area sections (TSEDU). Sections not
  // yet scored contribute 0; denominator is the sections' actual weight sum
  // (the source document's own weight table doesn't sum to exactly 100).
  function weightedModuleScore(moduleKey) {
    var mod = MODULES[moduleKey];
    var answers = answersFor(moduleKey);
    var totalWeight = 0, weightedSum = 0, anyAnswered = false;
    mod.sections.forEach(function (s) {
      var score = sectionScore(s.items, answers);
      totalWeight += s.weight;
      weightedSum += (score.pct || 0) * s.weight;
      if (score.answered > 0) anyAnswered = true;
    });
    var pct = totalWeight > 0 ? Math.round((weightedSum / totalWeight) * 10) / 10 : null;
    var color = !anyAnswered ? "NA" : pct === 100 ? "GREEN" : pct > 50 ? "YELLOW" : "RED";
    return { pct: pct, color: color, totalWeight: totalWeight };
  }

  // Hand hygiene compliance: opportunities where hand hygiene was actually
  // performed (handrub/handwash), out of all opportunities recorded.
  function handHygieneCompliance(opportunities) {
    var total = opportunities.length;
    var performed = 0;
    opportunities.forEach(function (o) {
      var action = (o.values || {}).hh_action;
      if (action === "handrub" || action === "handwash") performed++;
    });
    var pct = total > 0 ? Math.round((performed / total) * 1000) / 10 : null;
    var color = total === 0 ? "NA" : pct === 100 ? "GREEN" : pct > 50 ? "YELLOW" : "RED";
    return { total: total, actionsPerformed: performed, pct: pct, color: color };
  }

  // ---------------------------------------------------------------------
  // DOM refs
  // ---------------------------------------------------------------------
  var el = {};
  function cacheEls() {
    el.moduleNav = document.getElementById("moduleNav");
    el.assessorsBody = document.getElementById("assessorsBody");
    el.legendBox = document.getElementById("legendBox");
    el.definitionBox = document.getElementById("definitionBox");
    el.moduleTitle = document.getElementById("moduleTitle");
    el.progressPercent = document.getElementById("progressPercent");
    el.progressFill = document.getElementById("progressFill");
    el.progressStats = document.getElementById("progressStats");
    el.resetModuleBtn = document.getElementById("resetModuleBtn");
    el.assessmentRoot = document.getElementById("assessmentRoot");
    el.resetAllBtn = document.getElementById("resetAllBtn");
  }

  // ---------------------------------------------------------------------
  // Small escaping helpers
  // ---------------------------------------------------------------------
  function escAttr(s) {
    return String(s || "").replace(/"/g, "&quot;");
  }

  function escHtml(s) {
    return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  // ---------------------------------------------------------------------
  // Hospital info + assessors
  // ---------------------------------------------------------------------
  function initHospitalInfo() {
    var inputs = document.querySelectorAll("[data-info]");
    inputs.forEach(function (input) {
      var key = input.getAttribute("data-info");
      input.addEventListener("input", function () {
        STATE.info[key] = input.value;
        saveState();
      });
    });
    refreshHospitalInfoInputs();
  }

  function refreshHospitalInfoInputs() {
    document.querySelectorAll("[data-info]").forEach(function (input) {
      input.value = STATE.info[input.getAttribute("data-info")] || "";
    });
  }

  function renderAssessors() {
    el.assessorsBody.innerHTML = "";
    for (var i = 0; i < 5; i++) {
      (function (idx) {
        var row = document.createElement("tr");
        var rec = STATE.assessors[idx] || {};
        row.innerHTML =
          "<td>" + (idx + 1) + "</td>" +
          '<td><input type="text" data-field="name" /></td>' +
          '<td><input type="text" data-field="role" /></td>' +
          '<td><input type="text" data-field="sign" /></td>';
        var inputs = row.querySelectorAll("input");
        inputs.forEach(function (inp) {
          var f = inp.getAttribute("data-field");
          if (rec[f]) inp.value = rec[f];
          inp.addEventListener("input", function () {
            STATE.assessors[idx] = STATE.assessors[idx] || {};
            STATE.assessors[idx][f] = inp.value;
            saveState();
          });
        });
        el.assessorsBody.appendChild(row);
      })(i);
    }
  }

  // ---------------------------------------------------------------------
  // Legend
  // ---------------------------------------------------------------------
  function renderLegend(moduleKey) {
    var scaleKey = MODULES[moduleKey].scale;
    var legend = LEGEND_TEXT[scaleKey];
    if (!legend) {
      el.legendBox.innerHTML = "";
      el.definitionBox.textContent = "";
      return;
    }
    var html = legend.choices
      .map(function (c) {
        return '<span class="legend-chip legend-' + c.cls + '"><strong>' + c.label + "</strong> — " + c.desc + "</span>";
      })
      .join("");
    html += '<span class="legend-chip legend-color">' + COLOR_MEANING + "</span>";
    el.legendBox.innerHTML = html;
    el.definitionBox.textContent = legend.definition;
  }

  // ---------------------------------------------------------------------
  // Segmented control + section card rendering
  // ---------------------------------------------------------------------
  function segControlHtml(choices, itemName, currentValue, dataAttr) {
    dataAttr = dataAttr || "data-item";
    return (
      '<div class="seg-control" ' + dataAttr + '="' + itemName + '">' +
      choices
        .map(function (c) {
          var active = currentValue === c.value ? " active" : "";
          return (
            '<button type="button" class="seg-btn seg-' + c.value + active +
            '" ' + dataAttr + '="' + itemName + '" data-value="' + c.value + '">' +
            escHtml(c.label) + "</button>"
          );
        })
        .join("") +
      "</div>"
    );
  }

  function badgeHtml(score) {
    var label = score.color === "NA" ? "N/A" : score.pct + "%";
    return '<span class="score-badge badge-' + score.color + '">' + label + "</span>";
  }

  function sectionCardHtml(scaleKey, section, answers, remarkValue, sectionDomId) {
    var score = sectionScore(section.items, answers);
    var rows = section.items
      .map(function (it) {
        var v = answers[it.name];
        var hintHtml = it.hint ? '<div class="item-hint">' + escHtml(it.hint) + "</div>" : "";
        return (
          '<div class="item-row">' +
          '<div class="item-text"><span class="item-label">' + escHtml(it.label) + "</span>" + hintHtml + "</div>" +
          segControlHtml(SCALES[scaleKey], it.name, v) +
          "</div>"
        );
      })
      .join("");
    var remarkHtml = "";
    if (section.remark) {
      remarkHtml =
        '<label class="remark-label">Remark (optional)' +
        '<textarea class="remark-field" data-remark="' + section.remark + '" rows="2">' +
        escHtml(remarkValue) + "</textarea></label>";
    }
    var weightHtml = section.weight !== undefined ? '<span class="weight-badge">Weight ' + section.weight + "%</span>" : "";
    return (
      '<section class="card section-card" id="' + sectionDomId + '" data-section-key="' + section.key + '">' +
      '<header class="card-head section-head">' +
      "<h3>" + escHtml(section.title) + weightHtml + "</h3>" +
      badgeHtml(score) +
      "</header>" +
      '<div class="section-meta">' + score.answered + " of " + score.total + " answered · " +
      score.yes + " met / " + score.app + " applicable</div>" +
      '<div class="items">' + rows + "</div>" +
      remarkHtml +
      "</section>"
    );
  }

  function findSection(mod, key) {
    var found = null;
    (mod.sections || []).forEach(function (s) { if (s.key === key) found = s; });
    if (!found && mod.patientBundle) {
      (mod.patientBundle.sections || []).forEach(function (s) { if (s.key === key) found = s; });
    }
    return found;
  }

  // ---------------------------------------------------------------------
  // Header fields (audit date / auditor / ward-style selects)
  // ---------------------------------------------------------------------
  function selectHeaderFieldHtml(f, current) {
    current = current || "";
    var builtIn = f.choices || [];
    var custom = f.list ? customChoices(f.list) : [];
    var known = builtIn.some(function (c) { return c.value === current; }) || custom.indexOf(current) >= 0;
    function opt(value, label) {
      return '<option value="' + escAttr(value) + '"' + (value === current ? " selected" : "") + ">" + escHtml(label) + "</option>";
    }
    var html = '<option value="">— Select —</option>' +
      builtIn.map(function (c) { return opt(c.value, c.label); }).join("");
    if (custom.length) {
      html += '<optgroup label="Added on this phone">' + custom.map(function (n) { return opt(n, n); }).join("") + "</optgroup>";
    }
    // A saved name that was later removed from the list still shows, so no audit loses it.
    if (current && !known) html += opt(current, current);
    if (f.list) html += '<option value="' + ADD_VALUE + '">+ Add a new ' + escHtml(listWords(f.list).noun) + "…</option>";

    var words = f.list ? listWords(f.list) : null;
    var extra = "";
    if (words) {
      extra =
        '<div class="add-choice" data-add-for="' + f.name + '" hidden>' +
          '<input type="text" maxlength="80" data-add-input="' + f.name + '" placeholder="Name of the new ' + escAttr(words.noun) +
            (words.example ? " (" + escAttr(words.example) + ")" : "") + '" />' +
          '<div class="add-choice-actions">' +
            '<button type="button" class="btn primary" data-add-save="' + f.name + '">Add</button>' +
            '<button type="button" class="btn" data-add-cancel="' + f.name + '">Cancel</button>' +
          "</div>" +
        "</div>";
      if (custom.indexOf(current) >= 0) {
        extra += '<button type="button" class="btn-link add-choice-remove" data-add-remove="' + f.name + '">Remove \u201c' +
          escHtml(current) + '\u201d from the list</button>';
      }
    }
    return (
      '<div class="select-field"><label>' + escHtml(f.label) +
      '<select data-header-field="' + f.name + '">' + html + "</select></label>" + extra + "</div>"
    );
  }

  function headerFieldsHtml(moduleKey, mod) {
    if (!mod.headerFields || !mod.headerFields.length) return "";
    var header = headerFor(moduleKey);
    var fieldsHtml = mod.headerFields
      .map(function (f) {
        if (f.type === "date") {
          return "<label>" + escHtml(f.label) + '<input type="date" data-header-field="' + f.name + '" value="' + escAttr(header[f.name]) + '" /></label>';
        }
        if (f.type === "number") {
          return "<label>" + escHtml(f.label) + '<input type="number" min="0" data-header-field="' + f.name + '" value="' + escAttr(header[f.name]) + '" /></label>';
        }
        if (f.type === "text") {
          return "<label>" + escHtml(f.label) + '<input type="text" data-header-field="' + f.name + '" value="' + escAttr(header[f.name]) + '" /></label>';
        }
        return selectHeaderFieldHtml(f, header[f.name]);
      })
      .join("");
    return (
      '<section class="card header-fields-card"><header class="card-head"><h3>Audit Details</h3></header>' +
      '<div class="form-grid">' + fieldsHtml + "</div></section>"
    );
  }

  // ---------------------------------------------------------------------
  // Standard module renderer (header + sections + optional patient bundle)
  // ---------------------------------------------------------------------
  function renderStandardModule(moduleKey) {
    var mod = MODULES[moduleKey];
    var answers = answersFor(moduleKey);
    var remarks = remarksFor(moduleKey);
    var headerHtml = headerFieldsHtml(moduleKey, mod);
    var sectionsHtml = (mod.sections || [])
      .map(function (s) {
        return sectionCardHtml(mod.scale, s, answers, remarks[s.remark], "sec-" + moduleKey + "-" + s.key);
      })
      .join("");
    var bundleHtml = mod.patientBundle ? renderPatientBundlesHtml(moduleKey, mod) : "";
    el.assessmentRoot.innerHTML = headerHtml + sectionsHtml + bundleHtml;
  }

  function renderIpcFlat() {
    var mod = MODULES.ipcFlat;
    var answers = answersFor("ipcFlat");
    var remarks = remarksFor("ipcFlat");
    var part = STATE.ipcFlatPart || "I";

    var subnav =
      '<div class="subnav" id="ipcFlatSubnav">' +
      mod.parts
        .map(function (p) {
          var active = part === p.key ? " active" : "";
          return '<button type="button" class="subnav-btn' + active + '" data-part="' + p.key + '">' + escHtml(p.title) + "</button>";
        })
        .join("") +
      "</div>";

    var sections = mod.sections.filter(function (s) { return s.part === part; });
    var html =
      subnav +
      sections
        .map(function (s) {
          return sectionCardHtml(mod.scale, s, answers, remarks[s.remark], "sec-ipcFlat-" + s.key);
        })
        .join("");
    el.assessmentRoot.innerHTML = html;
  }

  function renderPatientBundlesHtml(moduleKey, mod) {
    var entries = bundleEntriesFor(moduleKey);
    var patientsHtml = entries
      .map(function (p) {
        var sectionsHtml = mod.patientBundle.sections
          .map(function (s) {
            return sectionCardHtml(mod.scale, s, p.answers || {}, (p.remarks || {})[s.remark], "sec-patient-" + p.id + "-" + s.key);
          })
          .join("");
        return (
          '<div class="patient-card" data-patient-id="' + p.id + '">' +
          '<div class="patient-header">' +
          '<div class="form-grid patient-fields">' +
          '<label>MRN<input type="text" data-patient-field="mrn" data-patient-id="' + p.id + '" value="' +
          escAttr(p.mrn) + '" /></label>' +
          '<label>Room No<input type="text" data-patient-field="room" data-patient-id="' + p.id + '" value="' +
          escAttr(p.room) + '" /></label>' +
          "</div>" +
          '<button type="button" class="btn danger btn-remove-patient" data-patient-id="' + p.id + '">✕ Remove patient</button>' +
          "</div>" +
          sectionsHtml +
          "</div>"
        );
      })
      .join("");

    return (
      '<section class="card patient-bundle-card">' +
      '<header class="card-head"><h2>' + escHtml(mod.patientBundle.title) + "</h2>" +
      '<span class="hint">Add one entry per patient with an active device/catheter</span></header>' +
      '<div id="patientList">' + patientsHtml + "</div>" +
      '<button type="button" class="btn primary" id="addPatientBtn">+ Add patient</button>' +
      "</section>"
    );
  }

  // ---------------------------------------------------------------------
  // Hand Hygiene (WHO 5 Moments) — flat repeatable observation log
  // ---------------------------------------------------------------------
  function renderHandHygiene() {
    var moduleKey = "handHygiene";
    var mod = MODULES[moduleKey];
    var headerHtml = headerFieldsHtml(moduleKey, mod);
    var opportunities = observationsFor(moduleKey);

    var oppHtml = opportunities
      .map(function (o, idx) {
        var values = o.values || {};
        var fieldsHtml = mod.observationFields
          .map(function (f) {
            return (
              '<div class="item-row">' +
              '<div class="item-text"><span class="item-label">' + escHtml(f.label) + "</span></div>" +
              segControlHtml(f.choices, f.name, values[f.name], "data-obs-item") +
              "</div>"
            );
          })
          .join("");
        return (
          '<div class="patient-card" data-obs-id="' + o.id + '">' +
          '<div class="patient-header">' +
          "<span class=\"hint\">Opportunity #" + (idx + 1) + "</span>" +
          '<button type="button" class="btn danger btn-remove-observation" data-obs-id="' + o.id + '">✕ Remove</button>' +
          "</div>" +
          '<div class="items">' + fieldsHtml + "</div>" +
          "</div>"
        );
      })
      .join("");

    var section =
      '<section class="card patient-bundle-card">' +
      '<header class="card-head"><h2>Hand hygiene opportunities</h2>' +
      '<span class="hint">Record EACH opportunity observed, in the order it happens</span></header>' +
      '<div id="observationList">' + oppHtml + "</div>" +
      '<button type="button" class="btn primary" id="addObservationBtn">+ Add opportunity</button>' +
      "</section>";

    el.assessmentRoot.innerHTML = headerHtml + section;
  }

  // ---------------------------------------------------------------------
  // Progress bar / compliance stat
  // ---------------------------------------------------------------------
  function ensureComplianceEl() {
    var stats = el.progressStats;
    var compliance = document.getElementById("complianceStat");
    if (!compliance) {
      compliance = document.createElement("div");
      compliance.id = "complianceStat";
      compliance.className = "compliance-stat";
      stats.parentNode.insertBefore(compliance, stats.nextSibling);
    }
    return compliance;
  }

  function updateProgress() {
    var moduleKey = STATE.activeModule;
    var mod = MODULES[moduleKey];
    el.moduleTitle.textContent = mod.title;
    var compliance = ensureComplianceEl();

    if (mod.observationFields) {
      var hh = handHygieneCompliance(observationsFor(moduleKey));
      el.progressPercent.textContent = hh.total + "";
      el.progressFill.style.width = (hh.total > 0 ? 100 : 0) + "%";
      el.progressStats.textContent = hh.total + " hand hygiene opportunities recorded";
      compliance.innerHTML =
        "Hand hygiene compliance: <strong>" + (hh.total === 0 ? "N/A" : hh.pct + "%") + "</strong>" +
        ' <span class="score-badge badge-' + hh.color + '">' + hh.color + "</span> " +
        "(" + hh.actionsPerformed + " performed of " + hh.total + " opportunities)";
      return;
    }

    var score = moduleScore(moduleKey);
    var completionPct = score.total > 0 ? Math.round((score.answered / score.total) * 100) : 0;
    el.progressPercent.textContent = completionPct + "%";
    el.progressFill.style.width = completionPct + "%";
    el.progressStats.textContent = score.answered + " of " + score.total + " criteria scored";

    if (mod.weighted) {
      var w = weightedModuleScore(moduleKey);
      compliance.innerHTML =
        "Weighted composite score: <strong>" + (w.color === "NA" ? "N/A" : w.pct + "%") + "</strong>" +
        ' <span class="score-badge badge-' + w.color + '">' + w.color + "</span> " +
        "(weighted across " + mod.sections.length + " thematic areas, weights sum to " + w.totalWeight + "%)";
    } else {
      compliance.innerHTML =
        "Overall compliance: <strong>" + (score.color === "NA" ? "N/A" : score.pct + "%") + "</strong>" +
        ' <span class="score-badge badge-' + score.color + '">' + score.color + "</span> " +
        "(" + score.yes + " met of " + score.app + " applicable)";
    }
  }

  // ---------------------------------------------------------------------
  // Module nav + switching
  // ---------------------------------------------------------------------
  // Extra tabs that are not assessment modules: two dashboards and the OPD
  // documents. They are kept out of MODULE_KEYS (and so out of scoring,
  // exports and sending) and are never stored as activeModule. Each has its
  // own root section and its own address (#scores, #appointments, #opd-docs,
  // #health-literacy).
  var VIEWS = [
    { key: "scores", label: "Scores Dashboard", hash: "#scores", root: "scoresRoot", api: "ScoresDashboard" },
    { key: "appts", label: "Appointments Dashboard", hash: "#appointments", root: "apptsRoot", api: "ApptsDashboard" },
    { key: "opdDocs", label: "OPD Documents", hash: "#opd-docs", root: "docsRoot", api: "OpdDocs" },
    { key: "healthLit", label: "Health Literacy", hash: "#health-literacy", root: "hlRoot", api: "HealthLiteracy" },
  ];
  var activeView = null;

  function findView(key) {
    return VIEWS.filter(function (v) { return v.key === key; })[0] || null;
  }

  function renderModuleNav() {
    el.moduleNav.innerHTML = MODULE_KEYS.map(function (key) {
      var active = !activeView && STATE.activeModule === key ? " active" : "";
      return '<button type="button" data-module="' + key + '" class="' + active.trim() + '">' + escHtml(MODULES[key].title) + "</button>";
    }).join("") +
      VIEWS.map(function (v) {
        return '<button type="button" data-view="' + v.key + '" class="nav-view' + (activeView === v.key ? " active" : "") + '">' + escHtml(v.label) + "</button>";
      }).join("");
  }

  function setView(key) {
    var view = findView(key);
    activeView = view ? view.key : null;
    document.body.classList.toggle("view-mode", !!view);
    VIEWS.forEach(function (v) {
      document.body.classList.toggle("view-" + v.key, v === view);
      document.getElementById(v.root).hidden = v !== view;
    });
    el.moduleNav.querySelectorAll("button").forEach(function (b) {
      b.classList.toggle("active", view ? b.getAttribute("data-view") === view.key : b.getAttribute("data-module") === STATE.activeModule);
    });
    if (view) {
      if (window[view.api]) window[view.api].render(document.getElementById(view.root));
      if (location.hash !== view.hash) history.replaceState(null, "", view.hash);
      window.scrollTo(0, 0);
    } else if (location.hash) {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  function viewForHash() {
    var v = VIEWS.filter(function (x) { return x.hash === location.hash; })[0];
    return v ? v.key : null;
  }

  function setActiveModule(key) {
    if (activeView) setView(null);
    STATE.activeModule = key;
    saveState();
    var buttons = el.moduleNav.querySelectorAll("button[data-module]");
    buttons.forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-module") === key);
    });
    renderModule(key);
    renderLegend(key);
    updateProgress();
  }

  function renderModule(key) {
    if (key === "ipcFlat") { renderIpcFlat(); return; }
    if (key === "handHygiene") { renderHandHygiene(); return; }
    renderStandardModule(key);
  }

  // ---------------------------------------------------------------------
  // Event wiring
  // ---------------------------------------------------------------------
  function wireModuleNav() {
    el.moduleNav.addEventListener("click", function (e) {
      var viewBtn = e.target.closest("button[data-view]");
      if (viewBtn) { setView(viewBtn.getAttribute("data-view")); return; }
      var btn = e.target.closest("button[data-module]");
      if (!btn) return;
      setActiveModule(btn.getAttribute("data-module"));
    });
  }

  function updateSectionCardScoped(moduleKey, sectionKey, answers, card) {
    var mod = MODULES[moduleKey];
    var section = findSection(mod, sectionKey);
    if (!section || !card) return;
    var score = sectionScore(section.items, answers);
    var badge = card.querySelector(".score-badge");
    badge.className = "score-badge badge-" + score.color;
    badge.textContent = score.color === "NA" ? "N/A" : score.pct + "%";
    card.querySelector(".section-meta").textContent =
      score.answered + " of " + score.total + " answered · " + score.yes + " met / " + score.app + " applicable";
  }

  function wireAssessmentRoot() {
    el.assessmentRoot.addEventListener("click", function (e) {
      // Hand-hygiene observation field toggle (checked first: distinct
      // data attribute from checklist seg-buttons, no cross-matching).
      var obsBtn = e.target.closest("[data-obs-item]");
      if (obsBtn) {
        var obsCard = obsBtn.closest(".patient-card");
        var obsId = obsCard ? obsCard.getAttribute("data-obs-id") : null;
        var obs = observationsFor(STATE.activeModule).filter(function (o) { return o.id === obsId; })[0];
        if (obs) {
          obs.values = obs.values || {};
          obs.values[obsBtn.getAttribute("data-obs-item")] = obsBtn.getAttribute("data-value");
          saveState();
          var obsSeg = obsBtn.closest(".seg-control");
          obsSeg.querySelectorAll(".seg-btn").forEach(function (b) {
            b.classList.toggle("active", b.getAttribute("data-value") === obsBtn.getAttribute("data-value"));
          });
          updateProgress();
        }
        return;
      }

      var segBtn = e.target.closest(".seg-btn[data-item]");
      if (segBtn) {
        var itemName = segBtn.getAttribute("data-item");
        var value = segBtn.getAttribute("data-value");
        var card = segBtn.closest(".section-card");
        var sectionKey = card ? card.getAttribute("data-section-key") : null;
        var patientCard = segBtn.closest(".patient-card");
        var patientId = patientCard ? patientCard.getAttribute("data-patient-id") : null;
        var moduleKey = STATE.activeModule;

        var answers = answersFor(moduleKey, patientId);
        if (!answers) return;
        answers[itemName] = value;
        saveState();

        var seg = segBtn.closest(".seg-control");
        seg.querySelectorAll(".seg-btn").forEach(function (b) {
          b.classList.toggle("active", b.getAttribute("data-value") === value);
        });

        if (card && sectionKey) updateSectionCardScoped(moduleKey, sectionKey, answers, card);
        updateProgress();
        return;
      }

      var removePatientBtn = e.target.closest(".btn-remove-patient");
      if (removePatientBtn) {
        var pid = removePatientBtn.getAttribute("data-patient-id");
        var moduleKeyRp = STATE.activeModule;
        STATE.bundleEntries[moduleKeyRp] = bundleEntriesFor(moduleKeyRp).filter(function (p) { return p.id !== pid; });
        saveState();
        renderModule(moduleKeyRp);
        return;
      }

      var addPatientBtn = e.target.closest("#addPatientBtn");
      if (addPatientBtn) {
        bundleEntriesFor(STATE.activeModule).push({
          id: "p" + Date.now() + Math.floor(Math.random() * 1000),
          mrn: "", room: "", answers: {}, remarks: {},
        });
        saveState();
        renderModule(STATE.activeModule);
        return;
      }

      var removeObsBtn = e.target.closest(".btn-remove-observation");
      if (removeObsBtn) {
        var oid = removeObsBtn.getAttribute("data-obs-id");
        var moduleKeyRo = STATE.activeModule;
        STATE.observations[moduleKeyRo] = observationsFor(moduleKeyRo).filter(function (o) { return o.id !== oid; });
        saveState();
        renderModule(moduleKeyRo);
        return;
      }

      var addObsBtn = e.target.closest("#addObservationBtn");
      if (addObsBtn) {
        observationsFor(STATE.activeModule).push({
          id: "o" + Date.now() + Math.floor(Math.random() * 1000),
          values: {},
        });
        saveState();
        renderModule(STATE.activeModule);
        return;
      }

      var subnavBtn = e.target.closest(".subnav-btn");
      if (subnavBtn) {
        STATE.ipcFlatPart = subnavBtn.getAttribute("data-part");
        saveState();
        renderIpcFlat();
        return;
      }
    });

    el.assessmentRoot.addEventListener("input", function (e) {
      var target = e.target;
      if (target.matches(".remark-field")) {
        var card = target.closest(".section-card");
        var patientCard = target.closest(".patient-card");
        var patientId = patientCard ? patientCard.getAttribute("data-patient-id") : null;
        var moduleKey = STATE.activeModule;
        var remarks = remarksFor(moduleKey, patientId);
        if (remarks) {
          remarks[target.getAttribute("data-remark")] = target.value;
          saveState();
        }
        return;
      }
      if (target.matches("[data-header-field]")) {
        if (target.value === ADD_VALUE) return;
        headerFor(STATE.activeModule)[target.getAttribute("data-header-field")] = target.value;
        saveState();
        return;
      }
      if (target.matches("[data-patient-field]")) {
        var pid2 = target.getAttribute("data-patient-id");
        var p2 = findBundleEntry(STATE.activeModule, pid2);
        if (p2) {
          p2[target.getAttribute("data-patient-field")] = target.value;
          saveState();
        }
        return;
      }
    });

    el.assessmentRoot.addEventListener("change", function (e) {
      if (e.target.matches("[data-header-field]")) {
        if (e.target.value === ADD_VALUE) { openAddChoice(e.target); return; }
        headerFor(STATE.activeModule)[e.target.getAttribute("data-header-field")] = e.target.value;
        saveState();
        // Re-draw so the "Remove from the list" link follows the selection.
        if (e.target.tagName === "SELECT") renderModule(STATE.activeModule);
      }
    });

    el.assessmentRoot.addEventListener("keydown", function (e) {
      var input = e.target.closest && e.target.closest("[data-add-input]");
      if (!input) return;
      if (e.key === "Enter") { e.preventDefault(); saveAddChoice(input.getAttribute("data-add-input")); }
      if (e.key === "Escape") { e.preventDefault(); renderModule(STATE.activeModule); }
    });
  }

  function openAddChoice(select) {
    var name = select.getAttribute("data-header-field");
    // Put the select back on what was saved until a new name is actually added.
    select.value = headerFor(STATE.activeModule)[name] || "";
    var box = el.assessmentRoot.querySelector('[data-add-for="' + name + '"]');
    if (!box) return;
    box.hidden = false;
    var input = box.querySelector("[data-add-input]");
    input.value = "";
    input.focus();
  }

  function saveAddChoice(fieldName) {
    var field = findHeaderField(STATE.activeModule, fieldName);
    var input = el.assessmentRoot.querySelector('[data-add-input="' + fieldName + '"]');
    if (!field || !input) return;
    var name = input.value.replace(/\s+/g, " ").trim();
    if (!name) { input.focus(); return; }
    // Typing a name that is already on the list just selects it.
    var lower = name.toLowerCase();
    var builtIn = (field.choices || []).filter(function (c) { return c.label.toLowerCase() === lower || c.value.toLowerCase() === lower; })[0];
    var custom = customChoices(field.list);
    var existing = custom.filter(function (n) { return n.toLowerCase() === lower; })[0];
    var value = builtIn ? builtIn.value : existing || name;
    if (!builtIn && !existing) setCustomChoices(field.list, custom.concat([name]));
    headerFor(STATE.activeModule)[fieldName] = value;
    saveState();
    renderModule(STATE.activeModule);
  }

  function removeAddChoice(fieldName) {
    var field = findHeaderField(STATE.activeModule, fieldName);
    if (!field) return;
    var current = headerFor(STATE.activeModule)[fieldName];
    if (!window.confirm("Remove \u201c" + current + "\u201d from the " + listWords(field.list).noun +
        " list on this phone?\n\nAudits already saved keep the name. You can add it again any time.")) return;
    setCustomChoices(field.list, customChoices(field.list).filter(function (n) { return n !== current; }));
    renderModule(STATE.activeModule);
  }

  function wireAddChoice() {
    el.assessmentRoot.addEventListener("click", function (e) {
      var save = e.target.closest("[data-add-save]");
      if (save) { saveAddChoice(save.getAttribute("data-add-save")); return; }
      if (e.target.closest("[data-add-cancel]")) { renderModule(STATE.activeModule); return; }
      var remove = e.target.closest("[data-add-remove]");
      if (remove) removeAddChoice(remove.getAttribute("data-add-remove"));
    });
  }

  function wireResetButtons() {
    el.resetModuleBtn.addEventListener("click", function () {
      var key = STATE.activeModule;
      if (!confirm("Reset all answers for the " + MODULES[key].title + " module? This cannot be undone.")) return;
      STATE.answers[key] = {};
      STATE.remarks[key] = {};
      STATE.headers[key] = {};
      STATE.bundleEntries[key] = [];
      STATE.observations[key] = [];
      saveState();
      setActiveModule(key);
    });

    el.resetAllBtn.addEventListener("click", function () {
      if (!confirm("Reset ALL data — hospital info, assessors, and every module? This cannot be undone.")) return;
      STATE = emptyState();
      saveState();
      refreshHospitalInfoInputs();
      renderAssessors();
      renderModuleNav();
      setActiveModule(STATE.activeModule);
    });
  }

  // ---------------------------------------------------------------------
  // Export helpers
  // ---------------------------------------------------------------------
  function responseLabel(scaleKey, value) {
    if (!value || !scaleKey) return "";
    var found = SCALES[scaleKey].filter(function (c) { return c.value === value; })[0];
    return found ? found.label : value;
  }

  function fileBaseName() {
    var hospital = (STATE.info.hospital || "Hospital").replace(/[^a-z0-9]+/gi, "_");
    var date = STATE.info.date || new Date().toISOString().slice(0, 10);
    return hospital + "_" + date + "_CASH-IPPS-IPC";
  }

  // Excel sheet names: max 31 chars, no : \ / ? * [ ]
  function sheetName(name) {
    var clean = String(name).replace(/[:\\/?*[\]]/g, "-");
    return clean.length > 31 ? clean.slice(0, 31) : clean;
  }

  function hospitalInfoRows() {
    var rows = [["Hospital Information", ""]];
    var labels = {
      date: "Date of Assessment", hospital: "Hospital Name", region: "Region / Zone / Sub-city",
      woreda: "Woreda / District", ceoName: "CEO Name", ceoPhone: "CEO Phone", ceoEmail: "CEO Email",
      focalName: "CASH Focal Person", focalPhone: "Focal Phone", focalEmail: "Focal Email",
      totalStaff: "Total Staff", envHealth: "Environmental Health Officers", cleaners: "Cleaners", laundry: "Laundry Staff",
    };
    Object.keys(labels).forEach(function (k) { rows.push([labels[k], STATE.info[k] || ""]); });
    rows.push([""]);
    rows.push(["Assessors", "Position/Dept", "Sign"]);
    STATE.assessors.forEach(function (a) {
      if (a && (a.name || a.role || a.sign)) rows.push([a.name || "", a.role || "", a.sign || ""]);
    });
    return rows;
  }

  function auditDetailRows(moduleKey) {
    var pairs = headerPairs(moduleKey);
    if (!pairs.length) return [];
    return [["Audit details", "", ""]].concat(pairs.map(function (p) { return [p[0], p[1], ""]; }), [[""]]);
  }

  function moduleSheetRows(moduleKey, sections, title) {
    var mod = MODULES[moduleKey];
    var answers = answersFor(moduleKey);
    var remarks = remarksFor(moduleKey);
    var rows = [[title, "", ""]].concat(auditDetailRows(moduleKey), [["Section", "Item", "Response"]]);
    sections.forEach(function (s) {
      var score = sectionScore(s.items, answers);
      s.items.forEach(function (it) {
        rows.push([s.title, it.label, responseLabel(mod.scale, answers[it.name])]);
      });
      var scoreLabel = score.color === "NA" ? "N/A" : score.pct + "%";
      if (s.weight !== undefined) scoreLabel += " (weight " + s.weight + "%)";
      rows.push(["Section score", scoreLabel, score.color + " (" + score.yes + " met of " + score.app + " applicable)"]);
      if (s.remark && remarks[s.remark]) rows.push(["Remark", remarks[s.remark], ""]);
      rows.push([""]);
    });
    return rows;
  }

  function bundleSheetRows(moduleKey) {
    var mod = MODULES[moduleKey];
    var entries = bundleEntriesFor(moduleKey);
    var rows = [[mod.patientBundle.title, "", ""]].concat(auditDetailRows(moduleKey), [["Patient", "Section / Item", "Response"]]);
    entries.forEach(function (p, i) {
      var label = "Patient " + (i + 1) + " (MRN " + (p.mrn || "—") + ", Room " + (p.room || "—") + ")";
      mod.patientBundle.sections.forEach(function (s) {
        var score = sectionScore(s.items, p.answers || {});
        s.items.forEach(function (it) {
          rows.push([label, s.title + " — " + it.label, responseLabel(mod.scale, (p.answers || {})[it.name])]);
        });
        rows.push([label, "Section score", score.color === "NA" ? "N/A" : score.pct + "% (" + score.color + ")"]);
      });
      rows.push([""]);
    });
    return rows;
  }

  function observationSheetRows(moduleKey) {
    var mod = MODULES[moduleKey];
    var obs = observationsFor(moduleKey);
    var rows = [[mod.title, "", ""]].concat(auditDetailRows(moduleKey), [["#", "Field", "Response"]]);
    obs.forEach(function (o, i) {
      mod.observationFields.forEach(function (f) {
        rows.push([i + 1, f.label, responseLabel(f.list, (o.values || {})[f.name])]);
      });
      rows.push([""]);
    });
    var comp = handHygieneCompliance(obs);
    rows.push(["SUMMARY", "Compliance", comp.total === 0 ? "N/A" : comp.pct + "% (" + comp.actionsPerformed + " of " + comp.total + ")"]);
    return rows;
  }

  function summaryRows() {
    var rows = [["Module", "Section", "Score %", "Color", "Met/Yes", "Applicable"]];
    MODULE_KEYS.forEach(function (mk) {
      var mod = MODULES[mk];
      if (mod.observationFields) {
        var comp = handHygieneCompliance(observationsFor(mk));
        rows.push([mod.title, "ALL OPPORTUNITIES", comp.total === 0 ? "N/A" : comp.pct, comp.color, comp.actionsPerformed, comp.total]);
        rows.push([""]);
        return;
      }
      headerPairs(mk).forEach(function (p) {
        var f = (mod.headerFields || []).filter(function (x) { return x.label === p[0]; })[0];
        if (f && f.type === "select") rows.push([mod.title, p[0] + ": " + p[1], "", "", "", ""]);
      });
      var answers = answersFor(mk);
      (mod.sections || []).forEach(function (s) {
        var score = sectionScore(s.items, answers);
        rows.push([mod.title, s.title, score.color === "NA" ? "N/A" : score.pct, score.color, score.yes, score.app]);
      });
      if (mod.weighted) {
        var w = weightedModuleScore(mk);
        rows.push([mod.title, "WEIGHTED COMPOSITE", w.color === "NA" ? "N/A" : w.pct, w.color, "", ""]);
      } else if ((mod.sections || []).length) {
        var overall = moduleScore(mk);
        rows.push([mod.title, "OVERALL", overall.color === "NA" ? "N/A" : overall.pct, overall.color, overall.yes, overall.app]);
      }
      rows.push([""]);
    });
    return rows;
  }

  function buildWorkbook(includeItemSheets) {
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(hospitalInfoRows()), "Hospital Info");
    if (includeItemSheets) {
      MODULE_KEYS.forEach(function (mk) {
        var mod = MODULES[mk];
        if (mk === "ipcFlat") {
          var secI = mod.sections.filter(function (s) { return s.part === "I"; });
          var secII = mod.sections.filter(function (s) { return s.part === "II"; });
          XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(moduleSheetRows(mk, secI, "IPC FLAT — Section I")), sheetName("IPC FLAT Sec I"));
          XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(moduleSheetRows(mk, secII, "IPC FLAT — Section II")), sheetName("IPC FLAT Sec II"));
        } else if (mod.observationFields) {
          XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(observationSheetRows(mk)), sheetName(mod.title));
        } else if ((mod.sections || []).length) {
          XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(moduleSheetRows(mk, mod.sections, mod.title)), sheetName(mod.title));
        }
        if (mod.patientBundle && bundleEntriesFor(mk).length) {
          XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bundleSheetRows(mk)), sheetName(mod.title + " Patients"));
        }
      });
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows()), "Summary");
    return wb;
  }

  function downloadText(filename, text, mime) {
    var blob = new Blob([text], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function csvEscape(val) {
    var s = String(val === undefined || val === null ? "" : val);
    if (/[",\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  // SheetJS comes from a CDN; if it never loaded (first run offline), say so
  // instead of throwing — CSV opens in Google Sheets just as well.
  function xlsxReady() {
    if (typeof XLSX !== "undefined") return true;
    window.alert(
      "The spreadsheet library could not be loaded, so .xlsx export is unavailable.\n\n" +
      "Connect to the internet once and reload the app, or use \u201cExport to CSV\u201d \u2014 " +
      "Google Sheets imports it the same way."
    );
    return false;
  }

  function exportXlsx() {
    if (!xlsxReady()) return;
    XLSX.writeFile(buildWorkbook(true), fileBaseName() + ".xlsx");
  }

  function exportSummaryXlsx() {
    if (!xlsxReady()) return;
    XLSX.writeFile(buildWorkbook(false), fileBaseName() + "_Summary.xlsx");
  }

  function exportCsv() {
    var rows = [["Module", "Part", "Section", "Item", "Response", "Remark"]];
    MODULE_KEYS.forEach(function (mk) {
      var mod = MODULES[mk];
      if (mod.observationFields) {
        headerPairs(mk).forEach(function (p) { rows.push([mod.title, "", "Audit details", p[0], p[1], ""]); });
        observationsFor(mk).forEach(function (o, i) {
          mod.observationFields.forEach(function (f) {
            rows.push([mod.title, "", "Opportunity " + (i + 1), f.label, responseLabel(f.list, (o.values || {})[f.name]), ""]);
          });
        });
        return;
      }
      var answers = answersFor(mk);
      var remarks = remarksFor(mk);
      headerPairs(mk).forEach(function (p) { rows.push([mod.title, "", "Audit details", p[0], p[1], ""]); });
      (mod.sections || []).forEach(function (s) {
        s.items.forEach(function (it) {
          rows.push([mod.title, s.part || "", s.title, it.label, responseLabel(mod.scale, answers[it.name]), s.remark ? remarks[s.remark] || "" : ""]);
        });
      });
      if (mod.patientBundle) {
        bundleEntriesFor(mk).forEach(function (p, i) {
          var label = mod.title + " — Patient " + (i + 1) + " (MRN " + (p.mrn || "—") + ")";
          mod.patientBundle.sections.forEach(function (s) {
            s.items.forEach(function (it) {
              rows.push([label, "", s.title, it.label, responseLabel(mod.scale, (p.answers || {})[it.name]), s.remark ? (p.remarks || {})[s.remark] || "" : ""]);
            });
          });
        });
      }
    });
    var csv = rows.map(function (r) { return r.map(csvEscape).join(","); }).join("\r\n");
    downloadText(fileBaseName() + ".csv", csv, "text/csv;charset=utf-8;");
  }

  function exportJson() {
    var payload = {
      exportedAt: new Date().toISOString(),
      hospitalInfo: STATE.info,
      assessors: STATE.assessors,
      moduleScores: {},
      state: STATE,
    };
    MODULE_KEYS.forEach(function (mk) {
      var mod = MODULES[mk];
      if (mod.observationFields) payload.moduleScores[mk] = handHygieneCompliance(observationsFor(mk));
      else if (mod.weighted) payload.moduleScores[mk] = weightedModuleScore(mk);
      else payload.moduleScores[mk] = moduleScore(mk);
    });
    downloadText(fileBaseName() + ".json", JSON.stringify(payload, null, 2), "application/json");
  }


  // ---------------------------------------------------------------------
  // Sending assessments to the central dashboard
  //
  // The address and access code are typed in once per phone and kept in
  // localStorage, so neither ever appears in the published app. Anything
  // that cannot be sent right now waits in an outbox and goes as soon as
  // there is signal. Every assessment carries its own id, so a retry over
  // a bad connection can never create a duplicate.
  // ---------------------------------------------------------------------
  var LINK_KEY   = "cashIppsIpcTool.link";
  var OUTBOX_KEY = "cashIppsIpcTool.outbox";
  var DEVICE_KEY = "cashIppsIpcTool.device";

  function readStore(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (e) { return fallback; }
  }
  function writeStore(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function linkSettings() { return readStore(LINK_KEY, null); }
  function outbox()       { return readStore(OUTBOX_KEY, []); }
  function setOutbox(v)   { writeStore(OUTBOX_KEY, v); }

  function deviceName() {
    var d = readStore(DEVICE_KEY, null);
    if (!d) { d = "device-" + Math.random().toString(36).slice(2, 8); writeStore(DEVICE_KEY, d); }
    return d;
  }

  function newId() {
    return "s-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
  }

  function choiceLabel(field, value) {
    if (!value) return "";
    var hit = (field.choices || []).filter(function (c) { return c.value === value; })[0];
    return hit ? hit.label : value;
  }

  function baseInfo() {
    return {
      date: STATE.info.date || "",
      hospital: STATE.info.hospital || "",
      assessor: (STATE.assessors[0] || {}).name || ""
    };
  }

  function wrapPayload(title, answers, extra) {
    var link = linkSettings() || {};
    var payload = {
      id: newId(),
      code: link.code || "",
      title: title,
      device: deviceName(),
      collector: link.name || "",
      submittedAt: new Date().toISOString(),
      info: baseInfo(),
      answers: answers
    };
    if (extra) { for (var k in extra) { if (extra.hasOwnProperty(k)) payload.info[k] = extra[k]; } }
    return payload;
  }

  /** One assessment becomes one payload; the per-patient and per-opportunity
   *  modules become one payload each, matching how the Google Forms work. */
  function payloadsFor(moduleKey) {
    var mod = MODULES[moduleKey];
    var out = [];
    var details = {};
    headerPairs(moduleKey).forEach(function (p) { details[p[0]] = p[1]; });
    function wrap(title, answers, extra) {
      var merged = {};
      for (var k in details) { if (details.hasOwnProperty(k)) merged[k] = details[k]; }
      if (extra) { for (var j in extra) { if (extra.hasOwnProperty(j)) merged[j] = extra[j]; } }
      return wrapPayload(title, answers, merged);
    }

    if (mod.observationFields) {
      observationsFor(moduleKey).forEach(function (obs) {
        var answers = mod.observationFields.map(function (f) {
          return { label: f.label, value: choiceLabel(f, (obs.values || {})[f.name]) };
        });
        out.push(wrap(mod.title, answers));
      });
      return out;
    }

    if (mod.patientBundle) {
      bundleEntriesFor(moduleKey).forEach(function (entry) {
        var answers = [];
        (mod.patientBundle.sections || []).forEach(function (sec) {
          var scale = sec.scale || mod.scale;
          (sec.items || []).forEach(function (it) {
            answers.push({ label: it.label, value: responseLabel(scale, (entry.answers || {})[it.name]) });
          });
        });
        out.push(wrap(mod.title + " - patient", answers, { patient: entry.mrn || entry.room || "" }));
      });
    }

    if (mod.sections && mod.sections.length) {
      var answers2 = [];
      var stored = answersFor(moduleKey) || {};
      mod.sections.forEach(function (sec) {
        var scale = sec.scale || mod.scale;
        (sec.items || []).forEach(function (it) {
          answers2.push({ label: it.label, value: responseLabel(scale, stored[it.name]) });
        });
      });
      out.push(wrap(mod.title, answers2));
    }

    return out;
  }

  function setLinkStatus(text, cls) {
    var el = document.getElementById("linkStatus") || {};
    el.textContent = text;
    el.className = "link-status" + (cls ? " " + cls : "");
    lastStatus = { text: text, cls: cls || "" };
    try { window.dispatchEvent(new CustomEvent("central-status", { detail: lastStatus })); } catch (e) {}
  }
  var lastStatus = { text: "", cls: "" };

  function refreshLinkStatus() {
    var link = linkSettings();
    var waiting = outbox().length;
    if (!link || !link.url) {
      setLinkStatus("Not connected yet. Enter the address and code below.", "problem");
    } else if (waiting) {
      setLinkStatus(waiting + " form(s) waiting to be sent. They go automatically once you have signal.", "waiting");
    } else {
      setLinkStatus("Connected. Nothing waiting to be sent.", "ok");
    }
  }

  function queue(payloads) {
    var list = outbox().concat(payloads);
    setOutbox(list);
    refreshLinkStatus();
  }

  function sendOne(link, payload) {
    payload.code = link.code || "";
    if (!payload.collector) payload.collector = link.name || "";
    return fetch(link.url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    }).then(function (res) { return res.text(); });
  }

  /** Walks the outbox one at a time. Anything that fails stays put. */
  function flushOutbox(announce) {
    var link = linkSettings();
    var list = outbox();
    if (!link || !link.url || !list.length) { refreshLinkStatus(); return Promise.resolve(); }

    setLinkStatus("Sending " + list.length + " form(s)...", "waiting");

    var remaining = list.slice();
    var sentCount = 0;
    var rejected = null;
    var rejectedText = "";

    function step() {
      if (!remaining.length) return Promise.resolve();
      var payload = remaining[0];
      return sendOne(link, payload).then(function (text) {
        if (/wrong access code/i.test(text)) { rejected = "code"; return; }
        if (/^\s*error/i.test(text)) { rejected = "error"; rejectedText = text; return; }
        remaining.shift();
        sentCount++;
        setOutbox(remaining);
        return step();
      });
    }

    return step().then(function () {
      setOutbox(remaining);
      if (rejected === "code") {
        setLinkStatus("The access code was refused. Check it with your supervisor.", "problem");
      } else if (rejected === "error") {
        setLinkStatus("The central sheet could not save it (" + rejectedText.trim().slice(0, 120) + "). It stays on this phone; tell your supervisor.", "problem");
      } else if (announce && sentCount) {
        setLinkStatus("Sent " + sentCount + " form(s) to the central sheet.", "ok");
      } else {
        refreshLinkStatus();
      }
    }).catch(function () {
      setOutbox(remaining);
      setLinkStatus(remaining.length + " form(s) still waiting - no connection. They will go automatically.", "waiting");
    });
  }

  /** Checks and stores this phone's connection; true when it was saved. */
  function saveLink(url, code, name) {
    url = (url || "").trim(); code = (code || "").trim(); name = (name || "").trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(url)) {
      setLinkStatus("That address does not look right. It should end in /exec.", "problem");
      return false;
    }
    if (!code) { setLinkStatus("Enter the access code as well.", "problem"); return false; }
    if (!name) { setLinkStatus("Enter your name as well.", "problem"); return false; }
    writeStore(LINK_KEY, { url: url, code: code, name: name });
    var fields = { linkUrl: url, linkCode: code, linkName: name };
    Object.keys(fields).forEach(function (id) { var i = document.getElementById(id); if (i) i.value = fields[id]; });
    setLinkStatus("Saved. This phone can now send.", "ok");
    flushOutbox(true);
    return true;
  }

  function wireDashboardLink() {
    var setup    = document.getElementById("linkSetup");
    var urlInput = document.getElementById("linkUrl");
    var codeIn   = document.getElementById("linkCode");
    var nameIn   = document.getElementById("linkName");
    var saveBtn  = document.getElementById("linkSaveBtn");
    var sendBtn  = document.getElementById("sendBtn");
    var retryBtn = document.getElementById("retryBtn");
    var editBtn  = document.getElementById("linkEditBtn");
    if (!setup || !sendBtn) return;

    var link = linkSettings();
    if (link) { urlInput.value = link.url || ""; codeIn.value = link.code || ""; if (nameIn) nameIn.value = link.name || ""; }
    else { setup.classList.add("open"); }

    if (editBtn) editBtn.addEventListener("click", function () { setup.classList.toggle("open"); });

    saveBtn.addEventListener("click", function () {
      if (saveLink(urlInput.value, codeIn.value, nameIn ? nameIn.value : "")) setup.classList.remove("open");
    });

    sendBtn.addEventListener("click", function () {
      var moduleKey = STATE.activeModule;
      var payloads = payloadsFor(moduleKey);
      if (!payloads.length) {
        setLinkStatus("Nothing to send in this module yet.", "problem");
        return;
      }
      if (!linkSettings()) {
        queue(payloads);
        setup.classList.add("open");
        setLinkStatus("Saved on this phone. Enter the address and code to send it.", "waiting");
        return;
      }
      queue(payloads);
      flushOutbox(true);
    });

    retryBtn.addEventListener("click", function () { flushOutbox(true); });

    window.addEventListener("online", function () { flushOutbox(false); });
    refreshLinkStatus();
    flushOutbox(false);
  }

  function wireExportButtons() {
    var xlsxBtn = document.getElementById("exportXlsxBtn");
    var csvBtn = document.getElementById("exportCsvBtn");
    var jsonBtn = document.getElementById("exportJsonBtn");
    var summaryBtn = document.getElementById("exportSummaryBtn");
    var printBtn = document.getElementById("printBtn");
    if (xlsxBtn) xlsxBtn.addEventListener("click", exportXlsx);
    if (csvBtn) csvBtn.addEventListener("click", exportCsv);
    if (jsonBtn) jsonBtn.addEventListener("click", exportJson);
    if (summaryBtn) summaryBtn.addEventListener("click", exportSummaryXlsx);
    if (printBtn) printBtn.addEventListener("click", function () { window.print(); });
    wireDashboardLink();
  }

  // ---------------------------------------------------------------------
  // Init
  // ---------------------------------------------------------------------
  function init() {
    cacheEls();
    initHospitalInfo();
    renderAssessors();
    renderModuleNav();
    wireModuleNav();
    wireAssessmentRoot();
    wireAddChoice();
    wireResetButtons();
    wireExportButtons();
    setActiveModule(STATE.activeModule || "cash");
    if (viewForHash()) setView(viewForHash());
    window.addEventListener("hashchange", function () { setView(viewForHash()); });
  }

  // Read-only access for the dashboards (dashboards.js). Set before init so a
  // dashboard opened straight from its address already finds it.
  window.__assessmentApp = {
    getState: function () { return STATE; },
    moduleKeys: MODULE_KEYS.slice(),
    sectionScore: sectionScore,
    moduleScore: moduleScore,
    weightedModuleScore: weightedModuleScore,
    handHygieneCompliance: handHygieneCompliance,
    answersFor: answersFor,
    observationsFor: observationsFor,
    bundleEntriesFor: bundleEntriesFor,
    /** The OPD / ward (and other pick-list details) chosen for a module, for the dashboard. */
    unitAudited: function (key) {
      var mod = MODULES[key] || {};
      return headerPairs(key).filter(function (p) {
        return (mod.headerFields || []).some(function (f) { return f.type === "select" && f.label === p[0]; });
      }).map(function (p) { return p[1]; }).join(", ");
    },
    openModule: function (key) { setActiveModule(key); renderModuleNav(); window.scrollTo(0, 0); },
    // Sending to the central sheet, shared with the Health Literacy tab.
    central: {
      link: function () { var l = linkSettings(); return l ? { url: l.url, name: l.name || "" } : null; },
      waiting: function () { return outbox().length; },
      status: function () { return lastStatus; },
      save: saveLink,
      flush: function () { return flushOutbox(true); },
      /** Queues one record (stable id, so a resend replaces its row) and tries to send. */
      send: function (id, title, answers, info) {
        var p = wrapPayload(title, answers, info);
        p.id = id;
        setOutbox(outbox().filter(function (x) { return x.id !== id; }));
        queue([p]);
        return flushOutbox(true);
      },
    },
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
