---
name: oumara-ui-ux-rating
description: >-
  Use when the user asks to rate, review, score, critique, or improve a product's
  UI/UX, or mentions oumara-ui-ux-rating, council review, design hillclimb,
  screenshot review, before/after shots, or Arabic keywords: تقييم واجهات، تقييم UI/UX،
  تحسين تصميم، مراجعة تجربة المستخدم، مراجعة تصميم، قبل/بعد. Also use when resuming
  an existing .oumara/ui-rating council or setting up blind screenshot/skill judging
  rounds with Rubric 3.0 and Impeccable.
metadata:
  version: 4.0.3
---

# OUMARA — UI & UX Rating

قدّ المهارة ده بإيد مصرية منظمة: **الحكام المستقلين (صور و/أو مهارات) بيقيّموا، والمستشار (إنت) بينفّذ، وإنت مش حاكم على شغلك.** كل حكم بدليل، كل جولة fresh، والقرار صافي ضد الضوضاء.

**متى تستخدم:** طلب تقييم/مراجعة/تحسين UI/UX، أو استكمال مجلس في `.oumara/ui-rating/`، أو قبل/بعد إعادة تصميم. **متى لا تستخدم:** شغل backend بس، تعديل نصوص/كونفيج صغير، أو بناء شاشة بمكتبة الأنماط كمرجع سلوك من غير طلب تقييم/درجات.

> **اقرأ المرجع اللي يخص خطوتك بس (مش كله مرة واحدة):**
> - `references/rubric.md` — Rubric 3.0: الـ10 مؤشرات + anchors + قواعد الدرجات ومكتبة الأنماط.
> - `references/playbook-details.md` — النسخة المطولة من الخطوات والقواعد (لو محتاج تفصيل زيادة).
> - `references/capture-matrix.md` — مصفوفة التصوير + شرائط السلوك + manifest.
> - `references/evidence-tools.md` — الأدلة المقاسة (a11y/behavior) والأدوات.
> - `references/impeccable-gate.md` — بوابة `detect` + `audit` + `critique` الإلزامية.
> - `references/question-playbook.md` — شجرة أسئلة الـ intake بجولات Grilling.
> - `references/arabic-egyptian.md` + `references/rtl-audit.md` — المصري/RTL + فحص RTL في كل العناصر.
> - `references/skill-bench.md` — كراسي المهارات + بنك المهارات المدمج (unslop/Taste 2.6/taste-copywriting/diagram-design/awesome-design-md/Superpowers).
> - `references/fix-routing.md` — توجيه الملاحظات للـ workers + المهارات حسب المؤشر/السطح.
> - `references/craft-floor.md` — الحد الأدنى لأي تعديل UI.
> - `references/council-operations.md` — CLI، config، والاستكمال.
> - `references/systems-v4.md` — أنظمة v4: tasks/submit, budget, issues, coverage, shot-diff, calibration, worktrees, verify, memory, review.
> - `references/reporting.md` — صيغة الردود والتقرير والختام.
> - `references/reference-sources.md` — المراجع البصرية الاختيارية (للـ worker فقط).
> - `references/similar-skills-lessons.md` + `references/adr-*.md` — قرارات ودروس معمارية.
> - `<skill-dir>` = مجلد المهارة. الـ CLI: `node "<skill-dir>/scripts/council.mjs" --help`.

