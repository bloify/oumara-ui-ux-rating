# GLOSSARY — مصطلحات OUMARA UI & UX Rating (Rubric 3.0 · v4.0.4)

مصطلحات المجلس والمؤشرات ومكتبة الأنماط المستخدمة في `SKILL.md` والـ CLI والتقارير. المصطلح العربي هو الأساس، والإنجليزي بين قوسين عشان يطابق الـ JSON.

## المجلس والتشغيل
- **المجلس (council):** مجلد واحد تحت `.oumara/ui-rating/<slug>/` فيه `config.json` و`state.json` و`rounds/` و`judging/`. ممنوع يترفع على git.
- **Climb:** وضع تشغيل بجولات إصلاح متتالية لحد تحقيق الهدف (`runType: "climb"`).
- **Review:** تقييم/مراجعة واحدة بدون تعديل كود (`runType: "review"`).
- **الجولة (round):** تقييم كامل بأدلة من نسخة معينة: `00` (baseline أول)، `00b` (baseline تاني بنفس الأدلة والبوابة والمقاسات)، `01`، `01r` (survivor)، `02`…
- **Baseline مزدوج (double baseline):** تقييم نفس الأدلة بالحرف مرتين (`00` + `00b`) بحكام جدد لقياس اختلاف الـ LLM.
- **هامش الضوضاء (noise):** أكبر فرق مطلق بين `00` و`00b` لكل حاكم/مؤشر، بحد أدنى `noiseFloor` (افتراضي 1.0). نزول ≤ الضوضاء مسموح ومش تراجع.
- **Kept / Revert:** الجولة تُحفظ كنسخة مرجعية جديدة لو مفيش تراجع > الضوضاء + أغلبية اللجان حكمت بالتحسّن + شروط الهدف، وإلا تُرفض وتُرجَع الـ commits. ممنوع «ترقيع فوق خسارة».
- **Survivor (`<n>r`):** إصلاحات مستقلة ناجية من جولة مرتجعة تُصوّر وتُقيّم مرة واحدة مقابل نفس النسخة المحفوظة.
- **Behavior pass:** فحص سلوكي فعلي (كيبورد/فوكس/Escape/ريسبونسيف/فشل/Undo) يُسجّل بـ `behavior` بعد الجولة المقبولة.
- **الهدف (target) والأرضية (floor):** الهدف رقم ≥ 0؛ الأرضية = الهدف − `floorOffset`. كل مؤشر لازم ≥ الأرضية.
- **Checkpoint:** توقف بعد كل جولة لسؤال المستخدم «نكمّل ولا نقف؟» (إلا مع `checkpoint: "auto"`).

## الأوضاع واللجان
- **الوضع العميق (deep):** 3–5 كراسي لكل لجنة، كل كرسي يملك مجموعة من الـ9 مؤشرات ويحمّل كل مهاراته مع حكم واحد لكل مؤشر.
- **الوضع السريع (quick / standard):** حاكم لكل مجموعة من الـ9 مؤشرات (2 افتراضيًا)؛ للمهارات حاكم يختار مهارة/أكتر مرة لكل جولة ثم كل مهارة تجاوب في طلب معزول والدرجة متوسط عشري؛ للصور حاكم صور لكل مجموعة.
- **Super Quick (`quickVariant: "super"`):** 1–3 حكام شاملين لكل لجنة نشطة (افتراضي 1)، كل واحد يقيّم الـ9 مؤشرات في نداء واحد بحزمة مهارات ثابتة + impeccable؛ الصور تدمج مقارنة A/B العمياء في نفس النداء؛ بدون choice/expand. الشكل العام نداء منفصل.
- **لجنة المهارات (skill panel):** حكام subagents/خبراء يقرأون الكود والتطبيق الشغال والقياسات ويشغّلون `impeccable` ومهاراتهم.
- **لجنة الصور (image panel):** حكام صور/رؤية يقيّمون اللقطات فقط.
- **اللجنة المزدوجة (dual):** اللجنتان معًا على نفس الجولة؛ في `dual` لازم `overall_look ≥ الهدف` لنفسه فوق شروط التقييم العامة.
- **كرسي (seat):** حاكم مستقل له `id` و`kind` و`owns` (مؤشرات يملكها).
- **حزمة معزولة (isolated package):** `judging/<token>/seats/<seat>/` — الصور والـ brief والـ rubric والـ task و`out/` الخاصة بحاكم واحد فقط.
- **الحاكم الأعمى (blind judge):** لا يعرف رقم الجولة ولا الهدف ولا ردود حكام آخرين ولا تاريخ git؛ الاستثناء الوحيد هو قراءة ملفات مهاراته + `impeccable` لمن يملك ذلك.

