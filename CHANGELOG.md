# oumara-ui-ux-rating changelog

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
- تقرير التقرير (report-app) يدعم عرض الجولات القديمة المترقية.
- ADR-002 + تحديثات التوثيق؛ selftest 38 check.

## 3.0.0 — 2026-12-16
- **Rubric 3.0:** 10 مؤشرات ثابتة = `overall_look` (الشكل العام، وزن ×2، حكام منفصلون بـ impeccable فقط بعد الحكام العاديين يشوفوا أرقام وملاحظات الـ9 مؤشرات inline + صور كاملة + كود عميق + مكتبة الأنماط) + 9 مؤشرات (`layout` مدموج hierarchy+layout، typography، color_theme، consistency، behavior، affordance، copy_rtl، a11y، responsive).
- المتوسط الموزون `(2×overall_look + مجموع الـ9)/11`، وفي `dual` لازم `overall_look ≥ الهدف` نفسه؛ `overall` command + `Overall Lead` (`fixbrief --role overall-lead`).
- مكتبة أنماط أولية (325 نمطًا/23 تصنيفًا) + `patternGaps` إلزامية لحاكم الشكل العام + أمر `patterns` + Grilling approvals + حقن المعتمد فقط في `fixbrief`.
- التقرير: وضع مختصر افتراضي («مختصر») + زرار هيدر 44px للوضع الكامل (`oumara-report-compact`)، عرض `overall_look` ×2، وتحديث `DumbbellChart`/`TargetChecklist`/`Overview`/`Judges`.
- ADR-001 + `GLOSSARY.md`.

## 1.0.0 — أساس سابق
- Deep / Quick / Super Quick، حكام صور/مهارات/dual، باقات معزولة، baseline مزدوج + noise، keep/revert، Behavior pass، بوابة impeccable الإلزامية (detect + audit + critique)، `fixbrief` ببرومت كامل، `captureModels`/`workerModels`، تقرير Vue 3 تفاعلي عربي RTL/إنجليزي LTR أوفلاين، واستكمال المجالس.
