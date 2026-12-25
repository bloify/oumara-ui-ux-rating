# Impeccable gate — طبقة الجودة الإلزامية (Rubric 3.0)

`impeccable` هي **الطبقة الحاكمة الإلزامية** في وضع المهارات (العميق/السريع/Super Quick) وفي مرحلة تنفيذ الإصلاحات (workers + Overall Lead) وفي **حكام الشكل العام** (`overall_look`). مش مهارة اختيارية ومش بديل عن مهارات الحكام التخصصية؛ كل حاكم مهارة وكل worker لازم يحمّلها ويطبّق أوامرها المرتبطة بمؤشراته/إصلاحاته فوق مهاراته التانية. **حاكم/حكام الشكل العام بيستخدموا `impeccable` فقط** (ممنوع مهارات تخصصية).

## 1) الإصدار والتثبيت

- **الحد الأدنى الإلزامي:** `impeccable >= 4.13.16` (stable؛ مش beta). الترخيص Apache-2.0.
- **التثبيت العالمي فقط (بدون vendoring):** المهارة مثبتة في `~/.claude/skills/impeccable` و/أو `~/.agents/skills/impeccable` (على Windows `~/.claude/skills/impeccable` ممكن يكون junction لـ `.agents`).
  - تثبيت: `npx impeccable install` — تحديث: `npx impeccable update` — **بعد موافقة المستخدم الصريحة فقط**.
  - `council.mjs doctor` بيرجّع `requiredSkills.impeccable` (`ok`, `installed`, `version`, `engine`, `minVersion`, `path`).
  - `council.mjs init` **يرفض** أي مجلس `panel: skill` أو `dual` لو impeccable مش مثبتة أو أقدم من 4.13.16؛ **`panel: image` مسموح** من غيرها (بشرط وجود كود المشروع أو `baseUrl` لحكام الشكل العام).
  - **بدون hooks تلقائية:** ممنوع تثبيت/تفعيل design hooks من نفسك. `detect` يتشغّل يدويًا كل جولة/تعديل.
  - **بدون كتابة في مشروع العميل من الحكام:** `impeccable init` / `document` بيكتبوا `PRODUCT.md`/`DESIGN.md` — الحكام read-only دايمًا؛ الإيجنت الأساسي/الـ worker يعملوهم **بس بموافقة المستخدم الصريحة**، ولو مش موجودين الحكام يعتمدوا على `brief.md` + `rubric.md`.
- **أوامر/أدوات مهمة:** `context` (سياق المشروع)، `detect` (63 قاعدة حتمية + `--json`)، `audit` (5 أبعاد /20)، `critique` (تقييمين مستقلين A/B + 10 Nielsen heuristics /40 + findings P0–P3)، `polish`, `typeset`, `layout`, `colorize`, `distill`, `clarify`, `harden`, `adapt`, `animate`, `optimize`, `onboard`, `extract`, `document`, `bolder`, `quieter`, `delight`, `overdrive`, `shape`, `live`, `generate`، وأدوات CLI: `doctor`, `hooks` (مش بنثبتها), `ignores`, `pin`, `shot`.
- **الترتيب عند التعارض:** `brief + protected + overrides بتوع المالك` > `impeccable` > باقي المهارات التخصصية. تجاوزات المالك (عدم الخصم على `prefers-reduced-motion`، والأداء خارج النطاق إلا لو أثّر على الاستخدام) **تعلو** أي finding من impeccable؛ أي finding متعارضة مع التجاوزات تتعلّم `overridden: true` أو تُستبعد قبل تسجيل البوابة.

## 2) توزيع أدوات impeccable على المؤشرات العشرة