## القواعد الذهبية (مختصر إلزامي — التفصيل في `references/playbook-details.md`)
1. **إنت مش حاكم:** ممنوع تحط درجات/تصلّح رد حاكم؛ الناقص pending وكرّر عليه هو بس.
2. **الحكام مستقلين وأعمياء:** كل حاكم في جلسة جديدة يشوف حزمته المعزولة بس (`judging/<token>/seats/<seat>/`)؛ استثناء وحيد: حكام المهارات يقدروا يقرأوا `SKILL.md` بتاع مهاراتهم. ممنوع أي إشارة للهدف/الجولة/حكام تانيين.
3. **الأدلة قبل الأحكام:** مفيش درجة بدون دليل أو بصورة ناقصة/مش محملة أو بصورة من تأليفك.
4. **الضوضاء قبل الجولات:** في climb لازم baseline مزدوج `00`+`00b` على نفس الأدلة ثم `noise`.
5. **اللي تخسر يترجع:** keep بس بأغلبية صور/تحسن مهارات + مفيش مؤشر نزل > الضوضاء؛ غير كده revert (وممنوع الترقيع فوق الخسارة؛ الـ survivors `<n>r`).
6. **الهدف مركّب:** `(2×overall_look + Σ9) ÷ 11 ≥ target` + كل مؤشر `≥ target−floor` + في dual `overall_look ≥ target` + مفيش blockers/gaps + Behavior pass ناجح + مفيش P0/P1 مفتوحة في بوابة impeccable.
7. **مصري وبلا تشكيل:** اقبل نص المستخدم وطبّعه (تشكيل/تطويل/همزات/ى/ة/أرقام) قبل المطابقة. أي غموض → اسأل «تقصد كذا ولا كذا؟» قبل أي شغل.
8. **النطاق:** احترم `protected`/`overrides`؛ `.oumara/` ممنوع يترفع git (ممنوع `git add .`/`-A` — مسارات صريحة)؛ اسأل قبل git init أو أي MCP/هوك/حزمة جديدة.
9. **مصادر الحكام مرنة:** صور (subagent/خارجي/يدوي) أو مهارات — كلها بنفس JSON schema.
10. **الصدق:** متقولش «اتحقق» إلا لو `target` رجّع `achieved: true`؛ سجّل أي override بسببه.
11. **تحديث لحظي + Checkpoint:** سطر قصير بعد كل حاكم (من `progress`)؛ وبين الجولات اقترح كمّل/اقف واستنّى الرد إلا لو `checkpoint:"auto"` أو «لفّ لحد ما توصل».
12. **موديل الحكام:** لو المستخدم حدده سجّله في `judgeModel` ومرّر `model` من كل task لكل subagent؛ لو الأداة رفضت بلّغ واستنّى القرار.
13. **التقرير بعد كل جولة:** `report <dir>`؛ لو `autoOpen`/`shouldReopen` افتحه/اعمل reload تلقائيًا؛ `report <dir> --open` يعلّمه مفتوح و`--no-auto-open` يلغي.
14. **الأسئلة Grilling + native choices:** جولة frontier واحدة، ترشيح واضح، أداة الاختيار الأصلية لو موجودة (شوف `references/question-playbook.md`).
15. **workers:** بموديلات `config.workerModels` (المستخدم يختار؛ القيم الافتراضية في `assets/config.example.json` والتفاصيل في `references/playbook-details.md`)؛ مرّر `model`.
16. **capture/inspection:** أخف موديل متاح (شوف أداة الموديلات) + اسأل native + سجّل `captureModels`.
17. **Super Quick:** `mode:"quick"` + `quickVariant:"super"`؛ حاكم شامل لكل لجنة يقيّم الـ9 في نداء واحد (`superQuickJudges` 1–3، افتراضي 1) + `overall_look` منفصل؛ `superQuickSkills` (افتراضي 4 + impeccable)؛ ممنوع `expand`.
18. **impeccable إلزامية** (≥4.13.16) لكل حاكم مهارة ولكل worker؛ `overall_look` (×2) لحكام/حاكم منفصل impeccable فقط بعد الحكام العاديين.
19. **مكتبة الأنماط (518 نمطًا):** الحكام يسجّلوا `patternGaps`؛ `patterns <dir> <round>` يجمعها مقترحات PG1… وتُعرض على المستخدم بجولات Grilling؛ المعتمد فقط يدخل `fixbrief` الجاية (`--approve`/`--reject`/`--note`).

## التشغيل السريع (الخطوات 0–5)
التفاصيل الكاملة لكل خطوة في `references/playbook-details.md` + المراجع المذكورة.

