// Health Literacy — the EKGH Health Literacy Assessment Toolkit (v1.0 draft,
// 30 November 2026) inside the app.
//
// The five tools are filled in here as forms and scored with the toolkit's
// own rules. Every form is one record (one patient, one consultation or one
// team assessment), kept on this device under its own storage key, apart
// from the facility assessment modules and their exports. Each saved record
// is also sent to the central sheet through app.js's outbox. The indicators
// card computes the toolkit's monthly indicators from the records on this
// phone, and each tool exports to CSV.

(function () {
  "use strict";

  var STORAGE_KEY = "ekghHealthLiteracy.v1";
  var DOCX_PATH = "docs/EKGH_Health_Literacy_Assessment_Toolkit.docx";

  // -------------------------------------------------------------------
  // Answer scales
  // -------------------------------------------------------------------
  var S_TB = [{ v: "2", label: "2" }, { v: "1", label: "1" }, { v: "0", label: "0" }];
  var S_TB_NA = S_TB.concat([{ v: "NA", label: "N/A" }]);
  var S_YN = [{ v: "Y", label: "Yes" }, { v: "N", label: "No" }];
  var S_YNNA = S_YN.concat([{ v: "NA", label: "N/A" }]);
  var S_OHL = [{ v: "2", label: "2 Met" }, { v: "1", label: "1 Partly" }, { v: "0", label: "0 Not met" }, { v: "NA", label: "Not assessed" }];

  function freq() {
    // Q1 and Q3: how often (0 = Always … 4 = Never)
    return [
      { v: "0", label: "Always", am: "ሁልጊዜ" },
      { v: "1", label: "Often", am: "ብዙ ጊዜ" },
      { v: "2", label: "Sometimes", am: "አንዳንድ ጊዜ" },
      { v: "3", label: "Occasionally", am: "አልፎ አልፎ" },
      { v: "4", label: "Never", am: "በፍጹም" },
    ];
  }
  var S_CONF = [
    { v: "0", label: "Not at all", am: "በፍጹም" },
    { v: "1", label: "A little", am: "በጥቂቱ" },
    { v: "2", label: "Somewhat", am: "በመጠኑ" },
    { v: "3", label: "Quite a bit", am: "በበቂ ሁኔታ" },
    { v: "4", label: "Extremely", am: "በጣም" },
  ];

  var TOOL1_RESULT = ["HL-L", "HL-A", "Not screened"];

  // -------------------------------------------------------------------
  // The five tools, as written in the toolkit
  // -------------------------------------------------------------------
  var TOOLS = [
    {
      key: "screen", n: 1,
      title: "Rapid patient health literacy screen",
      am: "የጤና መረጃ ግንዛቤ ፈጣን ልየታ",
      level: "Functional", who: "Triage or admitting nurse", where: "OPD, admission, ARC intake",
      standard: "MoH HL guideline (universal precautions); ES 7191 4.1.1.2, 4.1.3.2",
      unit: "patient", idField: "mrn",
      intro: "A positive screen means the patient gets plain-language teaching and teach-back at every contact, and the result is written on the card. Under two minutes, read aloud by the nurse in the patient's language; based on the Brief Health Literacy Screen (Chew et al., 2004). The Amharic wording is a working translation: pilot it before routine use.",
      fields: [
        { name: "mrn", label: "Patient MRN" },
        { name: "date", label: "Date", type: "date" },
        { name: "servicePoint", label: "Service point", options: ["OPD", "Admission", "ARC intake", "Other"] },
        { name: "language", label: "Preferred language (የሚመርጡት ቋንቋ)", options: ["አማርኛ", "Afaan Oromoo", "English", "Other"] },
        { name: "interpreter", label: "Interpreter needed", options: ["Yes", "No"] },
        { name: "readAmharic", label: "Can you read Amharic? (አማርኛ ማንበብ ይችላሉ?)", options: ["Yes / አዎ", "A little / በጥቂቱ", "No / አልችልም"],
          hint: "If \"No\", stop here: the screen is positive." },
      ],
      parts: [
        {
          title: "Questions (read aloud)",
          items: [
            { id: "Q1", label: "How often do you have someone help you read hospital materials?", am: "የሆስፒታል የጽሑፍ መረጃዎችን ለማንበብ ምን ያህል ጊዜ የሌላ ሰው እርዳታ ያስፈልግዎታል?", scale: freq() },
            { id: "Q2", label: "How confident are you filling out medical forms by yourself?", am: "የህክምና ቅጾችን ራስዎ ለመሙላት ምን ያህል በራስዎ ይተማመናሉ?", scale: S_CONF },
            { id: "Q3", label: "How often do you have problems learning about your medical condition because of difficulty understanding written information?", am: "የተጻፈ መረጃ መረዳት ስለሚከብድዎ ስለ ጤናዎ ሁኔታ ለማወቅ ምን ያህል ጊዜ ይቸገራሉ?", scale: freq() },
          ],
        },
      ],
      footer: [{ name: "by", label: "Screened by" }],
      scoring: "Positive (limited health literacy, HL-L) when any one item scores 0, 1 or 2, or the patient cannot read Amharic. Total score (0 to 12) is recorded for monitoring only.",
      action: "When positive: write \"HL-L\" on the patient card and chart cover; teach with no more than 2 to 4 main points; use pictures or demonstration; confirm with teach-back; involve the caregiver if the patient agrees; link to the health literacy unit for chronic follow-up (ES 7191 4.6.4.5).",
    },
    {
      key: "exit", n: 2,
      title: "Patient understanding exit interview",
      am: "የታካሚ ግንዛቤ የመውጫ ቃለ መጠይቅ",
      level: "Interactive", who: "Health literacy unit or CHSD staff", where: "OPD exit, pharmacy, discharge",
      standard: "MoH HL guideline M&E (exit interviews); ES 7191 4.1.2.2, 4.1.3.1, 4.3.3.2",
      unit: "patient", idField: "mrn",
      intro: "Measures whether patients leave able to act on what they were told. Part A asks the patient to show understanding in their own words (teach-back); Part B asks about the interaction. Judge Part A answers against the chart, not against what the patient believes.",
      fields: [
        { name: "mrn", label: "Patient MRN" },
        { name: "date", label: "Date", type: "date" },
        { name: "servicePoint", label: "Service point", options: ["OPD", "Pharmacy", "Inpatient discharge", "ARC"] },
        { name: "tool1", label: "Tool 1 result", options: TOOL1_RESULT },
      ],
      parts: [
        {
          title: "Part A. Teach-back",
          hint: "2 = correct and complete, 1 = partly correct, 0 = wrong or does not know, N/A = not applicable",
          items: [
            { id: "A1", label: "In your own words, what did the health worker tell you about your illness today?", am: "በራስዎ አባባል፣ ዛሬ የጤና ባለሙያው ስለ ህመምዎ ምን ነገረዎት?", scale: S_TB },
            { id: "A2", label: "Show me or tell me how and when you will take each medicine.", am: "እያንዳንዱን መድሃኒት እንዴትና መቼ እንደሚወስዱ ይንገሩኝ ወይም ያሳዩኝ።", scale: S_TB_NA },
            { id: "A3", label: "Which side effects should you watch for, and what will you do if they happen?", am: "ምን ዓይነት የጎንዮሽ ጉዳት ሊያጋጥምዎ ይችላል፣ ቢያጋጥምዎስ ምን ያደርጋሉ?", scale: S_TB_NA },
            { id: "A4", label: "Which signs mean you must come back to the hospital before your appointment?", am: "ከቀጠሮዎ በፊት ወደ ሆስፒታል እንዲመለሱ የሚያስገድዱ ምልክቶች የትኞቹ ናቸው?", scale: S_TB },
            { id: "A5", label: "When and where is your next appointment, or which service were you referred to?", am: "ቀጣይ ቀጠሮዎ መቼና የት ነው፣ ወይም ወደ የትኛው አገልግሎት ተላኩ?", scale: S_TB_NA },
            { id: "A6", label: "What can you do at home to care for yourself or prevent this illness?", am: "ራስዎን ለመንከባከብ ወይም ይህን ህመም ለመከላከል ቤት ውስጥ ምን ማድረግ ይችላሉ?", scale: S_TB },
          ],
        },
        {
          title: "Part B. The interaction",
          items: [
            { id: "B1", label: "Did the health worker speak to you in a language you understand well?", am: "የጤና ባለሙያው በደንብ በሚገባዎ ቋንቋ አነጋገረዎት?", scale: S_YN },
            { id: "B2", label: "Were any words used that you did not understand and were not explained?", am: "ያልገባዎትና ያልተብራራልዎ ቃል ነበር?", scale: S_YN, reverse: true, hint: "Reverse item: \"No\" is the good answer." },
            { id: "B3", label: "Were you invited to ask questions?", am: "ጥያቄ እንዲጠይቁ ተጋብዘዋል?", scale: S_YN },
            { id: "B4", label: "Were you asked to repeat back or show what you were taught?", am: "የተማሩትን መልሰው እንዲናገሩ ወይም እንዲያሳዩ ተጠይቀዋል?", scale: S_YN },
            { id: "B5", label: "Were you told why each test was done and when the result will be ready?", am: "እያንዳንዱ ምርመራ ለምን እንደተደረገና ውጤቱ መቼ እንደሚደርስ ተነግሮዎታል?", scale: S_YN },
            { id: "B6", label: "Were you told the cost before treatment or tests were done?", am: "ህክምናው ወይም ምርመራው ከመደረጉ በፊት ዋጋው ተነግሮዎታል?", scale: S_YN },
            { id: "B7", label: "Were you given a choice and asked your preference about treatment?", am: "በህክምና አማራጮች ላይ የእርስዎ ምርጫ ተጠይቋል?", scale: S_YN },
          ],
        },
      ],
      footer: [{ name: "by", label: "Interviewer" }],
      scoring: "Part A score = points obtained ÷ (2 × applicable items) × 100. Part A ≥ 80% counts as \"understood\". Part B is reported item by item as the percentage of good answers.",
    },
    {
      key: "observe", n: 3,
      title: "Provider health-literate communication observation",
      am: "",
      level: "Professional communication", who: "Trained observer", where: "Any consultation",
      standard: "MoH HL guideline techniques (teach-back, plain language)",
      unit: "consultation", idField: "unit",
      intro: "Score one complete consultation against the communication techniques in the MoH National Health Literacy and Health System Literacy Guideline. Observation is announced, the provider's name is not reported upward, and feedback is given privately right after the session. Items 7 and 8 are critical: a consultation that fails either is not compliant, whatever the total.",
      fields: [
        { name: "unit", label: "Unit" },
        { name: "date", label: "Date", type: "date" },
        { name: "cadre", label: "Provider cadre", options: ["Physician", "Nurse", "Midwife", "Pharmacist", "Other"] },
        { name: "tool1", label: "Patient Tool 1 result", options: TOOL1_RESULT },
      ],
      parts: [
        {
          title: "Practice observed",
          items: [
            { id: "1", label: "Greets the patient and confirms the language the patient prefers", scale: S_YN },
            { id: "2", label: "Agrees with the patient at the start on what the visit will cover (shared agenda)", scale: S_YN },
            { id: "3", label: "Uses everyday words, or explains each medical term used", scale: S_YN },
            { id: "4", label: "Limits teaching to 2 to 4 main points, most important first", scale: S_YN },
            { id: "5", label: "Speaks slowly and checks the patient is following", scale: S_YN },
            { id: "6", label: "Uses a picture, model, demonstration or written leaflet", scale: S_YNNA },
            { id: "7", label: "Asks the patient to explain back or demonstrate the plan (teach-back), and re-teaches if the answer is wrong", scale: S_YN, critical: true },
            { id: "8", label: "Gives medicine instructions: name, dose, time, duration and main side effects", scale: S_YNNA, critical: true },
            { id: "9", label: "Asks an open question such as \"What questions do you have?\" rather than \"Any questions?\"", scale: S_YN },
            { id: "10", label: "Explains why each test or procedure is done", scale: S_YNNA },
            { id: "11", label: "Explains cost before tests or treatment", scale: S_YNNA },
            { id: "12", label: "Offers options and asks the patient's preference (shared decision-making)", scale: S_YNNA },
            { id: "13", label: "Uses an interpreter or family member when language differs, with the patient's consent", scale: S_YNNA },
            { id: "14", label: "States the next appointment, referral point and danger signs to return for", scale: S_YN },
            { id: "15", label: "Treats the patient with respect and without blame for not knowing", scale: S_YN },
          ],
        },
      ],
      footer: [
        { name: "feedback", label: "Feedback given to provider", options: ["Yes", "No"] },
        { name: "by", label: "Observer" },
      ],
      scoring: "Compliance (%) = Yes ÷ (Yes + No) × 100. Compliant consultation = items 7 and 8 met (or 8 not applicable) and overall ≥ 80%.",
    },
    {
      key: "consent", n: 4,
      title: "Surgical consent comprehension check",
      am: "የቀዶ ሕክምና ስምምነት ግንዛቤ ማረጋገጫ",
      level: "Functional and interactive", who: "Surgical ward nurse", where: "Pre-operative",
      standard: "ES 7191 4.9.4.3 (target 90%)",
      unit: "patient", idField: "mrn",
      intro: "ES 7191 4.9.4.3 requires that surgical patients understand their condition, procedure, benefits and risks, with a comprehension rate of at least 90%. The ward nurse asks these after the surgeon's consent discussion and before the form is signed. If any item scores 0, call the surgeon back to re-explain and repeat the check before signing.",
      fields: [
        { name: "mrn", label: "Patient MRN" },
        { name: "ward", label: "Ward" },
        { name: "procedure", label: "Planned procedure" },
        { name: "date", label: "Date", type: "date" },
      ],
      parts: [
        {
          title: "Questions to the patient",
          hint: "2 = correct, 1 = partly, 0 = wrong or does not know",
          items: [
            { id: "C1", label: "What is the name of your problem, in your own words?", am: "ችግርዎ ምን እንደሆነ በራስዎ አባባል ይንገሩኝ።", scale: S_TB },
            { id: "C2", label: "What operation will be done, and on which part of the body?", am: "ምን ዓይነት ቀዶ ሕክምና፣ በየትኛው የሰውነት ክፍል ይደረግልዎታል?", scale: S_TB },
            { id: "C3", label: "What do you expect the operation to do for you?", am: "ቀዶ ሕክምናው ምን ጥቅም ያስገኝልዎታል ብለው ይጠብቃሉ?", scale: S_TB },
            { id: "C4", label: "Name two risks or complications you were told about.", am: "የተነገርዎትን ሁለት ስጋቶች ወይም ተጓዳኝ ችግሮች ይጥቀሱ።", scale: S_TB },
            { id: "C5", label: "What other choices did you have instead of this operation?", am: "ከዚህ ቀዶ ሕክምና ሌላ ምን አማራጮች ነበሩዎት?", scale: S_TB },
            { id: "C6", label: "What type of anaesthesia will you receive, and what must you do before it (for example, fasting)?", am: "ምን ዓይነት ማደንዘዣ ይሰጥዎታል፣ ከዚያ በፊትስ ምን ማድረግ አለብዎት (ለምሳሌ ጾም)?", scale: S_TB },
            { id: "C7", label: "Do you know you can refuse or change your mind before the operation?", am: "ከቀዶ ሕክምናው በፊት ሀሳብዎን መቀየር ወይም እምቢ ማለት እንደሚችሉ ያውቃሉ?", scale: S_TB },
            { id: "C8", label: "Were you told the expected cost?", am: "የሚጠበቀው ወጪ ተነግሮዎታል?", scale: S_TB },
          ],
        },
      ],
      footer: [
        { name: "reexplain", label: "Re-explanation needed", options: ["Yes", "No"] },
        { name: "repeat", label: "Repeat score (%)", type: "number" },
        { name: "by", label: "Nurse" },
      ],
      scoring: "Comprehension (%) = total ÷ 16 × 100. The patient \"understood\" when the score is at least 90% (15 or 16 of 16) with no item at 0. Ward rate = patients who understood ÷ patients checked × 100, reported monthly against the 90% target.",
    },
    {
      key: "ohl", n: 5,
      title: "Organizational health literacy checklist",
      am: "",
      level: "Organizational", who: "Hospital OHL team", where: "All service points",
      standard: "MoH HL guideline Table 2 and OHL self-assessment",
      unit: "assessment", idField: "date",
      intro: "The hospital OHL team (4 to 10 members, chaired by the CEO) scores each criterion. Members first score alone, then agree a team score in a joint session; criteria where members disagreed are discussed and noted. Gaps go into a PDCA improvement plan with an owner and date. Method: O = observe, I = interview staff or patients, D = check document.",
      fields: [
        { name: "date", label: "Date of joint session", type: "date" },
        { name: "lead", label: "Team lead" },
        { name: "coordinator", label: "Coordinator" },
      ],
      parts: [
        {
          title: "Criteria by service point",
          hint: "2 = met, 1 = partly met, 0 = not met. Enter the agreed team score.",
          items: [
            ["Information desk", "Staff greet clients in the local language and give clear directions", "O"],
            ["Information desk", "Signs to main service points are in Amharic and English, with pictograms", "O"],
            ["Record office", "Staff explain the patient card and how to use it on the next visit", "O, I"],
            ["Record office", "A runner or guide escorts patients who cannot find their way", "O, I"],
            ["Record office", "Patients can see their own health information on request", "D, I"],
            ["OPD", "Providers confirm understanding with teach-back (Tool 3 compliance ≥ 80%)", "D"],
            ["OPD", "Reason for each test is explained and consent obtained", "O, I"],
            ["OPD", "Cause and prevention of the illness are explained in plain language", "O, I"],
            ["OPD", "Patients are linked to the next service (referral, chronic clinic, health literacy unit)", "D"],
            ["Laboratory", "Staff explain what sample, why, where and how long results take", "O, I"],
            ["Laboratory", "Patients needing unavailable tests are referred with written direction", "D, I"],
            ["Pharmacy", "Each medicine is explained: how, when, side effects and what to do about them", "O"],
            ["Pharmacy", "Labels or pictogram stickers are used for patients who cannot read", "O"],
            ["Inpatient", "Patients are told available services, expected length of stay and progress", "I"],
            ["Inpatient", "Infection prevention and safety information is given to patients and caregivers", "O, I"],
            ["Inpatient", "Discharge education covers medicines, follow-up and self-care (ES 7191 4.3.3.2)", "D"],
            ["Surgical ward", "Consent comprehension rate ≥ 90% (Tool 4)", "D"],
            ["Chronic follow-up", "A health literacy unit exists, led by a health literacy professional or GP (ES 7191 4.6.4.1–4.6.4.2)", "D"],
            ["Chronic follow-up", "Standard education materials (leaflets, short videos) are available and accurate (4.6.4.3, 4.6.4.7)", "O, D"],
            ["Chronic follow-up", "A phone line for patient questions is working (4.6.4.4)", "O"],
            ["Chronic follow-up", "Patient focus group discussions are used to improve materials (4.6.4.6)", "D"],
            ["ARC (Gefersa)", "Intake staff screen literacy and adapt counselling materials to the client's level", "O, D"],
            ["Management", "Prices of paid and free services are posted at pharmacy and laboratory", "O"],
            ["Management", "Waiting areas display clear service information in local language", "O"],
            ["Management", "Patient feedback and satisfaction are collected and acted on", "D"],
            ["Management", "Health education materials are reviewed for readability, local language and a clear call to action before use", "D"],
            ["Management", "Staff have received health literacy training in the last 12 months (% trained recorded)", "D"],
          ].map(function (r, i) {
            return { id: String(i + 1), sp: r[0], label: r[1], hint: r[0] + " · Method: " + r[2], scale: S_OHL };
          }),
        },
      ],
      footer: [
        { name: "trainedPct", label: "Staff trained in last 12 months (%)", type: "number", hint: "From HR records (item 27)." },
        { name: "notes", label: "Disagreements, gaps and PDCA actions (owner, date)", type: "textarea" },
      ],
      scoring: "OHL score (%) = total ÷ (2 × criteria assessed) × 100, reported overall and by service point.",
    },
  ];

  function toolByKey(k) { return TOOLS.filter(function (t) { return t.key === k; })[0]; }
  function allItems(tool) {
    var out = [];
    tool.parts.forEach(function (p) { out = out.concat(p.items); });
    return out;
  }

  // -------------------------------------------------------------------
  // Scoring — one function per tool, each returning
  // { complete, color, badge, lines: [text], csv: {column: value} }
  // -------------------------------------------------------------------
  function pct(a, b) { return b > 0 ? Math.round((a / b) * 1000) / 10 : null; }

  function scoreScreen(r) {
    var a = r.answers, h = r.header;
    var cannotRead = /^No/.test(h.readAmharic || "");
    var items = ["Q1", "Q2", "Q3"];
    var answered = items.filter(function (k) { return a[k] !== undefined; });
    var total = answered.reduce(function (s, k) { return s + Number(a[k]); }, 0);
    var anyLow = answered.some(function (k) { return Number(a[k]) <= 2; });
    var complete = cannotRead || answered.length === 3;
    var positive = cannotRead || anyLow;
    var result = !complete ? (positive ? "HL-L" : "") : positive ? "HL-L" : "HL-A";
    var lines = [];
    if (cannotRead) lines.push("Cannot read Amharic: positive without the questions.");
    if (answered.length) lines.push("Total score " + total + " of " + answered.length * 4 + " (monitoring only).");
    if (!complete && !positive) lines.push("Answer all three questions to finish the screen.");
    return {
      complete: complete || positive,
      result: result,
      color: result === "HL-L" ? "YELLOW" : result === "HL-A" ? "GREEN" : "NA",
      badge: result === "HL-L" ? "HL-L · limited" : result === "HL-A" ? "HL-A · adequate" : "Not finished",
      lines: lines,
      csv: { Result: result, "Total (0-12)": answered.length === 3 ? total : "" },
    };
  }

  function scoreExit(r) {
    var a = r.answers;
    var tool = toolByKey("exit");
    var aItems = tool.parts[0].items, bItems = tool.parts[1].items;
    var pts = 0, app = 0, aAnswered = 0;
    aItems.forEach(function (it) {
      var v = a[it.id];
      if (v === undefined) return;
      aAnswered++;
      if (v === "NA") return;
      app++; pts += Number(v);
    });
    var aPct = pct(pts, 2 * app);
    var good = 0, bAnswered = 0;
    bItems.forEach(function (it) {
      var v = a[it.id];
      if (v === undefined) return;
      bAnswered++;
      if ((v === "Y") !== !!it.reverse) good++;
    });
    var complete = aAnswered === aItems.length;
    var understood = complete && aPct !== null && aPct >= 80;
    var lines = [
      "Part A: " + pts + " of " + 2 * app + " points" + (aPct !== null ? " = " + aPct + "%" : "") + (complete ? "" : " (" + aAnswered + " of " + aItems.length + " answered)"),
      "Part B: " + good + " of " + bAnswered + " good answers",
    ];
    return {
      complete: complete,
      understood: understood,
      aPct: aPct,
      color: !complete ? "NA" : understood ? "GREEN" : "RED",
      badge: !complete ? (aPct !== null ? aPct + "% so far" : "Not finished") : (understood ? "Understood · " : "Not understood · ") + aPct + "%",
      lines: lines,
      csv: { "Part A %": aPct === null ? "" : aPct, Understood: complete ? (understood ? "Yes" : "No") : "", "Part B good": good + "/" + bAnswered },
    };
  }

  function scoreObserve(r) {
    var a = r.answers;
    var items = allItems(toolByKey("observe"));
    var yes = 0, no = 0, answered = 0;
    items.forEach(function (it) {
      var v = a[it.id];
      if (v === undefined) return;
      answered++;
      if (v === "Y") yes++; else if (v === "N") no++;
    });
    var p = pct(yes, yes + no);
    var complete = answered === items.length;
    var criticalOk = a["7"] === "Y" && (a["8"] === "Y" || a["8"] === "NA");
    var criticalFail = a["7"] === "N" || a["8"] === "N";
    var compliant = complete && criticalOk && p !== null && p >= 80;
    var lines = ["Compliance: " + yes + " Yes of " + (yes + no) + (p !== null ? " = " + p + "%" : "") + (complete ? "" : " (" + answered + " of " + items.length + " answered)")];
    if (criticalFail) lines.push("A critical item (7 or 8) was not met: not compliant, whatever the total.");
    return {
      complete: complete,
      compliant: compliant,
      color: criticalFail ? "RED" : !complete ? "NA" : compliant ? "GREEN" : "RED",
      badge: criticalFail ? "Not compliant" : !complete ? (p !== null ? p + "% so far" : "Not finished") : (compliant ? "Compliant · " : "Not compliant · ") + p + "%",
      lines: lines,
      csv: { "Compliance %": p === null ? "" : p, Compliant: complete || criticalFail ? (compliant ? "Yes" : "No") : "" },
    };
  }

  function scoreConsent(r) {
    var a = r.answers;
    var items = allItems(toolByKey("consent"));
    var total = 0, answered = 0, zeros = [];
    items.forEach(function (it) {
      var v = a[it.id];
      if (v === undefined) return;
      answered++; total += Number(v);
      if (v === "0") zeros.push(it.id);
    });
    var p = pct(total, 16);
    var complete = answered === items.length;
    var understood = complete && p >= 90 && zeros.length === 0;
    var lines = [total + " of 16 = " + (p === null ? 0 : p) + "%" + (complete ? "" : " (" + answered + " of 8 answered)")];
    if (zeros.length) lines.push("Scored 0: " + zeros.join(", ") + ". Call the surgeon back to re-explain, then repeat the check before signing.");
    return {
      complete: complete,
      understood: understood,
      color: !complete ? "NA" : understood ? "GREEN" : "RED",
      badge: !complete ? "Not finished" : (understood ? "Understood · " : "Not yet understood · ") + p + "%",
      lines: lines,
      csv: { "Score /16": complete ? total : "", "Comprehension %": complete ? p : "", Understood: complete ? (understood ? "Yes" : "No") : "" },
    };
  }

  function scoreOhl(r) {
    var a = r.answers;
    var items = allItems(toolByKey("ohl"));
    var total = 0, assessed = 0, answered = 0, bySp = {}, order = [];
    items.forEach(function (it) {
      if (!bySp[it.sp]) { bySp[it.sp] = { pts: 0, n: 0 }; order.push(it.sp); }
      var v = a[it.id];
      if (v === undefined) return;
      answered++;
      if (v === "NA") return;
      assessed++; total += Number(v);
      bySp[it.sp].n++; bySp[it.sp].pts += Number(v);
    });
    var p = pct(total, 2 * assessed);
    var complete = answered === items.length;
    var spRows = order.map(function (sp) { return { sp: sp, pct: pct(bySp[sp].pts, 2 * bySp[sp].n), n: bySp[sp].n }; });
    return {
      complete: complete,
      pct: p,
      bySp: spRows,
      color: colorFor(p),
      badge: p === null ? "Not scored" : p + "%",
      lines: [total + " of " + 2 * assessed + " points across " + assessed + " criteria assessed" + (complete ? "" : " (" + answered + " of " + items.length + " answered)")],
      csv: { "OHL %": p === null ? "" : p, "Criteria assessed": assessed },
    };
  }

  var SCORERS = { screen: scoreScreen, exit: scoreExit, observe: scoreObserve, consent: scoreConsent, ohl: scoreOhl };
  function scoreOf(r) { return SCORERS[r.tool](r); }

  function colorFor(p, target) {
    if (p == null) return "NA";
    if (target) return p >= target ? "GREEN" : p >= target - 10 ? "YELLOW" : "RED";
    return p === 100 ? "GREEN" : p > 50 ? "YELLOW" : "RED";
  }

  // -------------------------------------------------------------------
  // Storage — this device only
  // -------------------------------------------------------------------
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (s && Array.isArray(s.records)) { s.denominators = s.denominators || {}; return s; }
    } catch (e) { /* fall through */ }
    return { records: [], denominators: {} };
  }
  var STORE = load();
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(STORE)); } catch (e) { alert("Could not save on this device: " + e.message); }
  }

  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function recordDate(r) { return r.header.date || (r.created || "").slice(0, 10); }
  function recordsOf(toolKey, month) {
    return STORE.records.filter(function (r) {
      return r.tool === toolKey && (!month || recordDate(r).slice(0, 7) === month);
    });
  }

  // -------------------------------------------------------------------
  // HTML helpers
  // -------------------------------------------------------------------
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function badge(color, text) { return '<span class="score-badge badge-' + color + '">' + esc(text) + "</span>"; }
  function pctText(p) { return p == null ? "N/A" : p + "%"; }

  function fieldHtml(f, value) {
    var hint = f.hint ? '<span class="item-hint">' + esc(f.hint) + "</span>" : "";
    if (f.options) {
      return (
        '<div class="hl-field hl-field-wide"><span class="hl-field-label">' + esc(f.label) + "</span>" +
        '<div class="seg-control">' +
        f.options.map(function (o) {
          return '<button type="button" class="seg-btn' + (value === o ? " active" : "") + '" data-hl-field="' + esc(f.name) + '" data-value="' + esc(o) + '">' + esc(o) + "</button>";
        }).join("") +
        "</div>" + hint + "</div>"
      );
    }
    if (f.type === "textarea") {
      return '<label class="hl-field hl-field-wide">' + esc(f.label) + '<textarea data-hl-input="' + esc(f.name) + '" rows="3">' + esc(value) + "</textarea>" + hint + "</label>";
    }
    return (
      '<label class="hl-field">' + esc(f.label) +
      '<input type="' + (f.type || "text") + '" data-hl-input="' + esc(f.name) + '" value="' + esc(value) + '"' +
      (f.type === "number" ? ' inputmode="decimal" min="0" max="100"' : "") + " />" + hint + "</label>"
    );
  }

  function itemHtml(it, value) {
    var tags = (it.critical ? '<span class="hl-critical">Critical</span> ' : "");
    var am = it.am ? '<span class="hl-am" lang="am">' + esc(it.am) + "</span>" : "";
    var hint = it.hint ? '<span class="item-hint">' + esc(it.hint) + "</span>" : "";
    var wideScale = it.scale.some(function (o) { return o.am; });
    return (
      '<div class="item-row hl-item' + (wideScale ? " hl-item-wide" : "") + '">' +
        '<div class="item-text"><span class="item-label"><strong>' + esc(it.id) + ".</strong> " + tags + esc(it.label) + "</span>" + am + hint + "</div>" +
        '<div class="seg-control">' +
        it.scale.map(function (o) {
          return (
            '<button type="button" class="seg-btn' + (value === o.v ? " active" : "") + '" data-hl-item="' + esc(it.id) + '" data-value="' + esc(o.v) + '">' +
            esc(o.label) + (o.am ? '<span class="hl-seg-am" lang="am">' + esc(o.am) + "</span>" : "") +
            (o.am ? '<span class="hl-seg-pts">' + esc(o.v) + "</span>" : "") +
            "</button>"
          );
        }).join("") +
        "</div>" +
      "</div>"
    );
  }

  // -------------------------------------------------------------------
  // Sending to the central sheet (through app.js, same outbox and access
  // code as the assessment modules). Each record keeps its id, so sending
  // an edited record again replaces its row instead of adding one.
  // -------------------------------------------------------------------
  function central() { return window.__assessmentApp && window.__assessmentApp.central; }

  function optionLabel(it, v) {
    var o = it.scale.filter(function (x) { return x.v === v; })[0];
    if (!o) return "";
    return o.am ? o.label + " (" + o.v + ")" : o.label;
  }

  function sendRecord(r) {
    var api = central();
    if (!api) return;
    var tool = toolByKey(r.tool), s = scoreOf(r), answers = [];
    tool.fields.concat(tool.footer).forEach(function (f) { answers.push({ label: f.label, value: r.header[f.name] || "" }); });
    allItems(tool).forEach(function (it) {
      answers.push({ label: it.id + ". " + (it.sp ? "[" + it.sp + "] " : "") + it.label, value: optionLabel(it, r.answers[it.id]) });
    });
    answers.push({ label: "Result", value: s.badge });
    Object.keys(s.csv).forEach(function (k) { answers.push({ label: k === "Result" ? "Result code" : "Result: " + k, value: s.csv[k] }); });
    api.send(r.id, "HL Tool " + tool.n + " - " + tool.title, answers, {
      date: recordDate(r),
      assessor: r.header.by || "",
    });
  }

  function centralHtml() {
    var api = central();
    if (!api) return "";
    var link = api.link();
    var st = api.status();
    var waiting = api.waiting();
    var statusText = st.text || (link ? (waiting ? waiting + " waiting to be sent." : "Connected. Nothing waiting to be sent.") : "Not connected yet.");
    var form =
      '<div class="hl-link-form"' + (link ? " hidden" : "") + " data-hl-link-form>" +
        '<p class="hint">Your supervisor gives you the address and code once. Type your own name so the centre knows who sent each form.</p>' +
        '<div class="hl-fields">' +
          '<label class="hl-field hl-field-wide">Central sheet address<input type="url" data-hl-link="url" placeholder="https://script.google.com/macros/s/..../exec" value="' + esc(link ? link.url : "") + '" /></label>' +
          '<label class="hl-field">Access code<input type="text" data-hl-link="code" /></label>' +
          '<label class="hl-field">Your name<input type="text" data-hl-link="name" autocomplete="name" value="' + esc(link ? link.name : "") + '" /></label>' +
        "</div>" +
        '<div class="hl-tool-actions"><button type="button" class="btn primary" data-hl-link-save>Save connection</button></div>' +
      "</div>";
    return (
      '<section class="card" data-hl-central>' +
        '<header class="card-head"><h2>Central sheet</h2>' +
        '<span class="hint">' + (link && link.name ? "Sending as " + esc(link.name) : "Each saved form is also sent to the centre") + "</span></header>" +
        '<p class="link-status ' + esc(st.cls || (link ? (waiting ? "waiting" : "ok") : "problem")) + '" data-hl-central-status>' + esc(statusText) + "</p>" +
        '<p class="dash-note">Forms stay on this phone too. With no signal they wait and go on their own when signal comes back.</p>' +
        form +
        (link ? '<div class="hl-tool-actions"><button type="button" class="btn" data-hl-flush>Send waiting now</button>' +
          '<button type="button" class="btn-link" data-hl-link-edit>Change address, code or name</button></div>' : "") +
      "</section>"
    );
  }

  // -------------------------------------------------------------------
  // Home view
  // -------------------------------------------------------------------
  var ui = { screen: "home", month: today().slice(0, 7), draft: null };

  function indicatorsHtml() {
    var m = ui.month;
    var screens = recordsOf("screen", m).map(scoreOf).filter(function (s) { return s.complete; });
    var hlL = screens.filter(function (s) { return s.result === "HL-L"; }).length;
    var denom = Number(STORE.denominators[m]) || 0;

    var exits = recordsOf("exit", m).map(scoreOf).filter(function (s) { return s.complete; });
    var understood = exits.filter(function (s) { return s.understood; }).length;

    var obs = recordsOf("observe", m).map(scoreOf).filter(function (s) { return s.complete || s.color === "RED"; });
    var compliant = obs.filter(function (s) { return s.compliant; }).length;

    var cons = recordsOf("consent", m).map(scoreOf).filter(function (s) { return s.complete; });
    var consOk = cons.filter(function (s) { return s.understood; }).length;

    // Latest OHL assessment on or before the end of the chosen month.
    var ohl = STORE.records.filter(function (r) { return r.tool === "ohl" && recordDate(r).slice(0, 7) <= m; })
      .sort(function (a, b) { return recordDate(b).localeCompare(recordDate(a)); })[0];
    var ohlS = ohl ? scoreOf(ohl) : null;

    function kpi(value, label, color, sub) {
      return '<div class="kpi kpi-' + color + '"><span class="kpi-value">' + esc(value) + '</span><span class="kpi-label">' + esc(label) + "</span>" +
        (sub ? '<span class="kpi-label hl-kpi-sub">' + esc(sub) + "</span>" : "") + "</div>";
    }
    var screenedPct = denom ? pct(screens.length, denom) : null;
    var uPct = pct(understood, exits.length);
    var cPct = pct(compliant, obs.length);
    var kPct = pct(consOk, cons.length);

    // Part B item by item, as the toolkit asks.
    var bItems = toolByKey("exit").parts[1].items;
    var bRecs = recordsOf("exit", m);
    var bRows = bItems.map(function (it) {
      var n = 0, good = 0;
      bRecs.forEach(function (r) {
        var v = r.answers[it.id];
        if (v === undefined) return;
        n++; if ((v === "Y") !== !!it.reverse) good++;
      });
      return "<tr><td>" + esc(it.id + ". " + it.label) + "</td><td>" + good + "/" + n + "</td><td>" + pctText(pct(good, n)) + "</td></tr>";
    }).join("");

    var spRows = ohlS ? ohlS.bySp.map(function (x) {
      return "<tr><td>" + esc(x.sp) + "</td><td>" + x.n + "</td><td>" + badge(colorFor(x.pct), pctText(x.pct)) + "</td></tr>";
    }).join("") : "";

    return (
      '<section class="card">' +
        '<header class="card-head"><h2>Indicators</h2>' +
        '<label class="hl-month">Month<input type="month" data-hl-month value="' + esc(m) + '" /></label></header>' +
        '<div class="kpi-row">' +
          kpi(screens.length + (denom ? " · " + pctText(screenedPct) : ""), "Patients screened (Tool 1)", denom ? colorFor(screenedPct) : "NA", denom ? "of " + denom + " new OPD and admitted" : "Enter new patients below for the %") +
          kpi(screens.length ? pctText(pct(hlL, screens.length)) : "N/A", "Limited health literacy (HL-L)", "NA", hlL + " of " + screens.length + " · monitoring only") +
          kpi(pctText(uPct), "Understood their care plan (Tool 2)", "NA", understood + " of " + exits.length + " · target set after baseline") +
          kpi(pctText(cPct), "Provider teach-back compliance (Tool 3)", colorFor(cPct, 80), compliant + " of " + obs.length + " · target ≥ 80%") +
          kpi(pctText(kPct), "Surgical consent comprehension (Tool 4)", colorFor(kPct, 90), consOk + " of " + cons.length + " · target ≥ 90%") +
          kpi(ohlS ? pctText(ohlS.pct) : "N/A", "Organizational HL score (Tool 5)", ohlS ? colorFor(ohlS.pct) : "NA", ohl ? "Assessed " + recordDate(ohl) + " · every 6 months" : "No team assessment yet") +
          (ohl && ohl.header.trainedPct ? kpi(ohl.header.trainedPct + "%", "Staff trained in health literacy", "NA", "From HR records · quarterly") : "") +
        "</div>" +
        '<label class="hl-denom">New OPD and admitted patients in ' + esc(m) + ' (for the screening %)' +
          '<input type="number" inputmode="numeric" min="0" data-hl-denom value="' + esc(STORE.denominators[m] || "") + '" /></label>' +
        "<details class=\"hl-details\"><summary>Part B, item by item (Tool 2, " + esc(m) + ")</summary>" +
          '<div class="dash-scroll"><table class="dash-table"><thead><tr><th>Item</th><th>Good</th><th>%</th></tr></thead><tbody>' + bRows + "</tbody></table></div></details>" +
        (ohlS ? '<details class="hl-details"><summary>OHL score by service point (' + esc(recordDate(ohl)) + ")</summary>" +
          '<div class="dash-scroll"><table class="dash-table"><thead><tr><th>Service point</th><th>Assessed</th><th>Score</th></tr></thead><tbody>' + spRows + "</tbody></table></div></details>" : "") +
        '<p class="dash-note">The first round of Tools 1, 2 and 3 is the baseline; targets marked "set after baseline" are fixed from that round. These figures count the records on this phone; the central sheet holds the records from every phone.</p>' +
      "</section>"
    );
  }

  function recordRowHtml(r) {
    var s = scoreOf(r);
    var tool = toolByKey(r.tool);
    var who = r.header[tool.idField] || "";
    var label = (tool.unit === "assessment" ? "Team assessment" : who ? (tool.idField === "mrn" ? "MRN " + who : who) : "No " + (tool.idField === "mrn" ? "MRN" : tool.idField));
    return (
      '<li class="hl-rec">' +
        '<div class="hl-rec-main"><strong>' + esc(label) + '</strong><span class="mod-meta">' + esc(recordDate(r)) +
        (r.header.servicePoint ? " · " + esc(r.header.servicePoint) : "") + (r.header.ward ? " · " + esc(r.header.ward) : "") + "</span></div>" +
        badge(s.color, s.badge) +
        '<div class="hl-rec-actions"><button type="button" class="btn-link" data-hl-edit="' + esc(r.id) + '">Open</button>' +
        '<button type="button" class="btn-link hl-del" data-hl-del="' + esc(r.id) + '">Delete</button></div>' +
      "</li>"
    );
  }

  function toolCardHtml(t) {
    var recs = recordsOf(t.key, ui.month).sort(function (a, b) { return (b.updated || "").localeCompare(a.updated || ""); });
    var all = recordsOf(t.key).length;
    return (
      '<section class="card hl-tool">' +
        '<header class="card-head section-head"><h3>Tool ' + t.n + ". " + esc(t.title) +
          (t.am ? '<span class="hl-am hl-am-title" lang="am">' + esc(t.am) + "</span>" : "") + "</h3></header>" +
        '<div class="chip-row hl-chips"><span class="chip">' + esc(t.level) + '</span><span class="chip">' + esc(t.who) + '</span><span class="chip">' + esc(t.where) + "</span></div>" +
        '<p class="hl-std">' + esc(t.standard) + "</p>" +
        '<div class="hl-tool-actions">' +
          '<button type="button" class="btn primary" data-hl-new="' + t.key + '">New ' + esc(t.unit) + "</button>" +
          (all ? '<button type="button" class="btn" data-hl-csv="' + t.key + '">Export CSV (' + all + ")</button>" : "") +
        "</div>" +
        (recs.length
          ? '<details class="hl-details"' + (recs.length <= 5 ? " open" : "") + "><summary>" + recs.length + " in " + esc(ui.month) + "</summary><ul class=\"hl-recs\">" + recs.map(recordRowHtml).join("") + "</ul></details>"
          : '<p class="dash-empty">None in ' + esc(ui.month) + ".</p>") +
      "</section>"
    );
  }

  function aboutHtml() {
    return (
      '<section class="card">' +
        '<header class="card-head"><h2>About the toolkit</h2></header>' +
        '<div class="doc-body">' +
        "<p>Five short tools cover the three levels the MoH guideline uses (functional, interactive and critical) and give evidence for the patient education standards of the draft ES 7191:2025. Short tools sit at the service points; the multidimensional instrument is kept for periodic study. The selection follows Pesheva et al. (2026).</p>" +
        "<p>REALM, NVS and MART were not adopted: they depend on English medical words or a medicine label format not used in Ethiopia. For research, request the validated 10-item Amharic AAHLS from its authors rather than building a local version.</p>" +
        "<h3>Sampling and frequency</h3><ul>" +
        "<li><strong>Tool 1:</strong> all new patients; monthly count.</li>" +
        "<li><strong>Tool 2:</strong> 10 patients per service point per month, consecutive exits.</li>" +
        "<li><strong>Tool 3:</strong> 5 consultations per unit per month.</li>" +
        "<li><strong>Tool 4:</strong> all elective surgical patients.</li>" +
        "<li><strong>Tool 5:</strong> full team assessment every 6 months; staff trained from HR records quarterly.</li>" +
        "</ul><p>CHSD compiles results monthly and reports to the quality committee each quarter, in a form that can go to HMIS (DHIS2).</p>" +
        "<h3>Decisions to confirm before use</h3><ul>" +
        "<li>Amharic wording of Tools 1, 2 and 4: forward and back translation and cognitive interviews with 10 to 15 patients. None of these items has an Amharic validation yet.</li>" +
        "<li>Afaan Oromoo version, if a large share of EKGH and Gefersa clients prefer it.</li>" +
        "<li>The 80% cut-offs for Tool 2 and Tool 3 are set by this toolkit; only the 90% consent target comes from ES 7191.</li>" +
        "<li>ES 7191:2025 was a draft for public comment: check clause numbers against the final standard.</li>" +
        "<li>Owner: CHSD Desk 1 (IPPS / health promotion), or the health literacy unit once set up under ES 7191 4.6.4.</li>" +
        "<li>Document code and approval route for the forms.</li>" +
        "</ul></div>" +
        '<div class="hl-tool-actions"><a class="btn" href="' + DOCX_PATH + '" download>Download the toolkit (.docx)</a></div>' +
      "</section>"
    );
  }

  function renderHome(root) {
    root.innerHTML =
      '<section class="card docs-intro">' +
        '<header class="card-head"><h2>Health Literacy</h2>' +
        '<span class="hint">EKGH Health Literacy Assessment Toolkit · v1.0 draft</span></header>' +
        "<p>Five tools: a patient screen, a patient exit interview, a provider observation, a surgical consent check and a service-point checklist. " +
        "Fill one in per patient, consultation or team assessment; it is scored as you go and counted in the indicators below.</p>" +
      "</section>" +
      centralHtml() +
      indicatorsHtml() +
      TOOLS.map(toolCardHtml).join("") +
      aboutHtml();
  }

  // -------------------------------------------------------------------
  // Form view
  // -------------------------------------------------------------------
  function resultHtml(r) {
    var tool = toolByKey(r.tool);
    var s = scoreOf(r);
    var extra = "";
    if (tool.key === "ohl" && s.bySp) {
      extra = '<div class="dash-scroll"><table class="dash-table"><tbody>' + s.bySp.map(function (x) {
        return "<tr><td>" + esc(x.sp) + "</td><td>" + badge(colorFor(x.pct), pctText(x.pct)) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
    }
    return (
      '<header class="card-head section-head"><h3>Result</h3>' + badge(s.color, s.badge) + "</header>" +
      s.lines.map(function (l) { return '<p class="hl-line">' + esc(l) + "</p>"; }).join("") +
      (tool.key === "screen" && s.result === "HL-L" ? '<p class="hl-line hl-action">' + esc(tool.action) + "</p>" : "") +
      extra +
      '<p class="dash-note">' + esc(tool.scoring) + "</p>"
    );
  }

  function renderForm(root) {
    var r = ui.draft;
    var tool = toolByKey(r.tool);
    var cannotRead = tool.key === "screen" && /^No/.test(r.header.readAmharic || "");
    root.innerHTML =
      '<section class="card">' +
        '<div class="doc-reader-bar"><button type="button" class="btn-link" data-hl-back>← Health Literacy</button>' +
        '<button type="button" class="btn-link" data-hl-print>Print</button></div>' +
        '<header class="card-head hl-form-head"><h2>Tool ' + tool.n + ". " + esc(tool.title) + "</h2></header>" +
        (tool.am ? '<p class="hl-am hl-am-title" lang="am">' + esc(tool.am) + "</p>" : "") +
        '<p class="hl-intro">' + esc(tool.intro) + "</p>" +
        '<div class="hl-fields">' + tool.fields.map(function (f) { return fieldHtml(f, r.header[f.name]); }).join("") + "</div>" +
      "</section>" +
      tool.parts.map(function (p) {
        return (
          '<section class="card' + (cannotRead ? " hl-skipped" : "") + '">' +
            '<header class="card-head section-head"><h3>' + esc(p.title) + "</h3></header>" +
            (p.hint ? '<div class="section-meta">' + esc(p.hint) + "</div>" : "") +
            (cannotRead ? '<p class="dash-warn">The patient cannot read Amharic: stop here. The screen is positive.</p>' : "") +
            '<div class="items">' + p.items.map(function (it) { return itemHtml(it, r.answers[it.id]); }).join("") + "</div>" +
          "</section>"
        );
      }).join("") +
      '<section class="card hl-result" data-hl-result>' + resultHtml(r) + "</section>" +
      '<section class="card">' +
        '<div class="hl-fields">' + tool.footer.map(function (f) { return fieldHtml(f, r.header[f.name]); }).join("") + "</div>" +
        '<div class="hl-tool-actions hl-save-row">' +
          '<button type="button" class="btn primary" data-hl-save>Save</button>' +
          '<button type="button" class="btn" data-hl-back>Cancel</button>' +
        "</div>" +
      "</section>";
  }

  function refreshResult(root) {
    var box = root.querySelector("[data-hl-result]");
    if (box) box.innerHTML = resultHtml(ui.draft);
  }

  function newDraft(toolKey) {
    return { id: "hl" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), tool: toolKey, header: { date: today() }, answers: {} };
  }

  // -------------------------------------------------------------------
  // CSV export
  // -------------------------------------------------------------------
  function csvCell(v) {
    var s = String(v == null ? "" : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function exportCsv(toolKey) {
    var tool = toolByKey(toolKey);
    var recs = recordsOf(toolKey).sort(function (a, b) { return recordDate(a).localeCompare(recordDate(b)); });
    if (!recs.length) return;
    var fields = tool.fields.concat(tool.footer);
    var items = allItems(tool);
    var scoreCols = Object.keys(scoreOf(recs[0]).csv);
    var head = fields.map(function (f) { return f.label; })
      .concat(items.map(function (it) { return tool.key === "ohl" ? it.id + " " + it.sp : it.id; }))
      .concat(scoreCols);
    var rows = recs.map(function (r) {
      var s = scoreOf(r);
      return fields.map(function (f) { return r.header[f.name]; })
        .concat(items.map(function (it) { return r.answers[it.id]; }))
        .concat(scoreCols.map(function (c) { return s.csv[c]; }));
    });
    var text = "﻿" + [head].concat(rows).map(function (row) { return row.map(csvCell).join(","); }).join("\r\n");
    var blob = new Blob([text], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "EKGH-HL-Tool" + tool.n + "-" + tool.key + "-" + today() + ".csv";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // -------------------------------------------------------------------
  // Entry point + events
  // -------------------------------------------------------------------
  function draw(root) {
    if (ui.screen === "form" && ui.draft) renderForm(root); else renderHome(root);
  }

  function wire(root) {
    if (root.__hlWired) return;
    root.__hlWired = true;

    root.addEventListener("click", function (e) {
      var t;
      if ((t = e.target.closest("[data-hl-new]"))) {
        ui.draft = newDraft(t.getAttribute("data-hl-new"));
        ui.screen = "form"; draw(root); window.scrollTo(0, 0); return;
      }
      if ((t = e.target.closest("[data-hl-edit]"))) {
        var rec = STORE.records.filter(function (r) { return r.id === t.getAttribute("data-hl-edit"); })[0];
        if (!rec) return;
        ui.draft = JSON.parse(JSON.stringify(rec));
        ui.screen = "form"; draw(root); window.scrollTo(0, 0); return;
      }
      if ((t = e.target.closest("[data-hl-del]"))) {
        if (!confirm("Delete this record from this device? This cannot be undone.")) return;
        var id = t.getAttribute("data-hl-del");
        STORE.records = STORE.records.filter(function (r) { return r.id !== id; });
        save(); draw(root); return;
      }
      if ((t = e.target.closest("[data-hl-csv]"))) { exportCsv(t.getAttribute("data-hl-csv")); return; }
      if (e.target.closest("[data-hl-flush]")) { central().flush(); return; }
      if (e.target.closest("[data-hl-link-edit]")) {
        var lf = root.querySelector("[data-hl-link-form]");
        if (lf) lf.hidden = !lf.hidden;
        return;
      }
      if (e.target.closest("[data-hl-link-save]")) {
        var val = function (k) { var x = root.querySelector('[data-hl-link="' + k + '"]'); return x ? x.value : ""; };
        if (central().save(val("url"), val("code"), val("name"))) { var y0 = window.scrollY; draw(root); window.scrollTo(0, y0); }
        return;
      }
      if (e.target.closest("[data-hl-print]")) { window.print(); return; }
      if (e.target.closest("[data-hl-back]")) {
        ui.screen = "home"; ui.draft = null; draw(root); window.scrollTo(0, 0); return;
      }
      if (e.target.closest("[data-hl-save]")) {
        var d = ui.draft;
        d.updated = new Date().toISOString();
        d.created = d.created || d.updated;
        var i = STORE.records.map(function (r) { return r.id; }).indexOf(d.id);
        if (i >= 0) STORE.records[i] = d; else STORE.records.push(d);
        save();
        sendRecord(d);
        if (d.header.date) ui.month = d.header.date.slice(0, 7);
        ui.screen = "home"; ui.draft = null; draw(root); window.scrollTo(0, 0); return;
      }
      if ((t = e.target.closest("[data-hl-item]"))) {
        var key = t.getAttribute("data-hl-item"), val = t.getAttribute("data-value");
        if (ui.draft.answers[key] === val) delete ui.draft.answers[key]; else ui.draft.answers[key] = val;
        t.parentNode.querySelectorAll(".seg-btn").forEach(function (b) {
          b.classList.toggle("active", b.getAttribute("data-value") === ui.draft.answers[key]);
        });
        refreshResult(root); return;
      }
      if ((t = e.target.closest("[data-hl-field]"))) {
        var f = t.getAttribute("data-hl-field"), v = t.getAttribute("data-value");
        if (ui.draft.header[f] === v) delete ui.draft.header[f]; else ui.draft.header[f] = v;
        if (f === "readAmharic") { var y = window.scrollY; renderForm(root); window.scrollTo(0, y); return; }
        t.parentNode.querySelectorAll(".seg-btn").forEach(function (b) {
          b.classList.toggle("active", b.getAttribute("data-value") === ui.draft.header[f]);
        });
        refreshResult(root);
      }
    });

    root.addEventListener("input", function (e) {
      var t = e.target;
      if (t.hasAttribute("data-hl-input") && ui.draft) {
        ui.draft.header[t.getAttribute("data-hl-input")] = t.value;
        return;
      }
      if (t.hasAttribute("data-hl-denom")) {
        if (t.value) STORE.denominators[ui.month] = t.value; else delete STORE.denominators[ui.month];
        save();
      }
    });

    root.addEventListener("change", function (e) {
      var t = e.target;
      if (t.hasAttribute("data-hl-month") && t.value) { ui.month = t.value; draw(root); return; }
      if (t.hasAttribute("data-hl-denom")) { var y = window.scrollY; draw(root); window.scrollTo(0, y); }
    });
  }

  window.addEventListener("central-status", function (e) {
    var el = document.querySelector("[data-hl-central-status]");
    if (!el || !e.detail) return;
    el.textContent = e.detail.text;
    el.className = "link-status " + (e.detail.cls || "");
  });

  function render(root) {
    wire(root);
    draw(root);
  }

  window.HealthLiteracy = { render: render, tools: TOOLS, score: scoreOf, docxPath: DOCX_PATH };
})();