## Rubric 3.0 — المؤشرات
- **`overall_look` — الشكل العام:** المؤشر الأساسي بوزن **×2**؛ يقيّمه 1–3 حكام شكل عام (`ov-1..N`، `overallJudges`) fresh، **impeccable فقط**، read-only، بعد الحكام العاديين، بالصور الكاملة + كود عميق + أرقام وملاحظات الـ9 مؤشرات في نفس الجولة (inline) + مكتبة الأنماط. يخصم على المشاكل السيستميّة/التماسك الكلي، مش العيب المحدود في عنصر واحد.
- **المتوسط الموزون (headline):** `(2 × overall_look + مجموع الـ9 مؤشرات) ÷ 11`. ده الرقم الرسمي الذي يُقارن بالهدف.
- **`layout` — التخطيط والتسلسل البصري:** مدموج من `hierarchy` + `layout`؛ يشمل العنصر المسيطر، المسح البصري، الـ grid، المسافات، والأماكن المتعارف عليها.
- **مؤشرات اللجنة الـ9 (`panel criteria`):** `layout`, `typography`, `color_theme`, `consistency`, `behavior`, `affordance`, `copy_rtl`, `a11y`, `responsive`. يقيّمها الحكام العاديون (مهارة/صور) فقط.
- **`patternGaps`:** قائمة النواقص/سوء الأماكن/السلوك الغلط في أنماط الواجهات اللي لقاها الحاكم مقارنةً بمكتبة الأنماط. حقل إلزامي لحاكم الشكل العام (`[]` لو سليم) واختياري لباقي الحكام.
- **Blocker:** مشكلة حرجة تمنع الاستخدام/الوصول/الفهم أو تفقد بيانات أو تكسر التخطيط أو finding P0/P1 من البوابة؛ أي blocker نشط (وشامل blockers حكام الشكل العام) يمنع تحقيق الهدف لحد `dismiss` بسبب موثّق.
- **Gap:** فجوة دليل؛ أي gap يمنع الهدف لحد ما يتسد.
- **`blockers` / `topFixes`:** مشاكل حرجة / أهم 3 إصلاحات تنفيذية لكل حاكم.

## طبقة impeccable والبوابة والتنفيذ
- **`impeccable`:** المهارة الإلزامية (≥ 4.13.16) لكل حاكم مهارة/شكل عام وworker وOverall Lead. الترتيب: `brief + protected + overrides` > `impeccable` > المهارات التخصصية. حكم الشكل العام يستخدمها كمهارة وحيدة.
- **البوابة (`gate`):** `detect` + `audit` (/20) + `critique` (/40 بتقييمين مستقلين A/B) لكل جولة مُقيّمة؛ `00b` ينسخ بوابة `00`. أي finding P0/P1 غير `overridden` يمنع `target` لحد الحل أو `dismiss --gate`.
- **كتلة `impeccable` في JSON:** `{ skill, version, commands, findings, gateReviewed }` — إلزامية لحكام المهارات والشكل العام وخاضعة للتحقق في `ingest`.
- **`fixbrief`:** أمر يولّد prompt كامل للـ worker من كل ملاحظات/اقتراحات/أدلة/بوابة/قياسات/سجل الجولات + إصلاحات المكتبة المعتمدة.
- **Overall Lead:** مُنفّذ fresh مستقل بـ **impeccable فقط + صور كاملة + كود + كل الملاحظات** (`fixbrief --role overall-lead`) يعمل لمسة نهائية شاملة بعد الـ workers العاديين.
- **`protected` / `overrides`:** قرارات محمية ممنوع تغييرها / استثناءات من الخصم (افتراضي: لا خصم على `prefers-reduced-motion`؛ الحركة شغالة دايمًا).

