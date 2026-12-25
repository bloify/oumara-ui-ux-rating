# أنظمة v4.0 — دليل التشغيل (Council OS)

كل الأنظمة هنا **اختيارية (additive)** ومتوافقة مع مجالس 3.x: لو مقفلة منها حاجة، السلوك القديم شغال زي ما هو. القواعد الثابتة (Rubric 3.0، العمى، الضوضاء، Keep/Revert، بوابة impeccable) مش بتتغير.

## 1) Task Runner — `tasks` + `submit`

بدل ما تفتح ملفات الحزم وتجمع الردود يدويًا:

```bash
node scripts/council.mjs tasks <dir> <round>
# طابور: score:cosmetic… / choice:… / skill:g:skill / image:g / compare:seat / overall:ov-1
node scripts/council.mjs submit <dir> <round> --task score:sq-skill-1 --file result.json \
  --tokens-in 2000 --tokens-out 500 --duration-ms 1200
```

- `tasks` بيقرأ `round.json` والحزم (`judging/<token>/…`) ويرجّع لكل مهمة: `taskId`، `kind`، `seat`، `model`، `taskPath`، `outputPath`، `packageDir`، `status` (`pending` / `complete` / `invalid` + `errors`)، و`nextTask`، و`budget` المختصر، و`waitingOverall` لو لسه محتاج `overall <dir> <round>`.
- `submit`:
  - يحقق الـ schema المناسب للمهمة (score/choice/skill/image/super image/compare/overall) قبل الكتابة.
  - **صالح** → يكتب `outputPath` (نفس مكان ما `ingest` متوقع) ويسجل `usage.jsonl` ويرجّع `nextTask`.
  - **غير صالح** → exit code `2` وJSON `{ ok:false, code:"VALIDATION_FAILED", errors:[…], attempt }` — ابعت الأخطاء لنفس الحاكم (نفس الجلسة/الحزمة) وسلّم تاني؛ ممنوع تصلّح الرد مكانه.
  - يحترم الميزانية قبل أي تسجيل: لو الإضافة هتتعدى الحد → exit `2` و`code:"BUDGET_EXHAUSTED"` (إلا مع `--allow-over-budget`).
  - تقدّر تسجل `--tokens-in/--tokens-out/--cost/--duration-ms/--model/--note`.
- `ingest` لسه هو اللي بيجمع الجولة ويحسب الـ summary؛ الـ submit مش بينده ingest أوتوماتيك.

## 2) الميزانية والاستهلاك — `budget` + `usage.jsonl`

```json
"budget": {
  "maxCalls": 24, "maxWorkerCalls": 6, "maxTokens": 250000, "maxCost": 5, "maxMinutes": 90,
  "warnAtPercent": 70, "currency": "USD",
  "pricesPerMTok": {
    "opencode-go/deepseek-v4.1-flash": { "input": 0.5, "output": 1.5 },
    "default": { "input": 0, "output": 0 }
  }
}
```

- `usage.jsonl` (سطر JSON لكل نداء): `{ id, at, kind, calls, model, round?, taskId?, tokensIn, tokensOut, cost, durationMs, status?, note? }`؛ `kind`: `judge | overall | compare | gate | worker | other`.
- `budget <dir>` = ملخص: `limits`, `used`, `remaining`, `percent`, `status` (`unconfigured|ok|warning|exhausted`), `entries`.
- `budget <dir> add --kind worker --model … --tokens-in … --tokens-out … --duration-ms … --cost … --note …` لتسجيل الاستهلاك اليدوي (workers، gate إضافي، إلخ).
- `gate` بيسجل تلقائيًا 3 نداءات (`detect + audit + critique A/B`) لكل جولة تُسجّل فيها البوابة.
- `submit` بيسجل تلقائيًا نداء واحد لكل تسليم (حتى المحاولات غير الصالحة).
- حساب التكلفة: من `pricesPerMTok` لو موجود (يدعم اسم الموديل الكامل أو المختصر أو `default`) أو `--cost` الصريح.
- **قاعدة الحد:** النداء اللي بيوصل للحد مسموح؛ اللي بعده بيتمنع. `--allow-over-budget` يسجله ويتخطى المنع (بموافقة المستخدم).

