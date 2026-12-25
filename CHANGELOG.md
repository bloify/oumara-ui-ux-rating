# oumara-ui-ux-rating changelog

## 4.0.4 — 2026-12-25
- **ثيم التقرير ضد إعادة تلوين المتصفح (Samsung Internet «Dark sites»):** `[data-theme]` بقى `color-scheme: only dark/light` و`theme.ts` بيكتب `only <theme>`؛ أضيفت ميتا `supported-color-schemes`/`nightmode=disable`/`darkreader-lock`؛ سكريبت في `index.html` يكتشف إعادة طلاء Samsung على canvas (مفتاح `oumara_report_forced_dark`) ويحط `data-forced-dark` على `<html>`؛ كتلة CSS للثيم الداكن المضبوط (ألوان ما قبل الطلاء محسوبة بمعادلات القياس) + `img { filter: brightness(1.43) }` + فلتر SVG `#oumara-primary` (`restoreMatrix` في `src/lib/forced-dark.ts`) لأزرار البرتقالي.
- **تغطية اختبارات أمان ناقصة:** `selftest` بقى **46 checks** (كان 44): `verify` يرفض `config.verify.commands` من غير `--allow-config-verify` (ومفيش `verify.json` يتكتب)، التسجيل بيحتفظ بالـ `source` و`stdoutTail`، و`report-data` بيمسح `stdoutTail`/`stderrTail` ويحط `outputOmitted: true`؛ تقرير بيسيب ملفات manifest traversal/symlinked من غير نسخ؛ `init --force` يرفض مجلد فيه `config.json` فقط؛ `dismiss`/`target` يرفضوا `--round` غير صالح؛ worktrees يرفض `--from=-…` وround غير صالح وبيانات branch/path متلاعب بها.
- **توثيق:** `report-app/README` (قسم الثيم)، `references/systems-v4.md` (تنقيح verify + validation worktrees)، `README`/`GLOSSARY` v4.0.4 + 46 checks.
- **بيئة تعمل:** `oumara-ui-ux-rating` (و`oumara-choose` و`oumara-apk-rea-extract`) اتوصلوا junction في `C:\Users\DELL\.gemini\config\skills` بعد ما كانوا ناقصين هناك.

## 4.0.3 — 2026-12-25
- **صحة المهارة (writing-skills):** `description` اتقص من 5,816 لـ 443 حرف (≤1024)؛ `SKILL.md` بقى router مختصر 19KB (≤20KB) بدل 109KB، والنسخة المطولة محفوظة في `references/playbook-details.md`؛ أضيف `references/craft-floor.md` (المرجع اللي كان ناقص) و`scripts/lint-skill.mjs` + فحص جديد في `selftest` (44 checks).
- **إصلاحات:**
  - Super Quick image task: `OWNS_LIST`/`OWNS_KEYS` بقوا من `seat.owns` (9 مؤشرات) بدل 10 + توحيد نص `judge-super-image.md`.
  - `BENCH_SKILLS`: شيل `verify-build` الوهمي (كان بيخلي `benchMissing` غير فاضي).
  - `patterns --help` و`dismiss --gate` اتظبطوا؛ تصحيح أزواج quick والأرشيف في `playbook-details.md`؛ `reference/craft-floor.md` → `references/craft-floor.md`.
- **تحصين أمان:**
  - Evidence manifest: رفض path traversal/الملفات البسيطة فقط + رفض symlink في `prepare` و`buildVisualDiff` ونسخ صور التقرير.
  - `reset --yes` و`init --force` مبقوش يمسحوا أي مجلد فيه `config.json` من غير `state.json`.
  - `verify`: أوامر `config.verify.commands` محتاجة `--allow-config-verify` صريح + `source` في `verify.json`؛ وأخبار stdout/stderr (الـ tails) مستبعدة من بيانات التقرير القابلة للمشاركة.
  - PNG decoder: حدود أبعاد (16384px/40MP) و`maxOutputLength` للـ inflate (منع PNG bombs).
  - Round ID validation في dismiss/target/worktrees/report؛ worktrees: رفض `--from` اللي يبدأ بـ `-` + rev-parse + تحقق من branch/path المخزنين؛ inventory: منع workspaces خارج جذر المشروع؛ lock: ملكية nonce + claim ذري للقفل القديم + grace للقفل التالف.