| المؤشر | الأساسي | المساعد | الدليل الإلزامي |
|---|---|---|---|
| `overall_look` (**وزن ×2 — حاكم الشكل العام، impeccable فقط**) | `critique`, `audit`, `polish`, `layout`, `typeset`, `colorize`, `extract`, `document`, `detect`, `adapt`, `clarify`, `distill`, `harden`, `animate`, `onboard`, `optimize` | — (ممنوع مهارات تخصصية) | صور الصفحات الكاملة + دراسة كود عميقة (توكنز/ثيمات/global CSS/مكونات مشتركة/صفحات) + لقطات إضافية يصوّرها الحاكم + البوابة والمقاسات + **مراجعة مكتبة الأنماط** (`patternGaps`: missing/misplaced/wrong-behavior/unclear مع where/why/suggestion/severity/indicator) + حدود منع الخصم المزدوج |
| `layout` (مدموج hierarchy+layout) | `layout`, `distill`, `critique`, `adapt`, `audit`, `polish` | — | العنصر المسيطر وترتيب المسح البصري وعدد عناصر التنافس + Grid/spacing rhythm محسوب، محاذاة، عدم تراكب/قص، تغيّر التخطيط بين المقاسات + **الأماكن المتعارف عليها** للأدوات العامة/التنقل/الإجراءات (من المكتبة) |
| `typography` | `typeset`, `harden`, `audit`, `extract`, `document` | — | سلم الأدوار/weight/line-height/measure (45–75ch)، أرقام tabular، اختبار النص الطويل/الترجمة، وdetector: `flat-type-hierarchy` / `straggler` / `unbalanced-heading` / letter-spacing موجب على العربي |
| `color_theme` | `audit`, `colorize`, `extract`, `document` | — | نسب تباين مقاسة في الثيمين، dark mode، hard-coded colors، semantic color |
| `consistency` | `detect`, `audit`, `extract`, `document`, `polish` | — | Detector findings (rule/ملف:سطر)، drift عن DESIGN.md/التوكنز، حكم Implementation Integrity |
| `behavior` | `harden`, `animate`, `onboard`, `critique`, `optimize` | — | شرائط السلوك، empty/loading/error/edge، قياس زمن/منحنى الحركة والـ feedback، `hover-layout-shift`؛ `optimize` فقط لو البطء/الـ jank يؤثر على الاستخدام |
| `affordance` | `polish`, `clarify`, `critique`, `onboard` | — | جرد الحالات (hover/focus/pressed/disabled/selected)، focus-visible، وضوح الإجراء الأساسي/الثانوي، نصوص الأزرار/الأخطاء (H1/H3/H6/H7) + **الأماكن والسلوكيات المتعارف عليها** من مكتبة الأنماط: أدوات عامة في الهيدر كأيقونات 44px مش وسط المحتوى، قائمة موبايل بزر فتح/إغلاق + Escape + outside click، إغلاق الحوارات، `patternGaps` لأي نمط `must` مكسور/غايب/في مكان غلط |
| `copy_rtl` | `clarify`, `harden`, `audit`, `typeset` | — | **RTL في كل العناصر (مش النصوص بس — `references/rtl-audit.md`):** الهيكل والسايدبار والهيدر، التنقل والـ tabs، الأزرار والأيقونات الاتجاهية، الفورمز بكل أنواعها، الجداول وترتيب الأعمدة ومحاذاة الأرقام، الطبقات (modal/sheet/dropdown/tooltip/toast) وتموضعها، الشارتات والمحاور، السلايدر/CompareSlider/الكيبورد، المحتوى المختلط bidi وchips `dir=auto`، الكود وlogical CSS، والحالات/المقاسات/الثيمات + parity RTL↔LTR. نصوص مقتبسة حرفيًا، اختبار الترجمة/النص الطويل والقصير، ZWNJ/Yeh/Kaf، أرقام وتقويم محلي — مع بقاء `arabic-ui`/`rtl-ui`/`dualkit`/`ux-writing` مرجعًا للهجة والقواعد العربية |
| `a11y` | `audit`, `detect`, `polish` | — | نسب تباين، ترتيب Tab، focus indicators، ARIA/labels/alt/semantic، أهداف لمس — مع `allyward` كدليل حتمي. **بدون خصم على reduced-motion** |
| `responsive` | `adapt`, `audit`, `harden` | — | قياسات 390/820/1440، صفر horizontal scroll، safe-area، zoom/text scaling، RTL physical props |