## مكتبة الأنماط وGrilling
- **مكتبة أنماط الواجهة (`ui-pattern-library.json`):** 518 نمطًا في 31 تصنيفًا (70 must، 311 standard، 137 optional) و61 مصدرًا — منها 37 نمطًا في `vercel-ui-sdk` (Vercel UI SDK)، 40 في `ai-agent-ui` (shadcn AI Elements/agent-ui/Keyframery وجسر الوكلاء)، 26 `interaction-behaviors`، 22 `data-tables`، 24 `data-visualization`، 8 `onboarding-guidance`، 17 `advanced-elements`، 19 `forms-advanced`؛ لكل نمط: الاستخدام، المكان المتعارف عليه، السلوك المتوقع، أخطاء شائعة، المؤشرات المرتبطة، خطوات التحقق. دليل المكتبات والمصادر في `references/ui-behaviors-libraries.md`.
- **UI SDK (Vercel Labs):** مكتبة سلوكيات TypeScript (إطلاق 12 نوفمبر 2026، Beta) + 55+ مكوّن بلا ستايل لأنماط React/Vue/Svelte/Solid/Web Components/Angular + جسر وكلاء `createAgent`/WebMCP. أنماطها في المكتبة تحت `vercel-ui-sdk`.
- **`migrate`:** أمر ترقية المجالس القديمة (قبل Rubric 3.0) في نفس المكان: Backup لـ config/state، دمج `hierarchy` في `layout`، تجهيز Backfill لحكام الشكل العام على أدلة الجولات القديمة، ثم كتابة `summary-v3.json` + `noise` جديد.
- **Backfill (الشكل العام):** تشغيل حكام `overall_look` الجداد على أدلة جولات قديمة موجودة (بدون إعادة Capture) لاستخراج `overall_look` + `patternGaps` وضمّها للنسخة المطبّعة `summary-v3.json`.
- **`summary-v3.json`:** نسخة مطبّعة غير مدمّرة من `summary.json` القديم للجولات المترقية (layout مدموج + overall_look + seats `ov-*` + `legacy: true`)؛ `readSummary` بيفضّلها.
- **`legacySeats`:** قائمة كراسي الوضع السريع القديمة (مجموعاتها القديمة مثل `q-skill-hierarchy-layout`) للعرض في تقرير الجولات القديمة بعد الترقية.
- **نمط `must`:** نمط حرج غيابه/وضعه الغلط/كسره يضرّ المستخدم ويجب رصده في `patternGaps` (وغالبًا `blocker`).
- **مقترح نمط (`PG1…`):** `patternGaps` بعد دمجها وترتيبها بالأولوية في `pattern-proposals.json` عن طريق `council.mjs patterns`. حالته `pending` لحد قرار المستخدم (`approve`/`reject`).
- **جولات Grilling:** كل سؤال للمستخدم جولة frontier واحدة بس، بأداة اختيار native، عربي RTL، بترشيح مناسب وسبب. مقترحات المكتبة تُعرض سؤالًا وراء التاني وتُسجّل فورًا بـ `patterns --approve/--reject`.
- **الوضع المختصر (report compact mode):** العرض الافتراضي للتقرير (`oumara-report-compact` في `localStorage`) اللي يخفي التفاصيل الثانوية لحد ما المستخدم يبدّل زرار الهيدر للوضع الكامل.

## أنظمة v4.0 (Council OS)
- **Task runner:** `tasks` بيولّد طابور المهام من حزم الجولة (`score`/`choice`/`skill`/`image`/`compare`/`overall`)، و`submit` بيتحقق من schema المهمة ويكتب الناتج ويسجل الاستهلاك (exit 2 للرد غير الصالح أو تخطي الميزانية).
- **usage.jsonl / budget:** سجل استهلاك append-only لكل نداء (kind, calls, model, tokens, cost, durationMs) + حدود `config.budget` (calls/workers/tokens/cost/minutes + `pricesPerMTok` + `warnAtPercent`)؛ `budget add` للتسجيل اليدوي؛ النداء اللي يوصل للحد مسموح واللي بعده ممنوع إلا `--allow-over-budget`.
- **Issue ledger (issues.json):** سجل ملاحظات بأرقام `IS-1…` ومفاتيح fingerprint؛ الحالات: `open` → `resolved` (لما تغيب عن جولة فعالة لاحقة) → `regressed` (لو رجعت)، ويدوي `dismissed` / `accepted-debt` / `in_fix`. الجولات الفعالة = `00` + المحفوظة + المرشحة الحالية المكتملة غير المحسومة.
- **Evidence coverage (coverage.json):** تغطية `scope.surfaces × scope.viewports × scope.themes × scope.states` + شرائط السلوك؛ `evidence.strict`/`--strict-evidence` بيرفض `prepare` لو التغطية ناقصة.
- **Visual diff (visual-diff.json):** مقارنة PNG بدون dependencies (8-bit غير متداخل) مع نسبة تغيير + bounding box + شبكة 12×8 للـ heatmap وعتبة `visualDiff.threshold`؛ بيتحسب في `prepare` للجولات المرشحة و`shot-diff` لإعادة الحساب.
- **Calibration (calibration.json):** إحصائيات موثوقية الحكام (انحياز عن وسيط اللجنة، انحراف مطلق، مدى، ثقة، اتفاق المقارنة العمياء، flags) للعرض والقرار فقط — ممنوعة من حزم الحكام.
- **Worktrees:** `worktrees --create/--merge/--discard` يدير worktrees وbranches معزولة للـ workers تحت `<council>/worktrees/` باسم `oumara/<slug>/<label>`.
- **Verify (verify.json):** `verify <dir> <round>` يشغّل أوامر التحقق الفعلية (من `--file`/`--commands`/`config.verify.commands`) ويسجل النتائج؛ فشل `verify.json` الموجود يمنع `target`.
- **Project memory (memory.json):** ملخص مجالس المشروع في `<projectRoot>/.oumara/ui-rating/memory.json` (ملاحظات متكررة، أنماط معتمدة/مرفوضة، أوضاع، budget)؛ `memory --sync` للتحديث و`compare <a> <b>` للمقارنة.
- **نمط محلي (patterns.local.json):** أنماط يضيفها المشروع عبر `patterns --add-local`؛ id جديد يضاف للمكتبة، أو id عام موجود مع `overrides: true` يستبدله؛ بتتدمج في `patterns/ui-pattern-library.json` وتتضاف `local-patterns.json` + `relevant.json` جوه الحزم.
- **Review mode / review@1:** صفحة `/review` في التقرير للمالك: تعديل حالات/ملاحظات الـ issues وقرارات الأنماط محليًا (localStorage `oumara-report-review`)، تصدير JSON واستيراده بـ `patterns --import-review` و`issues --import-review`.
- **Integrity / atomic / lock:** `integrity <dir>` تدقيق سلامة؛ كل الكتابات atomic (tmp+rename) و`.council.lock` بيمنع أمرين معدّلين على نفس المجلس.