- **تقرير Vue:** تصحيح «Super Quick 9 مؤشرات»، وصف chart للـ weighted headline، تواريخ `ar-EG-u-nu-latn` موحدة في Overview/Setup/Footer، ملاحظة المراجعة لم تعد توافق ضمنيًا على النمط، `aria-label` لشريط صحة التقرير، إخفاء PageHeader في الطباعة فقط بدل كل header.
- **Docs:** تحديث `README`/`GLOSSARY` لـ v4.0.3 + شجرة الملفات + 44 checks؛ تصحيح «شريط تقدم»، 12×8 heatmap، إملاءات.

## 4.0.2 — 2026-12-25
- **دمج حزم المهارات المثبتة في بنك الكراسي والتوجيه والمراجع:**
  - `scripts/council.mjs`: إضافة `unslop`، `taste-copywriting`، `diagram-design`، `awesome-design-md` إلى `BENCH_SKILLS`؛ `WORKFLOW_SKILLS` (Superpowers 7.1.0) وطباعة `workflowSkills`/`workflowMissing` في `doctor` + `referenceSkills` تشمل `awesome-design-md`/`diagram-design`؛ تحديث `seatRecommended` (unslop لـ Craft، taste-copywriting لـ Arabic) و`FIX_SKILL_ROUTE` (unslop + awesome-design-md للمؤشرات البصرية، taste-copywriting + unslop لـ copy_rtl).
  - `references/skill-bench.md`: كراسي افتراضية وإرفاق حسب السطح + بنك مهارات (unslop، taste-copywriting، diagram-design، awesome-design-md) + قسم Superpowers workflow للـ orchestrator/workers.
  - `references/fix-routing.md`, `references/reference-sources.md`, `references/impeccable-gate.md`: مسارات الإصلاح والمراجع وواجبات الـ workers (unslop/Taste 2.6/taste-copywriting/diagram-design/awesome-design-md + systematic-debugging/verification-before-completion).
  - `assets/config.example.json` و`SKILL.md`: تحديث قوائم المهارات وقسم «حزم المهارات المدمجة»؛ Claude-BugHunter موثّق كحزمة أمان منفصلة مش مؤشر تقييم.

## 4.0.1 — 2026-12-22
- **مراجعة RTL في كل العناصر — إلزامية على مؤشر `copy_rtl`:**
  - مرجع جديد `references/rtl-audit.md`: قائمة فحص 12 مجموعة عناصر (الهيكل/السايدبار/الهيدر، التنقل والـ tabs، الأزرار والأيقونات الاتجاهية، الفورمز بكل أنواعها، الجداول والقوائم، الطبقات وتموضعها، الشارتات، العناصر التفاعلية والكيبورد، المحتوى المختلط bidi، الكود وlogical CSS، الحالات والمقاسات والثيمات، الوصولية المرتبطة بالاتجاه) + شكل الدليل المطلوب وخطوات الـ workers.
  - `references/rubric.md` §8 و`references/arabic-egyptian.md` §4: فحص RTL لكل العناصر مش النصوص والأزرار بس، تسجيل pass/fail/na لكل مجموعة بدليل، و`gaps` لأي مجموعة بدون دليل، وanchors محدثة.
  - قوالب الحكام (`judge-score-skill`, `judge-score-image`, `judge-super-image`, `judge-quick-skill`, `judge-overall`) و`brief-template.md`: تعليمات صريحة بفحص RTL في كل العناصر.
  - `references/capture-matrix.md`: صور RTL للـ overlays والعناصر التفاعلية المفتوحة إلزامية (مش الشاشة الافتراضية بس).
  - `references/impeccable-gate.md` و`fix-routing.md` و`SKILL.md` و`scripts/council.mjs` (توجيه قبول `fixbrief`) ومثال الإعداد: تحديث وصف `copy_rtl` ومسار الإصلاح/التحقق.