## 3) دورة حياة الملاحظات — `issues`

- `issues.json`: `{ schema, updatedAt, summary:{total,open,resolved,regressed,dismissed,acceptedDebt,inFix}, items:[…] }`.
- كل item: `{ id:"IS-1", key, type:"blocker|gap|gate|pattern", severity, title, criterion, patternId, seat, where, why, suggestion, gateId?, status, firstRound, lastRound, resolvedRound, regressedRound, rounds[], history[], note }`.

**القواعد:**
1. الجولات الفعالة (`effective`) = `00` + الجولات المرشحة المحفوظة (`kept`) + أحدث مرشح مكتمل لسه ما اتقررش (`ingest` قبل `decide`). الجولات المرتجعة مش بتدخل الحساب.
2. أول ظهور → `open`. الغياب في جولة فعالة لاحقة → `resolved` (مع `resolvedRound`). الرجوع بعد `resolved` → `regressed` (مع `regressedRound`).
3. `dismiss` (blocker أو gate) → `dismissed` بسبب موثق.
4. `issues <dir> --set IS-2=accepted-debt --note "…"` → قرار مالك يدوي (`open|in_fix|accepted-debt|dismissed`).
5. `issues <dir> --import-review <review.json>` → يطبق `issueNotes[]` من تصدير صفحة المراجعة (الحالات غير اليدوية زي `resolved` بتتجاهل وبتسجل الملاحظة بس).
6. `issues` بيتحدث تلقائيًا بعد `ingest`/`decide`/`dismiss`/`migrate`/`report`، وبيتُستخدم في `fixbrief` (قسم Issue IDs للـ blockers/gaps/gate).

## 4) تغطية الأدلة + الفرق البصري — `coverage` + `shot-diff`

- **Coverage** (`coverage.json`): الخلايا المتوقعة = `scope.surfaces × scope.viewports × scope.themes × scope.states` (لعناصر `screen/element/overlay`؛ عناصر `behavior` لا تغطي الخلايا). `ok = (missing.length === 0) && (!scope.includeBehavior || behaviorStrips > 0)`. `prepare` بيكتبه ويرجّعه في الناتج؛ `evidence.strict: true` أو `--strict-evidence` بيرفض `prepare` لو مش `ok`.
- `coverage <dir> <round> [--recompute] [--save]` — عرض/إعادة حساب.
- **Visual diff** (`visual-diff.json`): بيتحسب تلقائيًا في `prepare` للجولات المرشحة مقابل آخر جولة محفوظة. `shot-diff <dir> [round] [--base <round>] [--threshold 0.02] [--no-save]` لإعادة الحساب/مقارنة مخصصة.
  - الصور PNG (8-bit غير متداخلة: gray/RGB/palette/gray+alpha/RGBA) بتتقارن بكسل-ببكسل مع عتبة `pixelTolerance=24` لكل قناة.
  - لكل ملف: `status` (`same|changed|added|removed|resized|unsupported`)، `ratio`، `changedPixels`، `totalPixels`، `boundingBox`، `grid` (8 صفوف × 12 عمود نسب تغيير للـ heatmap).
  - ملفات مش PNG: مقارنة hash بس (متطابق → `same`، مختلف → `changed` بنسبة 1).
  - `overallRatio` = متوسط نسب الملفات؛ `identical` لو كل الملفات `same`. العتبة لتسمية الملف `same` مش لمنع الجولة (المنع لسه بقاعدة `decide`).

## 5) المعايرة والموثوقية — `calibration`