- `bolder` / `quieter` / `delight` / `overdrive` **للاقتراحات والـ workers فقط** ومش سبب خصم إلا لو الـ brief طلبها.
- `live` / `generate` أدوات worker اختيارية للويب (تحتاج dev server) ومش جزء من التقييم.
- حكام الصور مش داخلين في طبقة impeccable (ولا بياخدوا `impeccable` block ولا بوابة `gate`).

## 3) بوابة الفحص المشتركة لكل جولة

**متى:** لكل جولة مُقيّمة فيها لجنة مهارات: `00` وكل جولة مرشحة (`01`, `02`, `01r` …). **`00b` بينسخ نفس بوابة `00` بالحرف** (مع `measured`) — ممنوع إعادة تشغيل/تسجيل بوابة جديدة لـ `00b`.

**الترتيب داخل الجولة:**
1. `prepare <dir> <round> --evidence capture/r<nn>`
2. شغّل البوابة (تحت) → `gate <dir> <round> --file gate.json --critique-md critique.md [--detect-raw detect.json]`
3. `measure` للأدلة المقاسة (a11y/behavior)
4. شغّل الحكام (هما يلاقوا `impeccable/gate.json` + `impeccable/critique.md` جوه حزمهم) → `ingest`.

### 3.1 `context` (مرة لكل مشروع/جلسة)
شغّل `impeccable context --target <path>` (أو اقرأ `PRODUCT.md`/`DESIGN.md` مباشرة لو الأداة مش متاحة) واحتفظ بالنتيجة للجولة؛ سجّل `contextUsed: true` في `gate.json`. **ممنوع** كتابة `PRODUCT.md`/`DESIGN.md` من غير موافقة المستخدم.

### 3.2 `detect --json`
- شغّل `impeccable detect --json` على ملفات/مجلدات المشروع (أو `--changed` لو مناسب، أو URL مع `--viewport 390x844` و`1440x900` لو التطبيق شغال).
- سجّل في `detect`: `summary` (counts) + `findings` + `raw` (أو الملخص الكامل).
- على Windows المسار الشائع: `~/.agents/skills/impeccable/scripts/impeccable.cmd detect --json ...`.

### 3.3 `audit` (تدقيق تقني — /20)
اتبع `impeccable/reference/audit.md` (أو `audit.native.md` للمنصات الأصلية) وشغّله كـ subagent مستقل أو بأمانة كاملة:
- 5 أبعاد كل واحد 0–4: Accessibility، Performance، Theming، Responsive Design، Implementation Integrity (CRITICAL).
- `audit.score` = مجموع الخمسة (0–20)، `audit.dimensions` = 5 عناصر `{key, name, score, keyFinding}`، و`audit.implementationIntegrity` = `{verdict, summary}`.
- Findings بصيغة `{id:"A1", severity:"P0|P1|P2|P3", where, what, fix}`؛ طبّق تجاوزات المالك: أي finding عن `prefers-reduced-motion` أو performance غير مؤثر على الاستخدام يتعلّم `overridden: true` أو يُستبعد.

### 3.4 `critique` (مراجعة UX — /40)
اتبع `impeccable/reference/critique.md`:
- **Assessment A** (تقييم تصميمي مستقل): 10 Nielsen heuristics كل واحدة 0–4 (Visibility of System Status, Match Between System and Real World, User Control and Freedom, Consistency and Standards, Error Prevention, Recognition Rather Than Recall, Flexibility and Efficiency, Aesthetic and Minimalist Design, Error Recovery, Help and Documentation) + Cognitive Load + Personas + findings.
- **Assessment B** (detector + browser evidence مستقل): `detect --json` + browser console/overlay إن أمكن + findings.
- لازم التقييمين يشتغلوا **منفصلين** (subagentين مستقلين لو الأداة متاحة)، وبعدين تتجمّع النتيجة. سجّل:
  - `critique.assessmentA: true`, `assessmentB: true`
  - `critique.score` (0–40) و`critique.heuristics` (10 عناصر `{n, name, score, keyIssue}`)
  - `critique.findings` (`{id:"F1", severity:"P0|P1|P2|P3", heuristic, where, what, fix}`)
  - `critique.summary` + النص الكامل للمراجعة في `critique.md` (تمرّره `--critique-md`).