### 0) جهّز
- اقرأ المرجع المطلوب للخطوة الحالية.
- `doctor` → تأكد من `requiredSkills.impeccable.ok` (لو false اعرض التثبيت/التحديث بموافقة صريحة)، وراجع `suggestedSeats`/`suggestedSeatsMissing`/`referenceSkills`/`workflowSkills` (شوف `references/skill-bench.md`).
- `node "<skill-dir>/scripts/inventory.mjs" "<projectRoot>" --json` لو مسار المشروع معروف.
- مساحة الشغل `.oumara/ui-rating/<slug>/`؛ `slug` غامض → اسأل.
- قبل أي intake: `councils "<projectRoot>"` — لو فيه مجالس قديمة اسأل (Grilling): استكمال (`status` وامشي على `next`) / مسح (`reset --yes` بعد تأكيد) / نسخة جديدة (`init --new-copy`).

### 1) Intake (Grilling)
- اكتشف الأسطح بنفسك واعمل جرد مرقّم (شاشات/modals/drawers/toasts/حالات).
- اسأل بجولات frontier واحدة: استكمال؟ climb/review؟ الهدف/الأرضية/السقف/الوقفة؟ الوضع (deep/quick/super) و`indicatorsPerJudge`؟ الكراسي والمهارات (من `doctor`)؟ الموديلات (`judgeModel`/`workerModels`/`captureModels`)؟ المقاسات/الثيمات/الحالات/اللغة؟ التغطية/`protected`/`overrides`؟ التكلفة التقديرية؟ «نبدأ؟».
- شجرة الأسئلة الكاملة: `references/question-playbook.md` §5.
- بعد الموافقة: اكتب `config.json` (schema في `references/council-operations.md`) ثم:
  `init .oumara/ui-rating/<slug> --config <path>`

### 2) صوّر الأساس (Evidence)
- اتبع `references/capture-matrix.md`: سطح × مقاس × ثيم × حالة + **شرائط سلوك** (إطارين على الأقل) + صور RTL للـ overlays والعناصر التفاعلية المفتوحة (`references/rtl-audit.md`).
- صور محايدة الأسماء، استنى تحميل الخطوط/الصور، شوف كل صورة بنفسك، ممنوع بيانات حقيقية/صور ناقصة.
- `prepare <dir> 00 --evidence capture/r00` (بيعمل حزم الحكام المعزولة).

### 3) Baseline (climb) أو تقييم واحد (review)
**climb:**
1. `prepare <dir> 00 --evidence capture/r00` → راجع `scoreTasks`/`choiceTasks` (أو `scoreTasks` مباشرة في Super Quick).
2. **بوابة impeccable:** على نفس النسخة شغّل `context` + `detect --json` + `audit /20` + `critique /40` (تقييمين A/B)، وسجّل:
   `gate <dir> 00 --file gate.json --critique-md critique.md` (التفاصيل والـ schema في `references/impeccable-gate.md` §3). **إلزامية قبل `ingest`.**
3. **أدلة مقاسة (موصى بها):** `measure <dir> 00 --kind a11y|behavior --file <json> --source "<tool>"` (شوف `references/evidence-tools.md`).
4. شغّل الحكام (tasks/submit — شوف تحت)؛ ثم `overall <dir> 00` وشغّل حكام الشكل العام؛ ثم `ingest <dir> 00`.
5. `prepare <dir> 00b` (بدون `--evidence` — بينسخ نفس `gate`/`measured`) → شغّل الحكام → `ingest <dir> 00b` → `noise <dir>` (يخلي `keptRound = "00"`).

**review:** `prepare <dir> 00 --evidence capture/r00` → `gate 00` (لو مهارات) → `measure` المتاح → scoreTasks → `overall 00` → `ingest 00` → `behavior` (اختياري) → `target` → `report`.

### 4) لوب الجولات (climb) — `n = 01, 02, …` لحد `maxRounds`
1. **حلّل** نتائج آخر نسخة محفوظة (blockers → أضعف مؤشرات → gaps/behavior) + `overall_look` + `patternGaps`. لو finding غلط ومسجّل blocker: `dismiss ... --reason "…"` بسبب موثّق.
2. **الأنماط:** `patterns <dir> <keptRound>` → اعرض الـ PG المستحسنة بجولات Grilling native → سجّل القرارات (`--approve`/`--reject`/`--note`).
3. **workers:** اتّبع `references/fix-routing.md` + `references/impeccable-gate.md` §5:
   `fixbrief <dir> <keptRound> --worker <label> [--criteria a,b] [--no-commits]` → اقرأ `promptFile` كامل وابعته كنص prompt للـ worker (مع `model` بتاعه + worktree معزول لو git: `worktrees <dir> --create <label>`).
   بعدهم **Overall Lead إلزامي:** `fixbrief <dir> <keptRound> --role overall-lead --no-commits` → worker fresh بـ impeccable فقط.