`calibration.json` (يتحدث في `ingest`/`report`): لكل seat:
- `scores`: عدد درجاته، `meanBias`: متوسط فرق درجته عن وسيط اللجنة لكل مؤشر/جولة (موجب = متساهل، سالب = متشدد)، `meanAbsDeviation`: متوسط الانحراف المطلق، `spread`: متوسط مدى اللجنة للمؤشرات اللي حكمها، `confidence`: عدّادات high/medium/low من تفاصيله، `compareVotes/compareAgreements` مع المقارنة العمياء، `flags`.
- Flags: `lenient` / `severe` (عند `calibration.biasThreshold` افتراضي 0.5)، `inconsistent` (`deviationThreshold` 0.75)، `wide-spread` (≥1.5)، `low-confidence` (≥50% low)، `low-compare-agreement` (أقل من 50% مع ≥2 أصوات).
- `warnings[]` ملخص عربي للعرض.
- **ممنوع** تدخل `calibration.json` أو أي offset في حزم الحكام؛ للمالك والأوركسترا والتقرير بس.

## 6) معاملات الإصلاح — `worktrees` + `verify`

```bash
node scripts/council.mjs worktrees <dir> --create worker-a --round 01
# worker يشتغل في <council>/worktrees/worker-a على branch oumara/<slug>/worker-a
node scripts/council.mjs verify <dir> 01 --commands "npm test"
node scripts/council.mjs worktrees <dir> --merge worker-a      # git merge --no-ff
node scripts/council.mjs worktrees <dir> --discard worker-b --yes
```

- `verify`: يقبل `--file verify.json` (`{commands:[…]}` أو array)، `--commands "…"` أو `["…","…"]`، أو `config.verify.commands` (يتطلب flag صريح `--allow-config-verify`). بينفذ في `project.root` (أو `--cwd`)، timeout افتراضي 5 دقايق، بيسجل `verify.json` بـ `{ status:"pass|fail", source:"file|flags|config", cwd, commands:[{command, exitCode, ok, durationMs, stdoutTail, stderrTail}] }`. ملاحظة: `stdoutTail`/`stderrTail` بيفضلوا في `verify.json` جوه المجلس بس — `report` بيستبدلهم بـ `outputOmitted: true` في `report-data.json`/`report-data.js` القابلين للمشاركة. لو الملف موجود و`status === "fail"` → `target` يفشل بسبب `verify`.
- `worktrees` محتاج المجلس جوه git repo؛ بيسجل `worktrees.json`؛ `--from` لازم ref مش option (مش بيبدأ بـ `-`) و`--round` لازم validRoundId؛ `--merge` بيتحقق من branch/path المخزنين وبيعمل merge للـ branch في الفرع الحالي (لو تعارض بيرجع خطأ)، و`--discard` بيتحقق منهم وبعدها بيشيل الـ worktree والـ branch بعد `--yes`.
- `fixbrief` بيضيف قائمة الـ worktrees النشطة وأوامر `config.verify.commands` (يتطلب `--allow-config-verify`) وقسم Issue IDs للبرومت.

## 7) الأنماط المحلية والمراجعة — `patterns --add-local` / `--import-review`

- ملف محلي (`.oumara/ui-rating/patterns.local.json` على مستوى المشروع و/أو `<council>/patterns.local.json`):

```json
{ "patterns": [
  { "id": "local-lamma-cta", "nameAr": "زر تأكيد الطلب", "nameEn": "Confirm order CTA",
    "category": "local-lamma", "categoryNameAr": "أنماط المتجر", "categoryNameEn": "Shop patterns",
    "usage": "تأكيد الطلب", "expectedPlacement": "أسفل ملخص الطلب", "expectedBehavior": "ثابت وواضح",
    "criticality": "must", "indicators": ["affordance"], "commonMistakes": ["…"] },
  { "id": "theme-toggle", "overrides": true, "nameAr": "…", "nameEn": "…", "category": "global-controls",
    "usage": "…", "expectedPlacement": "…", "expectedBehavior": "…", "criticality": "must",
    "indicators": ["affordance"], "commonMistakes": [] }
] }
```

