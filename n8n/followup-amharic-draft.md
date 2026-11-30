# Amharic strings — draft for clinician review

**Nothing in this file is live.** The `am:` slots in the workflow are still
empty and every patient still gets English. This is a draft to put in front of
a reviewer, not a translation to paste in.

It was written by Claude, which is not a native Amharic speaker and has no
clinical training. The wording of a self-harm question, and of the message a
patient in crisis reads, has to be right in a way a machine translation cannot
be trusted to be. Treat every line below as a suggestion a reviewer either
approves, rewrites or deletes.

## Who should review it

Someone who is both:

- a native Amharic speaker, and
- a clinician on the psychiatry team who knows how these patients talk.

One person with both, or two people together. The questions matter most — a
frequency anchor that reads as "sometimes" when it was meant as "more than
half the days" quietly shifts every score the ward sees.

## How to apply it, once approved

| String | Where it goes |
| --- | --- |
| The four questions | the `am:` slot of the matching `CHECKIN` entry, **in both Code nodes** |
| Crisis reply, crisis block | `crisisBlock()` and the crisis reply in **Match patient + triage** |
| Reminders, check-in opener | the matching `text:` in **Who is due now?** |
| Everything else | the matching reply in **Match patient + triage** |
| Crisis terms | `CRISIS_AM`, in both Code nodes |

Then set a patient's `language` column to `am`. A slot left empty falls back
to English, so a half-approved translation is safe to ship — approved lines go
in, the rest wait.

The `pick()` helper only covers the four questions today. Any other string you
want translated needs the same `pick(p, en, am)` treatment around it; the
reviewer does not need to know that, but whoever types it in does.

---

## 1. Check-in questions

### Q1 — mood

> Question 1 of 4 — over the past week, how often have you felt down, low or
> hopeless?
> 0 = not at all · 1 = several days · 2 = more than half the days ·
> 3 = nearly every day

```
ጥያቄ 1 ከ4 — ባለፈው ሳምንት ውስጥ ምን ያህል ጊዜ የመንፈስ ጭንቀት፣ ሐዘን ወይም ተስፋ መቁረጥ ተሰምቶዎታል?

0 = በፍጹም አልተሰማኝም
1 = ለጥቂት ቀናት
2 = ከቀናቱ ከግማሽ በላይ
3 = ዘወትር ማለት ይቻላል

በ0፣ 1፣ 2 ወይም 3 መልሱ።
```

### Q2 — sleep

> Question 2 of 4 — over the past week, how often has your sleep been poor?

```
ጥያቄ 2 ከ4 — ባለፈው ሳምንት ውስጥ ምን ያህል ጊዜ እንቅልፍዎ አልተመቸዎትም?

0 = በፍጹም
1 = ለጥቂት ቀናት
2 = ከቀናቱ ከግማሽ በላይ
3 = ዘወትር ማለት ይቻላል

በ0፣ 1፣ 2 ወይም 3 መልሱ።
```

### Q3 — medication

> Question 3 of 4 — over the past week, how often did you take your medicine
> the way it was prescribed?
> 0 = every time · 1 = I missed some doses · 2 = I stopped taking it

```
ጥያቄ 3 ከ4 — ባለፈው ሳምንት ውስጥ መድኃኒትዎን በታዘዘልዎት መሠረት ምን ያህል ጊዜ ወስደዋል?

0 = ሁልጊዜ ወስጃለሁ
1 = አንዳንድ ጊዜ አልወሰድኩም
2 = መውሰድ አቁሜያለሁ

በ0፣ 1 ወይም 2 መልሱ።
```

### Q4 — safety

> Question 4 of 4 — in the past week, have you had thoughts of hurting
> yourself, or that you would be better off dead?
> 0 = not at all · 1 = sometimes · 2 = often

```
ጥያቄ 4 ከ4 — ባለፈው ሳምንት ውስጥ ራስዎን የመጉዳት ወይም "ብሞት ይሻለኛል" የሚል ሐሳብ መጥቶብዎታል?

0 = በፍጹም
1 = አንዳንድ ጊዜ
2 = ብዙ ጊዜ

በ0፣ 1 ወይም 2 መልሱ።
```

**Reviewer, please look hardest at this one.** It has to be direct enough that
a patient understands it is asking about suicidal thoughts, and plain enough
that it does not frighten someone who would have answered 0.

---

## 2. Crisis reply

Sent whenever crisis wording is matched, and when Q4 is answered 1 or 2. The
three placeholders are filled from the Code node config.

Opening line:

```
ይህን ስለነገሩኝ አመሰግናለሁ፣ {name}። ይህን ሁሉ ብቻዎን መሸከም የለብዎትም።
```

The crisis block itself:

```
አሁን አደጋ ላይ ከሆኑ፣ ወይም እነዚህን ሐሳቦች ተግባራዊ ሊያደርጉ ይችላሉ ብለው ከሰጉ፣ እባክዎ ወዲያውኑ እርዳታ ይጠይቁ፦

• የሆስፒታሉ ድንገተኛ / ተረኛ የአእምሮ ሕክምና፦ {EMERGENCY_PHONE}
• የአስቸኳይ ድጋፍ መስመር፦ {CRISIS_LINE}
• ወይም ወደ ቅርብ ድንገተኛ ክፍል ይሂዱ፤ እስኪደርሱ ድረስም የሚያምኑት ሰው አብሮዎት እንዲሆን ይጠይቁ።
```