### 3.5 شكل `gate.json` (إلزامي)

```json
{
  "schema": "oumara-ui-rating/gate@1",
  "commands": ["context", "detect", "audit", "critique"],
  "contextUsed": true,
  "overridesApplied": ["مفيش خصم على prefers-reduced-motion", "الأداء خارج النطاق إلا لو أثّر على الاستخدام"],
  "detect": { "summary": { "errors": 0, "warnings": 1, "advisories": 2, "total": 3 }, "findings": [] },
  "audit": {
    "score": 17, "maxScore": 20,
    "dimensions": [
      { "key": "accessibility", "name": "Accessibility", "score": 4, "keyFinding": "…" },
      { "key": "performance", "name": "Performance", "score": 4, "keyFinding": "…" },
      { "key": "theming", "name": "Theming", "score": 4, "keyFinding": "…" },
      { "key": "responsive", "name": "Responsive Design", "score": 3, "keyFinding": "…" },
      { "key": "implementation_integrity", "name": "Implementation Integrity", "score": 2, "keyFinding": "…" }
    ],
    "implementationIntegrity": { "verdict": "pass", "summary": "…" },
    "findings": [
      { "id": "A1", "severity": "P1", "where": "src/App.vue:42", "what": "…", "fix": "…", "overridden": false }
    ]
  },
  "critique": {
    "assessmentA": true, "assessmentB": true, "score": 33, "maxScore": 40,
    "heuristics": [ { "n": 1, "name": "Visibility of System Status", "score": 3, "keyIssue": "…" } ],
    "findings": [
      { "id": "F1", "severity": "P1", "heuristic": 1, "where": "…", "what": "…", "fix": "…", "overridden": false }
    ],
    "summary": "…"
  }
}
```

- `commands` لازم تشمل `detect`, `audit`, `critique` (والأفضل `context` كمان)؛ `contextUsed` لازم `true`؛ `critique.heuristics` لازم 10 عناصر و`audit.dimensions` 5 عناصر؛ IDs الـ findings فريدة عبر audit+critique.
- الـ CLI يكمّل `impeccableVersion`/`engineVersion` من المثبت لو مش مكتوبين.

### 3.6 تسجيل البوابة

```bash
node "<skill-dir>/scripts/council.mjs" gate <dir> <round> --file gate.json --critique-md critique.md
```

- بيحفظ `rounds/round-XX/gate/gate.json` (و`critique.md` و`detect.raw.json` لو موجود) وينسخهم في `impeccable/` جوه حزم حكام المهارات (عميق: كراسي المهارات؛ سريع: حزم الاختيار + طلبات المهارات). لو `expand` اتعمل بعد `gate`، الحزم الجديدة بتاخد نسخة تلقائيًا.
- الناتج فيه `auditScore`, `critiqueScore`, `counts` لكل severity، و`gateBlockers` (P0/P1 غير المستبعدة).

## 4) أثر البوابة على الـ ingest والهدف

- **`ingest`** في أي مجلس `panel: skill` أو `dual` يرفض لو `gate/gate.json` مش مسجل.
- **ردود حكام المهارات** (العميق `judge-score-skill` والسريع `skill-score` لكل مهارة) لازم تحتوي كائن `impeccable`:
  ```json
  "impeccable": {
    "skill": "impeccable",
    "version": "4.13.16",
    "commands": ["layout", "distill", "critique"],
    "findings": ["F1 (P1, critique): …"],
    "gateReviewed": true
  }
  ```
  - `commands` لازم تشمل أمرًا مسموحًا واحدًا على الأقل **لكل مؤشر** يملكه الحاكم/المجموعة (من جدول §2).
  - `findings` array نصوص (تقدر تكون `[]`)، و`gateReviewed: true`.
  - الـ `ingest` يرفض الرد الناقص ويرجّعه في `pending` بسبب واضح.