## 4.0.0 — 2026-12-22
- **Council OS (أنظمة v4.0) — additive فوق Rubric 3.0** مع الحفاظ على Zero dependencies وتوافق كامل مع مجالس 3.x:
  - **Task runner:** أوامر `tasks` و`submit` بطابور مهام ثابت الـ IDs وتحقق schema فوري وكتابة `outputPath` + retry بنفس الحالة (exit 2 للأخطاء القابلة للتصحيح).
  - **Budget/usage:** `budget [add]` + `usage.jsonl` + `config.budget` (calls/workers/tokens/cost/minutes + `pricesPerMTok` + `warnAtPercent`)؛ `submit` بيحترم الحد و`--allow-over-budget` موثق؛ `gate` بيسجل 3 نداءات تلقائيًا.
  - **Issue lifecycle:** `issues` + `issues.json` (`open → resolved → regressed` على الجولات الفعالة + `dismissed`/`accepted-debt`/`in_fix` يدوي + `--set` + `--import-review`)؛ `fixbrief` بيدخل Issue IDs في البرومت.
  - **Coverage + visual diff:** `coverage` (سطح × مقاس × ثيم × حالة + شرائط السلوك، `evidence.strict`/`--strict-evidence`) و`shot-diff` بـ decoder/diff PNG بدون dependencies في `scripts/lib/png.mjs` (heatmap 12×8 + bbox + threshold) بيتحسب تلقائيًا في `prepare` مقابل آخر جولة محفوظة.
  - **Judge calibration:** `calibration` + `calibration.json` (bias عن وسيط اللجنة، الانحراف، التشتت، الثقة، اتفاق المقارنة العمياء، flags + warnings) — للعرض والقرار فقط وممنوع تدخل حزم الحكام.
  - **Fix transactions:** `worktrees` (create/merge/discard آمن بـ `--yes`) و`verify` (تشغيل أوامر التحقق وتسجيلها؛ فشلها يمنع `target`).
  - **Project memory + compare:** `memory [--sync]` في `.oumara/ui-rating/memory.json` (ملاحظات متكررة + أنماط معتمدة/مرفوضة + تفضيلات) و`compare <dirA> <dirB>`.
  - **Pattern library 2.0:** `patterns --add-local` (أنماط مشروع محلية مع `overrides: true` للأنماط العامة) + `local-patterns.json`/`relevant.json` في حزم الحكام + تعلم الرفض السابق (`previouslyRejected`) + `patterns --import-review`.
  - **Report 4.0:** صفحة سادسة `/review` (المراجعة والقرارات: issues + قرارات الأنماط + ملاحظات المالك + تصدير/استيراد `review@1` JSON + طباعة/PDF + حفظ محلي)، كروت صحة في Overview (قضايا/ميزانية/معايرة)، وأقسام جديدة في Evidence (coverage/visual diff/verify) وJudges (calibration)؛ كل الحقول optional ومتوافقة مع البيانات القديمة.
  - **Ops:** كتابة atomic لكل JSON/النصوص، `.council.lock` بقفل PID/staleness، `integrity <dir>` لتدقيق السلامة، تحديث `--help` بكل الأوامر، `scripts/lib/systems.mjs`.
- توثيق: `references/systems-v4.md`، `references/adr-004-systems-v4.md`، `references/similar-skills-lessons.md` (الدروس المستفادة من مهارات ومشاريع مشابهة)، تحديث SKILL/README/GLOSSARY/config example.
- `selftest.mjs`: **42 check** (38 قديمة + تغطية tasks/submit/budget/issues/regression/review import/coverage/visual diff/calibration/local patterns/worktrees/verify/memory/report-data + pure libs).

## 3.2.0 — 2026-12-16
- **مكتبة الأنماط بقت 518 نمطًا في 31 تصنيفًا و61 مصدرًا** (70 must، 311 standard، 137 optional) عبر `scripts/pattern-library-doc.mjs`.
- 7 تصنيفات جديدة (156 نمطًا):
  - `ai-agent-ui` (40): shadcn AI Elements (21 pattern) + agent-ui + Keyframery + أمان جسور الوكلاء (`data-agent-secret/hidden/confirm`، `composeAgents`، untrusted content).
  - `interaction-behaviors` (26): focus-visible، press/hover parity، collection keyboard nav، aria-activedescendant، floating autoUpdate، origin-aware animation، submenu safe polygon، overlay layer stack، scroll lock، dirty guards، modal routes، lazy overlays، selection popover، drag keyboard alternative، toast queue…
  - `data-tables` (22)، `data-visualization` (24)، `forms-advanced` (19)، `advanced-elements` (17)، `onboarding-guidance` (8).