## إضافات v4.0.1–4.0.3
- **`rtl-audit` / فحص RTL في كل العناصر:** 12 مجموعة عناصر (هيكل، تنقل، أزرار وأيقونات اتجاهية، فورمز، جداول، طبقات، شارتات، عناصر تفاعلية وكيبورد، bidi، logical CSS، حالات/مقاسات، وصولية اتجاهية) — إلزامي على `copy_rtl` (`references/rtl-audit.md`).
- **`craft-floor`:** الحد الأدنى لأي تعديل UI (تباين، مسافات، تايبوغرافي، حالات، RTL، حركة، نسخ) — `references/craft-floor.md`.
- **`playbook-details`:** النسخة المطولة من خطوات وقواعد التشغيل بعد اختصار `SKILL.md` لـ router.
- **`lint-skill`:** `scripts/lint-skill.mjs` — يتحقق من frontmatter (name/description ≤1024)، حجم SKILL.md ≤20KB، تزامن الإصدار، وجود المراجع، وتوثيق أوامر CLI.
- **`workflowSkills` / `referenceSkills`:** حقول `doctor` لمهارات سير العمل (Superpowers) ومهارات المراجع (awesome-design-md/diagram-design) المتاحة.
- **الحزم المدمجة:** `unslop`، `design-taste-frontend` (Taste 2.6)، `taste-copywriting`، `diagram-design`، `awesome-design-md` (134 brand DESIGN.md)، Superpowers workflow، وClaude-BugHunter (حزمة أمان منفصلة) — التوزيع في `references/skill-bench.md`.

## إضافات v4.0.4
- **Samsung Internet «Dark sites» / `forced-dark`:** وضع إجباري في متصفح Samsung Internet بيعيد طلاء الصفحات بألوانه وبيتجاهل `color-scheme` والميتا. الاكتشاف عبر canvas (صورة SVG بيضاء 2×2: لو رجعت < 240 يبقى إعادة الطلاء شغالة) بيحط `data-forced-dark` على `<html>` ويحفظ في `oumara_report_forced_dark`؛ والـ CSS بيستخدم ألوان مضبوطة مسبقًا تطلع بعد إعادة الطلاء مطابقة للثيم الداكن بتاع التقرير، مع فلتر SVG `restoreMatrix` للأزرار البرتقالية.
- **`color-scheme: only dark/light`:** القيمة بـ `only` هي اللي بتمنع Chrome وأغلب المتصفحات من إعادة التلوين القسري؛ من غيرها `light dark` مش كفاية. معاها ميتا `supported-color-schemes` و`nightmode=disable` و`darkreader-lock`.
- **`restoreMatrix(fill, ink)`:** مصفوفة ألوان SVG لاسترجاع عنصر ثنائي اللون (زر برتقالي بنص غامق) بعد إعادة طلاء Samsung؛ للأزرار الثابتة فقط مش للصور.
- **verify redaction:** `verify.json` في المجلس بيحتفظ بـ `stdoutTail`/`stderrTail`، لكن `buildReport()` بيستبدلهم بـ `outputOmitted: true` في `report-data.json`/`report-data.js` القابلين للمشاركة.