- **`target`:** أي finding **P0 أو P1** من audit/critique (بعد استبعاد `overridden: true`) يبقى **gate blocker** يمنع `achieved` لحد ما:
  - يتصلح في جولة جديدة (ويختفي/ينزل severity في بوابة الجولة الجديدة)، أو
  - يتعمل له استبعاد موثّق: `dismiss <dir> --round <R> --gate <findingId> --reason "…"`.
  P2/P3 أدلة/اقتراحات مش مانعة. الـ `target` بيرجّع `gateBlockers` و`gate` (scores + عدد المفتوح) و`failures` بتشرح السبب.
- **تغيير الـ rubric/الـ schema ده إصدار جديد (2.0):** أي مجلس نشط لازم يعمل baseline مزدوج جديد (`00` + `00b`) على النسخة الجديدة قبل أي جولة جديدة.

## 5) مرحلة التنفيذ (workers) — إلزامي

- قبل أي تعديل UI: حمّل/اقرأ `impeccable` و`references/craft-floor.md` (وباقي المرجع المناسب لنوع الإصلاح: `layout`, `typeset`, `colorize`, `clarify`, `harden`, `adapt`, `animate`, `polish`, `onboard`, `extract`, `document`…). **حسب المؤشر/السطح** استخدم كمان: `unslop` (علامات الـ slop + `references/rtl.md` للعربي)، `taste-copywriting` (النصوص)، `awesome-design-md` (توكنز ومراجع براندات حقيقية للاستلهام)، `diagram-design` (الرسومات/المخططات كـ HTML+SVG مع helper scripts) — شوف `references/fix-routing.md`.
- **مهارات تنظيم الشغل (Superpowers):** `systematic-debugging` قبل أي باتش لسبب مش معروف، `test-driven-development` لأي منطق، `verification-before-completion` قبل التسليم (شغّل build/tests/فوحصان حقيقية)، و`requesting-code-review`/`receiving-code-review` لمراجعة مستقلة قبل الدمج.
- شغّل `detect` قبل التعديل، وبعد الإصلاح شغّله على الملفات المعدّلة وسجّل قبل/بعد + الـ commands المستخدمة + أي findings اتقفلت/اتبقّت في ملخص الـ worker.
- التزم بـ `protected`/`overrides`؛ متكتبش `PRODUCT.md`/`DESIGN.md` ولا تثبّت hooks من غير موافقة المستخدم؛ ممنوع تخترع قياسات.
- أي finding P0/P1 في البوابة لازم يكون ليها إصلاح في جولة المرشحة أو سبب موثّق للاستبعاد.

## 6) التقرير

- جوه صفحة **الأدلة والفحوصات** الحالية: قسم محايد **«فحص الجودة الشامل»** فيه Critique /40 + الـ10 heuristics، Audit /20 بالأبعاد الخمسة، Detector، findings مع severity/overridden/dismissed، والـ JSON الخام (اللي فيه اسم المحرك/الإصدار تقنيًا).
- كارت صغير في Overview باسم **«فحص الجودة»** فيه الدرجتين وعدد P0/P1 المفتوحة، ومن غير براندينج.
- صفحة الحكام بتعرض «أدوات الفحص» لكل حاكم (أوامر impeccable اللي استخدمها).
- صفحة الإعداد بتعرض «أداة فحص الجودة» بسطر تقني صغير (Impeccable + الإصدار).
- **ممنوع** بروز اسم Impeccable في العناوين أو الـ UX الأساسي: إحنا الأساس وبنبني فوق شغلها.