- أُضيف **`references/ui-behaviors-libraries.md`**: دليل مرجعي للمكتبات من تقرير بحث جلسة `ses_d82258d79ffeSCL2OR9oe7jJHZ` + فحص لايف (React Aria، Base UI، Ark UI/Zag، Ariakit، Radix، Headless UI، Reka UI، Bits UI، Kobalte/Corvu، TanStack، Floating UI، Web Awesome، UISet/Keyframery/Kino/Panelo/agent-ui/SPEC-01، ReUI/Shadcn Space/coss/Nasaq/Cult/Kokonut/Magic/Kibo، UI SDK Sink/ui-feed.dev/Component Gallery/UI-Patterns) مع تحذيرات الترخيص وRTL.
- ADR-003 وقواعد Grilling/README/المهارة اتحدّثت؛ selftest بقى يتحقق من ≥500 نمط و≥30 تصنيفًا والمصادر الجديدة (38 check).

## 3.1.0 — 2026-12-16
- **ترقية المجالس القديمة في نفس المكان (`migrate <dir>`)** بدل منع الاستكمال:
  - Backup لـ `config.pre-v3.json`/`state.pre-v3.json`، دمج `hierarchy` في `layout`، إضافة `overallJudges`.
  - Backfill لحكام الشكل العام على أدلة الجولات القديمة الموجودة (بدون إعادة تصوير) + كتابة `judges/ov-*.json` + `summary-v3.json` (الأصلي لا يُعدّل) + حساب `noise` جديد + `rubricVersion: "3.0"`.
  - تقرير الجولات القديمة مدعوم (`legacySeats` للوضع السريع القديم + دمج `layout` في تفاصيل الحكام)، و`fixbrief` يدمج ملاحظات hierarchy في layout، و`diff/decide` يستخدم `indicatorDeltas`/`panelDelta` عند اختلاف المجموعات.
- إضافة **37 نمط UI SDK من Vercel Labs** (`vercel-ui-sdk`) — وقتها المكتبة بقت 362 نمطًا في 24 تصنيفًا.
- التقرير (report-app) يدعم عرض الجولات القديمة المترقية.
- ADR-002 + تحديثات التوثيق؛ selftest 38 check.

## 3.0.0 — 2026-12-16
- **Rubric 3.0:** 10 مؤشرات ثابتة = `overall_look` (الشكل العام، وزن ×2، حكام منفصلون بـ impeccable فقط بعد الحكام العاديين يشوفوا أرقام وملاحظات الـ9 مؤشرات inline + صور كاملة + كود عميق + مكتبة الأنماط) + 9 مؤشرات (`layout` مدموج hierarchy+layout، typography، color_theme، consistency، behavior، affordance، copy_rtl، a11y، responsive).
- المتوسط الموزون `(2×overall_look + مجموع الـ9)/11`، وفي `dual` لازم `overall_look ≥ الهدف` نفسه؛ `overall` command + `Overall Lead` (`fixbrief --role overall-lead`).
- مكتبة أنماط أولية (325 نمطًا/23 تصنيفًا) + `patternGaps` إلزامية لحاكم الشكل العام + أمر `patterns` + Grilling approvals + حقن المعتمد فقط في `fixbrief`.
- التقرير: وضع مختصر افتراضي («مختصر») + زرار هيدر 44px للوضع الكامل (`oumara-report-compact`)، عرض `overall_look` ×2، وتحديث `DumbbellChart`/`TargetChecklist`/`Overview`/`Judges`.
- ADR-001 + `GLOSSARY.md`.

## 1.0.0 — أساس سابق
- Deep / Quick / Super Quick، حكام صور/مهارات/dual، باقات معزولة، baseline مزدوج + noise، keep/revert، Behavior pass، بوابة impeccable الإلزامية (detect + audit + critique)، `fixbrief` ببرومت كامل، `captureModels`/`workerModels`، تقرير Vue 3 تفاعلي عربي RTL/إنجليزي LTR أوفلاين، واستكمال المجالس.