4. **تحقق** من التسليم فعليًا (build/tests/typecheck/لينت + عينك + Checklist؛ لو فشل رجّع لنفس الـ worker بالأدلة الناقصة). سجّل `verify <dir> <n> --file verify.json` أو `--commands "…"` (فشله يمنع target).
5. **صوّر** نفس المصفوفة في `capture/r<nn>/` → `prepare <dir> <n> --evidence capture/r<nn>` → `gate` → `measure` → شغّل الحكام + `overall <dir> <n>` → `ingest <dir> <n>`.
6. **اقضِ:** `decide <dir> <n> --changes "…" --note "…"` (keep/revert آلي؛ override موثّق فقط).
7. **بعد keep:** Behavior pass حقيقي بكيبورد/فوكس/Escape/hover/loading/error/RTL في كل العناصر → `behavior <dir> <n> --file checks.json`.
8. `target <dir>`: لو `achieved` خلص. لو `gateBlockers` P0/P1: تصلح في جولة جديدة أو `dismiss <dir> --round <n> --gate <id> --reason "…"` بسبب موثّق. لو لا: وقفة إجبارية بعد خسارتين (`pauseAfterLosses`)، أو السقف خلص، أو Checkpoint (ملخص + توصية + سؤال native).
9. **حدّث التقرير بعد كل جولة** (`report <dir>`؛ افتح/اعمل reload لو `autoOpen`).

### تشغيل الحكام (كل الأوضاع)
- **الأفضل (v4):** بعد `prepare`/`expand`/`overall`: `tasks <dir> <round>` → لكل `taskId` شغّل subagent مستقل يقرأ `task.md` في `packageDir` ويكتب `output`، وسلّم بـ `submit <dir> <round> --task <id> --file <result> [--tokens-in … --tokens-out … --cost … --duration-ms …]`.
- **prompt كل subagent يبدأ بـ `🎯 Goal:`** + الناتج/معيار الإنجاز + مسار الملف + «اقرأ `task.md` ونفّذه حرفيًا». مرّر `model` من الـ task. شغّل الحكام بالتوازي.
- **سريع (standard):** `choiceTasks` → `expand <dir> <n>` → `skillTasks` (لكل مهارة) + `scoreTasks` (صور).
- **عميق:** `scoreTasks` + `compareTasks` (مقارنة عمياء لاحقًا).
- **Super Quick:** `scoreTasks` مباشرة (بدون choice/expand)؛ صور المرشحين بتقارن A/B جوه نفس الطلب.
- **الشكل العام (كل الأوضاع):** بعد ردود الحكام العاديين وقبل `ingest`: `overall <dir> <n>` → شغّل `overallTasks` جلسات مستقلة (impeccable فقط) → `ingest`.
- **retry:** `ingest`/`tasks` يقولوا الناقص؛ صلّح السبب وشغّل الناقص بس بنفس الـ task. ممنوع تحلّ محل حاكم.
- **connectors:** `mcp` (ابعت الحزمة واحفظ الرد JSON) / `manual` (تسليم `packageDir` واستلام `out/result.json`).

### 5) التقرير والختام
1. `report <dir>` → `report/index.html` (Vue، عربي RTL/إنجليزي LTR، داكن/فاتح، 6 صفحات). افتحه للمستخدم (browser/start) وسجّل `report <dir> --open`.
2. ملخص شات قصير بالمصري حسب `references/reporting.md` (القرار، الدرجات مقابل الهدف، أهم التغييرات، المفتوح، مسار التقرير).
3. **آخر خطوة:** `cleanup-info <dir>` → اعرض الحجم/المكان/العدد بجولة Grilling native (سيبها زي ما هي موصى به / المؤقت فقط / الكل)؛ `cleanup <dir> --scope temp|evidence|all --yes` بعد موافقة صريحة فقط.
4. للرجوع: `councils <projectRoot>` ثم `status <dir>` وامشي على `next`.