Closing line — this is the one that must not overpromise:

```
ለ{clinician} አሳውቄያለሁ፤ እርሳቸውም ያገኝዎታል። እኔ ራስ-ሰር የመልእክት አገልግሎት ነኝ እንጂ ሐኪም
አይደለሁም፤ አሁን ይህን መልእክት የሚያነብ ሰው የለም።
```

And when Q4 stops the check-in early:

```
በሐቀኝነት ስለመለሱልኝ አመሰግናለሁ፣ {name}። ያ መልስ አስፈላጊ ነው፤ ስለዚህ ጥያቄዎቹን እዚህ ላይ አቆማለሁ።
```

---

## 3. Everything else

| When | Amharic draft |
| --- | --- |
| Medication reminder | `ሰላም {name} — መድኃኒትዎን የሚወስዱበት ሰዓት ደርሷል{: med_text}። ከወሰዱ በኋላ DONE ብለው ይመልሱ፤ የሚያግድዎት ነገር ካለም ይንገሩኝ። የጎንዮሽ ጉዳት ካጋጠመዎት ክሊኒኩን በ{CLINIC_PHONE} ይደውሉ።` |
| Appointment, day before | `ሰላም {name} — ነገ ({date}) በኤካ ኮተቤ ቀጠሮ እንዳለዎት ላስታውስዎት። መምጣት ካልቻሉ {CLINIC_PHONE} ደውለው ቀጠሮውን እናስተላልፋለን።` |
| Appointment, same morning | `እንደምን አደሩ {name} — የዛሬው ቀጠሮዎ በኤካ ኮተቤ ነው። እዚያ እንገናኝ።` |
| Check-in opener | `ሰላም {name} — የሳምንቱ ክትትል ጊዜ ደርሷል። አራት አጭር ጥያቄዎች ናቸው፤ መልስዎም ለ{clinician} ይደርሳል።` |
| Check-in finished | `አራቱም አልቀዋል — አመሰግናለሁ {name}። መልሶችዎ ለ{clinician} ተልከዋል። እስከ ቀጣዩ ቀጠሮዎ ድረስ የሚቀየር ነገር ካለ {CLINIC_PHONE} ይደውሉ። በዚህ ሳምንት ራስዎን ይንከባከቡ።` |
| Answer out of range | `ይህ ጥያቄ ከ0 እስከ {max} ብቻ ነው የሚቀበለው። እንደገና ይኸው፦` |
| Acknowledgement | `ተመዝግቧል — አመሰግናለሁ። እንደተለመደው እንደገና አገኝዎታለሁ።` |
| Opt-out confirmed | `ገብቶኛል — መልእክት መላክ አቆማለሁ። ሕክምናዎ እንደነበረ ይቀጥላል፤ ምንም የሚቀየር ነገር የለም። እንደገና ለመጀመር ክሊኒኩን በ{CLINIC_PHONE} ያሳውቁ።` |
| Not registered | `ይህ ቁጥር ለኤካ ኮተቤ የአእምሮ ሕክምና ክትትል አልተመዘገበም፤ ስለዚህ በዚህ በኩል ልረዳዎት አልችልም። ለመመዝገብ በሚቀጥለው ጉብኝትዎ ሐኪምዎን ያነጋግሩ። አስቸኳይ እርዳታ ከፈለጉ {EMERGENCY_PHONE} ይደውሉ።` |

---

## 4. Crisis terms

These go in `CRISIS_AM`. Matched case-insensitively as substrings, so a short
stem catches more inflections than a full sentence does.

A false positive costs one unnecessary crisis message and one page a clinician
closes in ten seconds. A false negative costs a patient in crisis getting a
chatbot reply. **Err toward the list being too broad**, and prune only the
terms that page the ward repeatedly for nothing.

| Term | Rough sense | Note |
| --- | --- | --- |
| `ራሴን ማጥፋት` | to kill myself | core |
| `ራሴን መግደል` | to kill myself | core |
| `ራሴን እገድላለሁ` | I will kill myself | core |
| `ራስን ማጥፋት` | suicide (general) | core |
| `ሕይወቴን ማጥፋት` | to end my life | core |
| `ራሴን መጉዳት` | to hurt myself | core |
| `መሞት እፈልጋለሁ` | I want to die | core |
| `ብሞት ይሻለኛል` | I'd be better off dead | core |
| `መኖር አልፈልግም` | I don't want to live | core |
| `መኖር ሰለቸኝ` | I'm tired of living | likely |
| `ተስፋ ቆርጫለሁ` | I've given up hope | broad — fires often, decide deliberately |

Reviewer: please add the phrasings patients at this ward actually use,
including indirect ones. The list in the workflow today is only the first four.

## 5. Languages other than Amharic

The `language` column takes any value; only `am` is wired up. To add Oromo,
Tigrinya or another language, extend `pick()` to a lookup rather than an
`am ? am : en` check, and add a slot per language to each `CHECKIN` entry.
Nobody has drafted those strings — do not machine-translate them either.