- `patterns <dir> --add-local <file> [--append]` بيتحقق ويحفظ في `<council>/patterns.local.json`. إعادة استخدام id عام لازم `overrides: true`.
- الحزم الجديدة بتاخد: `patterns/ui-pattern-library.json` (المكتبة + المحلية مدموجة)، `patterns/local-patterns.json`، `patterns/relevant.json` (أنماط المؤشرات المملوكة للحاكم)، `patterns/ui-patterns-top.md`.
- `patterns <dir> [round]` بيتعلم من رفض الجولات السابقة: المقترح المرفوض قبل كده يظهر `previouslyRejected: true` و`recommended: false`.
- `patterns <dir> --import-review <file>` بيطبق `patternDecisions[]` على `pattern-proposals.json` للجولات المذكورة.

## 8) ذاكرة المشروع والمقارنة — `memory` + `compare`

- `memory <dir> [--sync]`: بيبني/يعرض `<projectRoot>/.oumara/ui-rating/memory.json` (أو `memory.json` جوه المجلس لو مفيش project.root): `councils[slug] = { mode, panel, target, achieved, headline, keptRound, issues, openIssueTitles, approvedPatterns, rejectedPatterns, budget, calibrationWarnings }` + `learned` (ملاحظات متكررة، أنماط معتمدة/مرفوضة، توزيع الأوضاع). التقرير بيعمل sync أوتوماتيك (best-effort).
- `compare <dirA> <dirB>`: snapshot لكل مجلس + فروق (`headline`, `indicators`, `roundsUsed`, `issuesOpen`, `gateAudit`, `gateCritique`).

## 9) المراجعة في التقرير → CLI (`review@1`)

صفحة `/review` (المراجعة والقرارات) بتسمح للمالك محليًا (localStorage `oumara-report-review`) بتعديل حالة/ملاحظة الـ issues، وقرار approve/reject لمقترحات الأنماط، وتصدير:

```json
{
  "schema": "oumara-ui-rating/review@1",
  "slug": "checkout",
  "exportedAt": "2026-12-22T00:00:00.000Z",
  "patternDecisions": [{ "round": "02", "id": "PG1", "patternId": "primary-button", "title": "…", "decision": "approve", "note": "…" }],
  "issueNotes": [{ "id": "IS-2", "status": "in_fix", "note": "…" }]
}
```

```bash
node scripts/council.mjs patterns <dir> --import-review oumara-review-<slug>.json
node scripts/council.mjs issues <dir> --import-review oumara-review-<slug>.json
```

التصدير بيشمل بس الـ issues اللي المالك عدّلها؛ ولو الملف فيه حالة غير مسموحة يدويًا (مثل `resolved`) الـ CLI بيسجل الملاحظة وبيسيب الحالة التلقائية.

## 10) الصلابة — atomic + lock + `integrity`

- كل كتابات JSON/النصوص بقت atomic (ملف مؤقت في نفس المجلد ثم rename) — `atomicWriteFileSync` في `scripts/lib/systems.mjs`.
- الأوامر المعدّلة للمجلس بتاخد `.council.lock` (PID + وقت + اسم الأمر؛ stale بعد 15 دقيقة أو لو الـ PID مات) وبترجّع رسالة واضحة لو فيه أمر شغال.
- `integrity <dir>`: config/state صالح، وجود `round.json`/`summary.json` حسب الحالة، gate للجولات المكتملة (تحذير)، مطابقة `evidenceHashes` (المفقود بعد cleanup بيتعدّ info مش error)، تزامن `issues.json`، حالة الميزانية، وجود التقرير، `.council.lock` عالق.
- `--help` محدّث ويشمل `overall` وكل أوامر v4.