## الأوضاع: deep / quick (standard) / super
| | deep | quick (standard) | super (Super Quick) |
|---|---|---|---|
| الحكام | 3–5 كراسي لكل لجنة + overall منفصل | حاكم لكل مجموعة (2 مؤشرات افتراضيًا) + overall | حاكم شامل لكل لجنة يقيّم الـ9 + overall منفصل |
| نداءات/تقييم | 3–5 + overall | 5 اختيار + مهارات/صور + overall | 2 لمهارات / 3 لـ dual |
| الدرجة | 0.5 لكل مؤشر | متوسط عشري للمهارات/حاكم الصورة | متوسط الحكام الشاملين لكل مؤشر |

- الحقول: `mode`, `quickVariant`, `indicatorsPerJudge` (2–5، افتراضي 2), `superQuickJudges` (1–3), `superQuickSkills` (افتراضي `ui-ux-pro-max` + `ui-polish` + `allyward` + `arabic-ui` + impeccable).
- أزواج quick عند 2 (من `quickGroupDefs`): **(layout + responsive)، (typography + copy_rtl)، (color_theme + consistency)، (behavior + affordance)، (a11y)**.
- اختيار الوضع في `config.json`؛ ممنوع تغييره في نص الـ climb بدون baseline جديد. التفاصيل في `references/council-operations.md`.

## أنظمة v4 (اختيارية — استخدمها افتراضيًا)
- `tasks`/`submit` (طابور الحكام + تحقق schema + استهلاك)، `budget`/`usage.jsonl` (ميزانية/تكلفة)، `issues` (open→resolved→regressed / dismissed / accepted-debt / in_fix).
- `coverage`/visual diff (prepare بيحسبهم؛ `evidence.strict` للمنع)، `calibration` (للعرض فقط — ممنوع في حزم الحكام).
- `worktrees` + `verify` (عزل الـ workers + فشل التحقق يمنع الهدف)، `integrity` (للسلامة)، `memory`/`compare`، `patterns --add-local`/`--import-review`/صفحة `/review` في التقرير.
- تفاصيل كاملة: `references/systems-v4.md`.

## المؤشرات العشرة (Rubric 3.0)
`overall_look` (وزن ×2، حكام منفصلين impeccable فقط بعد الحكام العاديين) · `layout` · `typography` · `color_theme` · `consistency` · `behavior` · `affordance` · `copy_rtl` (RTL في كل العناصر) · `a11y` · `responsive`. الحسبة: `(2×overall_look + Σ9) ÷ 11`. الـ anchors في `references/rubric.md`.

## حزم المهارات والمصادر المدمجة
`unslop` · `design-taste-frontend` (Taste 2.6) + `taste-copywriting` · `diagram-design` · `awesome-design-md` · Superpowers workflow · Claude-BugHunter (حزمة أمان منفصلة مش مؤشر تقييم). التوزيع والكراسي والمسارات في `references/skill-bench.md` و`references/fix-routing.md`؛ `doctor` بيطبع `benchAvailable`/`referenceSkills`/`workflowSkills`.

## بنية المهارة
```
SKILL.md  GLOSSARY.md  README.md  CHANGELOG.md
references/  (rubric, rtl-audit, skill-bench, fix-routing, craft-floor, playbook-details, council-operations, systems-v4, ...)
assets/      brief/judge prompt templates + config.example.json
scripts/     council.mjs · inventory.mjs · pattern-library-doc.mjs · lint-skill.mjs · selftest.mjs · lib/{systems,png}.mjs
report-app/  Vue 3 report (src + dist المبني، 6 صفحات)
docs/assets/ رسومات ولقطات README
```

`node "<skill-dir>/scripts/council.mjs" --help` للأوامر والـ flags (أوامر `context`/`detect`/`audit`/`critique` بتاعة impeccable مش `council.mjs`)؛ و`node "<skill-dir>/scripts/lint-skill.mjs"` لفحص صحة المهارة (frontmatter/نسخة/مراجع/أوامر/حجم).
