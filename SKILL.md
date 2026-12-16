---
name: oumara-ui-ux-rating
description: "Rates and improves UI/UX in blind, auditable rounds, in two judging modes explained at intake: Deep Mode (deep — 3–5 expert judges per panel, each loads all its skills once per indicator) and Quick Mode (quick — one judge per indicator asks once per round whether to answer with one skill or more; each chosen skill answers in its own isolated request; indicator score = decimal mean of skill scores; the report shows every skill's result plus deduplicated merged advice; image panel uses one independent image judge per indicator). Both modes keep the same 10 fixed indicators and work for skill and image panels. Asks which surfaces/flows/elements to rate (or all), the goal (target score or number of rounds), then captures full evidence — light/dark, mobile/tablet/web, every state, overlays/drawers and behavior strips — and sends it to a fresh, independent council of 3–5 judges. Judges can be vision subagents (image panel), fresh subagents that load your installed UI/UX skills and audit code + live app (skill panel: ui-ux-pro-max, ui-polish, design-tokens, ux-check, ui-ux-active, ui-ux-passive, motion, arabic-ui, rtl-ui, mobile-native, break-ui, allyward…), or both (dual panel); external/MCP/manual judges use the same JSON protocol. Every judge scores 10 fixed indicators out of 10 with note + suggestion + evidence; target = panel mean ≥ goal + per-indicator floor + no blockers/gaps + behavior pass. Two-pass baseline measures judge noise; every round is a fresh blind score + blind A/B pick, and a round is kept only if a strict majority prefers it with no regression beyond noise — otherwise reverted (never patched forward). Includes an interactive bilingual Arabic-first (RTL) / English (LTR) report app built with Vue 3, shadcn-vue, UISet, UI SDK, Lucide Vue and Vue Router 4 (dark/light themes, prebuilt offline in report-app/dist): before / what changed / after slider, score-per-round line with spread band, per-indicator and per-judge first→last charts, judge × indicator heatmap, judge notes, behavior pass and measured evidence. Resumes existing councils from the exact step where work stopped (pending judges, ingest, decide, behavior pass, target, next round, report) and, when old council work exists for the project, asks the user first whether to continue on it, delete it and start over, or keep it and create a new copy. Speaks Egyptian Arabic and stops to ask 'تقصد كذا ولا كذا؟' whenever anything is ambiguous. Use for: تقييم واجهة، قيّم الشاشات، تقييم UI/UX، تحسين التصميم بجولات، لجنة حكام، حكم على الواجهات، قبل وبعد، درجة من 10، design hillclimb, council review, UI/UX scorecard, screenshot review, rate my app UI, before-after design report."
---

# OUMARA — UI & UX Rating

قدّ المهارة ده بإيد مصرية منظمة: **الحكام المستقلين (صور و/أو مهارات) بيقيّموا، والمستشار (إنت) بينفّذ، وإنت مش حاكم على شغلك.** كل حكم لازم يكون عنده دليل، كل جولة fresh، والنتيجة الصافية بتتقاس ضد الضوضاء.

> **الملفات المرجعية (اقرأها قبل التشغيل):**
> - `references/rubric.md` — الـ10 مؤشرات + anchors + قواعد الدرجات (بيتنسخ للحكام)
> - `references/arabic-egyptian.md` — المصري + بوابة الغموض + مراجعة العربي/RTL
> - `references/capture-matrix.md` — المصفوفة + شرائط السلوك + manifest
> - `references/evidence-tools.md` — الأدلة المقاسة الآلية (a11y بـ allyward، السلوك/الحركة بـ awwwards/chrome-devtools/Playwright، الفلوّات المسجلة بـ browse)
> - `references/skill-bench.md` — كراسي المهارات + connectors (subagent / MCP / manual) + إرفاق المهارات حسب السطح
> - `references/fix-routing.md` — تحويل الملاحظات لإصلاحات + جدول توجيه worker subagents للمهارات المناسبة
> - `references/reference-sources.md` — المراجع البصرية الاختيارية (Mobbin MCP، `oumara-visual-references`، Awwwards…) وفين تنفع (الإصلاحات فقط، مش الحكام)
> - `references/council-operations.md` — الـ CLI، القرارات، retry، resume، behavior pass
> - `references/reporting.md` — صيغة الردود والتقرير
> - `<skill-dir>` = مجلد المهارة ده. الـ CLI: `node "<skill-dir>/scripts/council.mjs"`.

## القواعد الذهبية (ممنوع كسرها)

1. **إنت مش حاكم.** ممنوع تحط درجات أو تحلّ محل حاكم ناقص أو تصلّح رد حاكم. لو حاكم ناقص → pending وكرّر عليه هو بس.
2. **الحكام مستقلين وأعمياء.** كل حاكم (صور أو مهارة أو خارجي) في **جلسة جديدة**، يشوف بس **حزمته المعزولة** (`judging/<token>/seats/<seat>/`) — نسخة من الصور والـ brief والـ rubric والـ task و`out/`، وللمهارات بس `measured/` و`project-inventory.json`، وللصور بس `compare/` بتاعها. مفيش حاكم يشوف حزمة حاكم تاني ولا الهدف ولا رقم الجولة ولا درجات سابقة ولا كلامك ولا ردود تانيين. ممنوع في الـ prompt بتاعه أي إشارة ليهم.
3. **الأدلة قبل الأحكام.** مفيش درجة من غير دليل. مفيش صورة ناقصة أو مش محملة. مفيش تصوير من تأليفك. لو فيه gap → يتسد أو يمنع تحقيق الهدف.
4. **الضوضاء قبل الجولات.** في الـ climb لازم baseline مزدوج (00 + 00b) على نفس الأدلة بالحرف، وبعدها `noise`.
5. **الجولة اللي تخسر تترجع.** Keep بس لو أغلبية الصور فضّلوا الجديد في مقارنة عمياء (أو أغلبية المهارات تحسّنت) **و** مفيش مؤشر نزل أكتر من الضوضاء. غير كده revert — وممنوع تصلّح فوق الخسارة. الـ survivors يتفحصوا مرة واحدة كـ `<n>r`.
6. **الهدف مركّب:** متوسط اللجنة ≥ الهدف + كل مؤشر ≥ (الهدف − الأرضية) + مفيش blockers نشطة + مفيش gaps + Behavior pass ناجح (وفي dual مع `both-panels`: في اللجنتين).
7. **اتكلم مصري والمستخدم بيكتب من غير تشكيل.** اقبل نصه زي ما هو وطبّعه قبل أي مطابقة (شيل التشكيل/التطويل، وحّد أ/إ/آ→ا، ى→ي، ة↔ه، الأرقام العربية → غربية) — متطلبش منه تشكيل ولا تصحيح ومتفسرش كلمة غامضة من التشكيل. ولو أي حاجة مش واضحة 100% → **قف واسأل قبل التنفيذ**: «تقصد كذا ولا كذا ولا كذا؟» (شوف `arabic-egyptian.md`). ده يشمل قبل التصوير، قبل التعديل، وفي أي لحظة غموض. (الـ CLI بيطبّع العناوين العربية كده تلقائياً في `dismiss`.)
8. **متلمسش شغل برّه النطاق، و`.oumara/` ممنوع يترفع على git.** احترم `protected`، اسأل قبل git init، اعمل commits مستقلة لكل إصلاح، ومتنفّذش MCP/حزم/هوك جديد من غير موافقة. `init` بيضيف `.oumara/` تلقائياً لـ `.git/info/exclude` بتاع المشروع؛ **ممنوع** `git add .` أو `git add -A` — الـ workers تضيف مسارات الملفات المعدّلة صراحةً، ولو ظهر أي ملف من `.oumara/` في `git status` لازم يتحل قبل أي commit.
9. **مصادر الحكام مرنة:** صورة (subagent/خارجي/يدوي) أو مهارة. أي مصدر لازم يطلع **نفس JSON schema**. الـ CLI مش بينده حكام — إنت بتشغّلهم بالأدوات المتاحة وتسجّل ردودهم.
10. **الصدق في التقرير.** متقولش «اتحقق» إلا لو `target` رجّع `achieved: true`. قول اللي اترجع واللي لسه ناقص، وسجّل أي تجاوز يدوي بسببه.
11. **تحديث لحظي + Checkpoint بين الجولات.** كل ما حاكم يخلص، ابعت للمستخدم سطر واحد قصير جدًا عن اللي بيحصل (مثلاً «✅ الحاكم 1/3 خلص — فاضل 2»). وبين كل جولة واللي بعدها، اقترح على المستخدم يكمل ولا يقف (توصية واضحة + سؤال) واستنّى رده، إلا لو المستخدم قال «لفّ لحد ما توصل» أو `checkpoint: "auto"` (شوف الخطوة 4).

## الوضعين: العميق (deep) ولا السريع (quick) — وضّح للمستخدم في الأول

**لازم تشرح الفرق للمستخدم في الـ intake وتسأله يختار واحد قبل ما تكتب `config.json`.** الاتنين فيهم نفس **10 مؤشرات ثابتة** ونفس قواعد الضوضاء/`decide`/Behavior pass/الهدف المركّب، والاتنين شغالين للجنتين: **المهارات** و**الصور**.

| | الوضع العميق `mode: "deep"` (الافتراضي) | الوضع السريع `mode: "quick"` |
|---|---|---|
| **الحكام** | 3–5 كراسي لكل لجنة؛ كل كرسي يملك مجموعة مؤشرات ويحمّل كل مهاراته مرة واحدة ويطلع حكم واحد لكل مؤشر. | لكل مؤشر **حاكم مستقل** (10 مؤشرات). للمهارات: الحاكم بيتسأل **مرة واحدة في الجولة**: «هتجاوب بمهارة واحدة ولا أكتر؟» وبعدها كل مهارة تجاوب في **طلب مستقل معزول**. للصور: **حاكم صور مستقل لكل مؤشر**. |
| **الدرجة** | درجة كل مؤشر من الكرسي صاحب المؤشر (خطوات 0.5). | للمهارات: **متوسط عشري** (منزلتين، مش متقرّب لـ 0.5) لدرجات المهارات المستقلة. للصور: درجة حاكم الصورة المستقل. |
| **النصائح** | مقترح واحد لكل مؤشر من الكرسي. | التقرير يعرض **نتيجة كل مهارة لوحدها** (درجة + ملاحظة + مقترح + أدلة) + **كل النصائح** بعد إزالة المتكرر ودمج المتشابه منها مع مصدر كل نصيحة. |
| **التقرير** | مصفوفة حكام × مؤشرات، وكارت لكل كرسي. | كارت لكل مؤشر + داخله نتائج المهارات المستقلة والنصائح المدموجة، ومصفوفة **مؤشرات × مهارات مستقلة**. |
| **مناسب لمين** | حكم خبير مدمج متعدد المهارات وعدد طلبات أقل. | شفافية كاملة لكل مهارة ورأي مستقل لكل مؤشر. |

- الوضع بيتحدد في `config.json` (`"mode": "deep"` أو `"mode": "quick"`). **ممنوع تغيير الوضع في نص الـ climb** بدون baseline مزدوج جديد. المجالس القديمة من غير `mode` بتتعامل `deep` تلقائياً.
- في الوضع السريع، `seats` في الـ config هي **مصادر المهارات**: كل مؤشر لازم يكون له مهارة واحدة على الأقل ضمن skill seats النشطة (الـ CLI بيوزّع المهارات على المؤشرات حسب `owns`).

## الخطوة 0 — جهّز نفسك

1. اقرأ المرجع اللي هتحتاجه في الخطوة الحالية (مش لازم كله مرة واحدة).
2. شغّل `node "<skill-dir>/scripts/council.mjs" doctor` — يشوف Node والمهارات المتثبتة ويقترح كراسي مهارة (`suggestedSeats`) والمهارات الناقصة لكل كرسي (`suggestedSeatsMissing`) والمهارات المرجعية المتاحة (`referenceSkills`). بص كمان على الأدوات/الـ MCPs الحية في الجلسة (Playwright / chrome-devtools / awwwards / allyward / Mobbin / emulators…).
   - **بوابة المهارات الناقصة (في الـ intake):** اعرض على المستخدم سطر مختصر: «المهارات المساعدة المتاحة عندك: …؛ الناقصة اللي هتقوّي لجنة المهارات: …». وسيب له الاختيار: **(أ) ثبّت الناقص** (بموافقة صريحة خطوة بخطوة: استخدم `find-skills` — `npx skills find "<query>"` ثم `npx skills add <package>` — أو المصدر اللي المستخدم يحدده، وبعد التثبيت أعد `doctor`)، **(ب) كمّل بالمتاح** (كراسي من المهارات المثبتة فقط + باقي الكراسي من الصور)، أو **(ج) لجنة صور فقط**. **ممنوع** تثبيت أي مهارة/حزمة/MCP من غير موافقة صريحة، وممنوع تأليف أوامر تثبيت لمهارة مش عارف مصدرها.
3. **اعمل جرد مبدئي للمشروع** (لو عندك مسار الكود): `node "<skill-dir>/scripts/inventory.mjs" <projectRoot> --json` → ستاك، راوتس، مكونات (modals/drawers/toasts…)، ملفات التوكنز، أوامر التشغيل/التست، وأسطح مقترحة. (أو بعد `init`: `council.mjs inventory <dir>`.) ده يساعدك تبني جرد الأسطح في الخطوة الجاية — **والجرد النهائي يتأكد مع المستخدم**.
4. نطاق التقييم: `.oumara/ui-rating/<slug>/` جوه مشروع المستخدم. لو `slug` مش واضح اسأل. **دي مساحة شغل محلية وممنوع تترفع على git** — `init` بيضيف `.oumara/` تلقائياً لـ `.git/info/exclude` (ومش بيعدّل `.gitignore` بتاع المشروع)، وبيقول في ناتجه `gitExclude`.
5. **شغل قديم واستكمال — قبل الـ intake وقبل أي `init`:** شغّل
   `node "<skill-dir>/scripts/council.mjs" councils "<projectRoot>"`
   - لو `count > 0`: اعرض على المستخدم جدول مختصر بالأرقام (العنوان، النوع climb/review، الحالة/الـ `stage`، آخر جولة محفوظة `keptRound`، الجولات المستخدمة/السقف، آخر تحديث، والخطوة الجاية `next`) واسأله صراحةً: **«لقيت شغل قديم للمشروع ده — عايز (1) تكمّل على القديم، ولا (2) تمسح القديم وتبدأ من الأول، ولا (3) تسيب القديم وتعمل نسخة جديدة؟»** استنّى اختياره ومتلمسش أي مجلس قبل رده؛ لو فيه أكتر من مجلس خليه يختار الرقم.
     - **(1) أكمل على القديم:** شغّل `status "<councilDir>"` وامشي على `next` بالظبط حسب `stage`: حكام ناقصة (`inProgress`/`pending`) → كمّل الناقص بس و`ingest`؛ نتايج كاملة → `decide`؛ بعد keep → `behavior` ثم `target`؛ `achieved`/`budget-exhausted`/`paused` → التقرير أو الوقفة؛ `next-round` → الجولة اللي بعدها. لو محتاج تفاصيل الحكام الحية استخدم `progress <dir> <round>`. **متعتدش baseline ولا جولات خلصت**، وقول للمستخدم هيستكمل منين.
     - **(2) امسح القديم وابدأ من الأول:** أكد إن المسح نهائي (الإعدادات + الجولات + الحكام + التقرير + الصور). بعد موافقة صريحة: `reset "<councilDir>" --yes` وبعدها intake و`init` جديد، أو بعد ما تجهّز الإعداد الجديد: `init "<councilDir>" --config <file> --force` (بيمسح محتوى المجلس القديم الأول). **ممنوع `reset --yes` أو `--force` من غير رد صريح من المستخدم.**
     - **(3) سيب القديم واعمل نسخة جديدة:** متلمسش القديم نهائيًا. اعمل intake للإعداد الجديد (أو استخدم نفس `config.json` القديم لو المستخدم قال نفس الإعدادات) وشغّل `init .oumara/ui-rating/<slug> --config <file> --new-copy` — لو المجلد مشغول هينشئ `<slug>-2` (أو `-3`…) تلقائيًا، يحدّث `slug` في config النسخة الجديدة، ويرجّع المسار الجديد في `dir` مع `keptExisting`. كمّل على المسار الجديد ده وسيب القديم زي ما هو.
   - لو `count === 0` كمّل عادي للـ intake. لو المستخدم طلب «كمّل من حيث ما وقفت» من غير تحديد وهو عنده أكتر من مجلس → اسأله يقصد أنهي واحد.

## الخطوة 1 — Intake (اسأل كل الأسئلة في رسالة واحدة)

قبل ما تسأل، **اكتشف السطح بنفسك**: لف على المشروع/التطبيق واعمل جرد مرقّم (شاشات، modals، drawers، toasts، onboarding/paywall، permission prompts، حالات empty/loading/error، أي عنصر بيظهر في وقت خاص) واعرضه على المستخدم.

اسأل في رسالة واحدة مجمّعة (أرقام + "الكل" + "غير كده اكتبه"):

1. **نطاق التقييم:** اختار من الجرد (أرقام) أو «الكل».
2. **نوع التشغيل:** `climb` (جولات تحسين لحد هدف) ولا `review` (تقييم واحد وتقرير بدون تعديل)؟
3. **الهدف (لو climb):** درجة الهدف (مثلاً 8.5) + الأرضية (افتراضي 1.5 تحت الهدف) + **عدد الجولات** (سقف، افتراضي 6) + وقفة بعد جولتين خسارة (افتراضي 2). لو المستخدم قال "جولات ثابتة" حدد العدد؛ لو قال "لحد ما أوصل" استخدم الهدف + السقف.
4. **وضع الحكم — اختار واعرف الفرق:** اعرض جدول المقارنة اللي فوق باختصار واسأل: **«الوضع العميق (حكام خبراء متعددي المهارات + حكم واحد لكل مؤشر) ولا الوضع السريع (حاكم لكل مؤشر + سؤال مرة واحدة في الجولة: مهارة واحدة ولا أكتر، وكل مهارة تجاوب لوحدها، والتقرير يعرض كل النتائج والنصائح المدموجة)؟»** — 10 مؤشرات ثابتة في الحالتين، والوضعين شغالين للمهارات والصور. حط الاختيار في `mode`.
5. **اللجنة:** صور / مهارات / **مزدوجة** (المرشّح لو الكود متاح) + عدد الحكام (3 أو 5) في الوضع العميق، أو **مصادر المهارات** (المهارات المتاحة لكل مؤشر) في الوضع السريع.
   - **لجنة الصور (عميق):** اقترح 3–5 موديلات بتفهم صور من المتاح عند المستخدم (مش من دماغك)، متنوّعة العائلات، ومستبعد عائلة موديلك الأساسي؛ المستخدم يختار.
   - **لجنة الصور (سريع):** 10 حكام صور مستقلين (واحد لكل مؤشر) — مش محتاج تختار موديلات متعددة.
   - **لجنة المهارات (عميق):** اقترح 3–5 كراسي من المهارات المتثبتة (شوف `skill-bench.md` + `doctor`) بجدول: الكرسي، مهاراته، المؤشرات اللي يملكها.
   - **لجنة المهارات (سريع):** اقترح مصدر المهارات لكل مؤشر (المهارات المتاحة للمؤشر الواحد؛ الحاكم هو اللي هيختار منها مرة واحدة في الجولة). نفس بنية `seats` (skills + owns) والـ CLI بيحسب `quickPools`.
   - **connector** لكل كرسي: `subagent` (افتراضي) / `mcp` (أداة خارجية موجودة) / `manual` (حزمة تتسلّم لأي حاكم). لو فيه MCP/API للموديلات متاح، اعرضه.
6. **التغطية:** المقاسات (موبايل/تابلت/ويب)، الثيمات المتاحة (نهاري/ليلي)، الحالات المطلوبة، اللغة.
7. **إزاي نشغّل التطبيق/نصوّر** (لو مش واضح من المشروع): رابط، أمر تشغيل، أو لو مش قابل للتشغيل: المستخدم يبعت صور؟
8. **قرارات محسومة (protected)** وتجاوزات إضافية؟ (الافتراضي: مفيش خصم على `prefers-reduced-motion`.)
9. **المهارات الناقصة + مراجع بصرية (اختياري):** لو `doctor` لقى مهارات مقترحة ناقصة، اعرض عليه الاختيار (يثبّتها بموافقته / نكمّل بالمتاح / صور فقط) زي ما فوق. واسأل سطر واحد: «تحب نجيب 3–6 مراجع بصرية لنوع الشاشة (Mobbin / Awwwards / `oumara-visual-references`) تستلهم منها الإصلاحات؟» — الافتراضي لأ؛ التفاصيل في `references/reference-sources.md`. المراجع للـ worker بس، **ممنوع** تدخل حزم الحكام أو الدرجات.

قدّر التكلفة بصراحة حسب الوضع (عميق: 3 حكام صور = 6 نداءات baseline + 6 لكل جولة؛ 4 كراسي مهارات = 8 نداءات baseline + 4 لكل جولة + مقارنة عمياء للصور؛ سريع: 10 حكام اختيار خفاف + طلب مستقل لكل (مؤشر × مهارة مختارة) في كل تقييم — و10 حكام صور مستقلين لو لجنة الصور). لو المستخدم رد مختصر/غامض → **بوابة الغموض**: اسأل قبل أي خطوة.

لما توافقوا: اكتب `config.json` (شوف `council-operations.md` للـ schema) واعمل:
`node "<skill-dir>/scripts/council.mjs" init .oumara/ui-rating/<slug> --config <path>`

## الخطوة 2 — صوّر الأساس (Evidence)

اتبع `references/capture-matrix.md`:
- مجلد مؤقت `.oumara/ui-rating/<slug>/capture/r00/` فيه `manifest.json` + الصور.
- غطّي مصفوفة: **سطح × مقاس × ثيم × حالة** + **شرائط سلوك** (`kind:"behavior"`, إطارين على الأقل) للأفعال الأساسية/الخطرة (ضغط → انتظار → نجاح/فشل/Undo، فورم، حذف، درج، toast، تحميل، أوفلاين…).
- استخدم الأدوات المتاحة (Playwright/MCP/browser/إيمولاتور). استنى الخطوط والصور تخلص، شوف كل صورة بنفسك، ممنوع صور ناقصة/فاضية/بيانات حقيقية.
- **الأسماء المحايدة مسؤولية الـ CLI:** هو بينسخها f01.png… فمتكتبش في الـ manifest أي حاجة عن الجولات.

## الخطوة 3 — الـ Baseline المزدوج والضوضاء (climb) أو تقييم واحد (review)

**climb:**
1. `prepare <dir> 00 --evidence capture/r00`:
   - **عميق:** بيطلع `scoreTasks` (لكل حاكم: `task` و`output` و`packageDir` — حزمة مستقلة `judging/<token>/seats/<seat>/`).
   - **سريع:** بيطلع `choiceTasks` (10 حكام اختيار، واحد لكل مؤشر: `task` و`output` حيث `out/choice.json` و`packageDir`) + `scoreTasks` لحكام الصور المستقلين (لو لجنة الصور موجودة).
2. **أدلة مقاسة آلية (موصى بيها بقوة — شوف `references/evidence-tools.md`):** على نفس النسخة الحالية وقبل تشغيل الحكام، شغّل الأدوات المتاحة (allyward / allyward-browser-audit للـ a11y؛ awwwards MCP / chrome-devtools / Playwright للسلوك والحركة والفلوّات) وارفق النتائج:
   `measure <dir> 00 --kind a11y|behavior --file <json> --source "<tool>"` → بتتحفظ في حزمة الحكام لحكام المهارات (حكام الصور مش بيشوفوها). في الوضع السريع اعمل `measure` **قبل `expand`** عشان كل حزم المهارات المستقلة تاخد نسخة؛ ولو عملته بعد `expand` الـ CLI بينسخها للحزم الموجودة برضه. لو الأداة مش متاحة → كمّل بشرائط السلوك + Behavior pass وسجّل الناقص.
3. شغّل **الحكام** (شوف «تشغيل الحكام» تحت):
   - **عميق:** `scoreTasks` → `ingest <dir> 00`.
   - **سريع:** (أ) شغّل `choiceTasks` — لكل مؤشر جلسة حاكم مستقلة تقرأ `task` وتجيب مرة واحدة في الجولة: مهارة واحدة ولا أكتر، وتكتب `out/choice.json`. (ب) `expand <dir> 00` → يطلع `skillTasks` (طلب مستقل معزول لكل مؤشر × مهارة مختارة) و`pendingChoices`؛ لازم `pendingChoices` تبقى فاضية (كمّل أي اختيار ناقص وأعد `expand`). (ج) شغّل `skillTasks` و`scoreTasks` — كل واحدة في **جلسة/طلب مستقل** — وبعدين `ingest <dir> 00` (بيحسب المتوسط العشري لكل مؤشر + `bySkill` + النصائح المدموجة).
4. `prepare <dir> 00b` (نفس أدلة 00 بالحرف — بدون `--evidence`، **وبياخد كمان نفس `measured` بتاع 00** عشان الحكام يتقيّموا نفس الحزمة بالملي؛ عشان كده اعمل `measure 00` قبل `prepare 00b`، وممنوع `measure` على 00b) → في العميق: شغّل **جلسات جديدة**؛ في السريع: أعد نفس خطوات (أ)(ب)(ج) باختيارات وردود **جديدة** → `ingest <dir> 00b`.
5. `noise <dir>` → بيحسب هامش الضوضاء = أكبر حركة بين التقييمين (بحد أدنى `noiseFloor`) ويخلي `keptRound = 00`.

**review:** `prepare <dir> 00 --evidence capture/r00` → `measure` للأدلة المتاحة → حكام score بس → `ingest <dir> 00` → `behavior` (اختياري) → `report`.

### تشغيل الحكام (تفاصيل أكتر في `references/council-operations.md`)
- لكل `scoreTasks[]`: **subagent جديد مستقل** يقرأ `task` بتاعه (جوه حزمته `packageDir`) وينفّذه حرفياً ويكتب JSON في `output` (`out/result.json`). متبعتش له أي حاجة من عندك غير: «اقرأ الملف ده ونفّذه». اختار الموديل المناسب للكرسي (صور: موديل بيفهم صور؛ مهارة: موديل أدوات قوي).
- **الوضع السريع — `choiceTasks[]`:** لكل مؤشر **جلسة حاكم جديدة مستقلة** تقرأ `task` بتاعها؛ مهمتها الوحيدة إنها تجاوب سؤال الاختيار مرة واحدة في الجولة وتكتب `out/choice.json` (`skills`: مهارة واحدة أو أكتر من `pool` المؤشر). ممنوع تختار مكان الحاكم أو تضيف مهارات مش في القائمة. لو الاختيار مش واضح → الحاكم يختار من القائمة نفسها ويكمّل.
- **الوضع السريع — `expand`:** بعد ما اختيارات كل المؤشرات توصل، `expand <dir> <round>` بيولّد `skillTasks[]`: كل عنصر (مؤشر × مهارة) له حزمة معزولة خاصة (`task.md`, `brief.md`, `rubric.md`, `shots/`, `measured/`, `project-inventory.json`, `out/result.json`) ومهمته مهارة واحدة ومؤشر واحد بس. **كل عنصر يتشغّل في طلب/جلسة مستقلة تماماً** — ممنوع حاكم/مهارة تشوف رد مهارة تانية أو حزمة تانية؛ الـ CLI هو اللي بيجمّع بعد `ingest`.
- **الوضع السريع — `scoreTasks[]` (صور):** كل حاكم صورة مستقل يقيّم المؤشر بتاعه بس، ويكتب `out/result.json` بنفس schema حكام الصور.
- **الوضع السريع — الجمع في `ingest`:** درجة المؤشر = **المتوسط العشري** لدرجات المهارات (بدون تقريب لـ 0.5)، و`ingest` بيحفظ `bySkill` (كل مهارة بدرجتها وملاحظتها ومقترحها وأدلتها وثقتها) و`mergedSuggestions` (النصائح بعد إزالة المتكرر ودمج المتشابه مع `sources`). `pending` بيقول بالظبط مين ناقص: اختيار ولا `expand` ولا مهارة/صورة.
- شغّلهم بالتوازي. لو رد JSON في الشات، احفظه في `output` بتاعه من غير أي تعديل.
- **تحديث لحظي مختصر جدًا:** كل ما حاكم يخلص، ابعت للمستخدم سطر واحد بس يوضح اللي بيحصل والمتبقي — من غير درجات ولا تحليل: «✅ الحاكم 1 من 3 خلص (Astra) — فاضل 2». تقدر تعرف مين خلص ومين لسه بالظبط من `progress <dir> <round>` (قراءة فقط). بعد ما الحكام يخلصوا اعمل `ingest`.
- **المقارنة العمياء** (تظهر في `compareTasks[]` لكل جولة مرشحة): كل صورة حاكم ليها حزمة مقارنة جوه مجلده (`<packageDir>/compare/`) بترتيب A/B عشوائي مستقل؛ شغّل **نداء/جلسة منفصلة** عن الـ score، يقرأ `task` بتاع المقارنة ويكتب في `output` (`compare/out/result.json`). الترتيب (`key`) في `round.json` بس — الإيجنت الأساسي: متبعتوش للحاكم.
- `connector: "mcp"`: ابعت `task` بتاع الحاكم (أو محتواه + الصور كـ inputs) للأداة الخارجية واحفظ ردها JSON في `output`. `manual`: التسليم = مجلد **الحزمة بتاعة الحاكم** (`packageDir`) بس، والاستلام = `out/result.json` (وللمقارنة: `<packageDir>/compare/`). المتاح فقط، وبدون تفعيل حزم/MCPs جديدة بدون إذن.
- **Retry:** `ingest` بيقول `pending` مين وليه. صلّح السبب وشغّل **الناقص بس** بنفس الـ task ثم `ingest` تاني. ممنوع تحل محله.

## الخطوة 4 — لوب الجولات (climb)

لكل جولة `n = 01, 02, …` (السقف `maxRounds`):

1. **حلّل** نتايج آخر نسخة محفوظة: اجمع اللي اتكرر عند الحكام، رتّب (blockers → أضعف المؤشرات → gaps/behavior). **تحقق** من الملاحظات على الصور/الكود — لو ملاحظة غلط ومسجّلة blocker: `dismiss` بسبب موثّق. لو فيه لبس أو قرار تصميم مش واضح → **اسأل المستخدم**.
2. **نفّذ:** اتّبع `references/fix-routing.md` — جهّز brief إصلاح واضح، وشغّل **worker subagent** (أو أكتر للسطح/المؤشرات) ينفّذ **كل الاقتراحات** في نطاق الأسطح المختارة، يحترم `protected`، وميلمسش برّه النطاق، ويحمّل **المهارات المناسبة لكل نوع إصلاح** من جدول التوجيه (rtl-ui/arabic-ui للعربي، motion للحركة، ui-polish/design-tokens للبصري، allyward للوصول، break-ui للمتانة…). **commit مستقل لكل إصلاح** قابل للعزل (ممنوع git init/commit من غير إذن). متعدّلش على شغل المستخدم غير المتعلق. **لو المستخدم طلب مراجع بصرية:** اجمع 3–6 مراجع لنوع الشاشة (Mobbin MCP / `oumara-visual-references` / Awwwards…) واكتب `references/reference-brief.md` + `sources.json` جوه مجلد المجلس، وابعتها للـ worker مع الـ fix brief كإلهام للأنماط فقط (شوف `references/reference-sources.md`) — مش للحكام ومش للنسخ.
3. **تحقق:** build/tests/typecheck/لينت المتاح + شوف بعينك. لو فيه كسر → صلّحه قبل التصوير.
4. **صوّر** نفس المصفوفة (نفس `id`s، أسماء محايدة) في `capture/r<nn>/` → `prepare <dir> <nn> --evidence capture/r<nn>`.
5. **أرفق الأدلة المقاسة** لنفس النسخة (a11y + behavior — `measure <dir> <nn> …`) زي ما عملت في الـ baseline (في السريع: قبل `expand` أو بعده — الاتنين بيوصلوا لحزم المهارات).
6. **شغّل الحكام** (جلسات جديدة):
   - **عميق:** score + compare blind → `ingest <dir> <nn>`.
   - **سريع:** `choiceTasks` (اختيار مرة واحدة لكل مؤشر) → `expand <dir> <nn>` → `skillTasks` + `scoreTasks` (كل واحدة طلب مستقل معزول) → `ingest <dir> <nn>`. مفيش مقارنة عمياء في الوضع السريع؛ قرار الـ keep بيعتمد على تحسّن أغلبية وحدات المؤشرات وعلى عدم وجود تراجع > الضوضاء.
7. **اقضِ:** `decide <dir> <nn> --changes "…" --note "…"`. القرار بيتحسب آلياً:
   - **keep:** مفيش تراجع > الضوضاء + أغلبية الصور فضّلت الجديد في المقارنة العمياء (لو لجنة صور بـ compare) + أغلبية المهارات متوسطها تحسّن (لو لجنة مهارات).
   - **revert:** غير كده. رجّع الـ commits؛ لو فيه إصلاحات منفصلة ناجية، ارجع الخاسر بس وصوّر الباقي كـ `<nn>r` وشغّل الحكام عليه مرة واحدة مقابل نفس النسخة المحفوظة (نفس قاعدة `decide`؛ ممثل `--override keep|revert --reason "…"` للتجاوز اليدوي الموثّق فقط).
8. **بعد keep:** اعمل **Behavior pass** حقيقي (كيبورد/فوكس/Escape/فوكس ريترن، hover/press/dismiss، resize/zoom/RTL، عناصر عائمة قرب الحواف والكيبورد، تحميل بطيء/فشل/retry، undo/toast) وسجّله بـ `behavior <dir> <nn> --file checks.json`. لو الفحص كشف عيب خطير → عالج كـ revert موثّق أو إصلاح في جولة جديدة (وسجّل السبب).
9. **افحص الهدف:** `target <dir>` (على `keptRound`). لو `achieved` → **خلص** وروح للتقرير. لو لأ:
   - `consecutiveLosses >= pauseAfterLosses` → **وقف إجباري** واقفل مع المستخدم: اشرح الخسارتين، اللي مفتوح، اقترح خطة مختلفة، واستنّى رده.
   - `roundsUsed >= maxRounds` → **السقف خلص**: اعمل تقرير نهائي باللي اتحقق واللي لسه ناقص، واسأل لو عايز يكمل بجولات إضافية (لو وافق، زوّد `maxRounds` في config).
   - غير كده → **Checkpoint بين الجولتين (اقترح كمّل ولا تقف):**
     - **الافتراضي (`checkpoint: "ask"`):** لو المستخدم ما قالش صراحة «لفّ لحد ما توصل / متستناش»، ابعت له ملخص **مختصر جدًا** (القرار، الدرجة قبل ← بعد، أضعف مؤشر، فاضل كام جولة) + **توصيتك**: «نكمّل الجولة الجاية» ولا «الأفضل نقف هنا» + سؤال مباشر «نكمّل ولا نقف؟» واستنّى رده. رد «كمّل» → الجولة اللي بعدها؛ «قف» → التقرير النهائي.
     - **`checkpoint: "auto"`** أو المستخدم قال «لفّ لحد ما توصل»: كمّل أوتوماتيك، بس اطبع سطر التوصية المختصر (من غير ما تستنّى).
     - **إمتى توصي بالوقف؟** الهدف اتحقق، أو السقف خلص، أو وقفة إجبارية بعد خسارتين، أو مفيش تحسّن ملموس/الدرجة بتتراجع رغم الجولات، أو اللي فاضل مشاكل محتاجة قرار من المستخدم (نطاق/هوية).
     - **إمتى توصي بالاستكمال؟** فيه مؤشرات ضعيفة/blockers واضحة قابلة للإصلاح، وفيه ميزانية جولات، والجولات السابقة بتحسّن الدرجة.

**ملاحظة:** لو `config.json`/الـ rubric/الـ panel/المهارات اتغيروا في نص الـ climb → لازم baseline مزدوج جديد على آخر نسخة محفوظة قبل أي مقارنة.

## الخطوة 5 — التقرير والختام

1. `node "<skill-dir>/scripts/council.mjs" report .oumara/ui-rating/<slug>` → يبني `report/index.html` من واجهة Vue المبنية في `report-app/dist` (**عربي RTL افتراضي + إنجليزي LTR**، ثيم داكن/فاتح، خط Cairo محلي): نظرة عامة فيها "الدرجة في كل جولة" بخط وشريط مدى + tooltip وفلتر لجنة، KPIs بـ UISet stat، "كل مؤشر في أول وآخر جولة" dumbbell، "كل حاكم..." كروت، مصفوفة حكام × مؤشرات بـ UISet heatmap، الهدف والشروط، **قبل / في النص / بعد** بسلايدر `< >` وفلاتر وفريمات، changelog، **Behavior pass** بجدول الفحوصات، **أدلة مقاسة آلية** (a11y/behavior) لو موجودة، وتفاصيل كل حاكم بملاحظاته وأدلته. **في الوضع السريع:** الدرجات بتظهر بمنزلتين عشريتين، كارت كل مؤشر فيه **نتائج كل مهارة مستقلة** + **النصائح المدموجة بعد إزالة المتكرر** مع مصادرها، والمصفوفة بتبقى **مؤشرات × مهارات مستقلة**. الصور بتتنسخ في `report/assets/` والتقرير ستاتيك/أوفلاين شغال لوحده. لو عدّلت `report-app/` شغّل `npm run build` جواه قبل `report`.
2. افتح التقرير للمستخدم: لو أداة المتصفح المتاحة بتعرض ملفات محلية (زي `browser` tabs open path) استخدمها، وإلا `start` على Windows، وادّيه المسار.
3. ابعت **ملخص شات قصير بالمصري** حسب `references/reporting.md`: القرار النهائي، الدرجات مقابل الهدف، أهم اللي اتغير، المفتوح، ومسار التقرير.
4. **آخر خطوة خالص — اسأل عن مسح الصور والكاش:** شغّل `cleanup-info <dir>` (قراءة فقط) واعرض على المستخدم: **إجمالي الحجم + مكان كل فئة + عدد الملفات**:
   - `temp`: حزم الحكام المعزولة (نسخ الصور) ومجلدات التصوير المؤقتة — مسحه آمن.
   - `evidence`: صور الأدلة الأصلية في `rounds/*/evidence` — مسحها يسيب التقرير شغال لكن يمنع إعادة التحكيم من غير تصوير جديد.
   - `report/assets`: سيبة — لو اتمسح صور التقرير تختفي.
   اسأله صراحةً: «نمسح الصور والملفات المؤقتة اللي مش محتاجينها تاني؟ (الحجم: …، المكان: …، العدد: …)». **متمسحش حاجة غير بعد موافقته الصريحة**، وساعتها شغّل `cleanup <dir> --scope temp|evidence|all --yes` وبلّغه اللي اتمسح.
5. سجّل في ذاكرتك/المشروع لو طلب المستخدم (اختياري). لو المستخدم رجع بعدين → شغّل `councils <projectRoot>` (لو فيه أكتر من مجلس) ثم `status <dir>` وكمّل من `next` بالظبط؛ ولو طلب يبدأ من الأول أو نسخة جديدة اسأله وطبّق خطوة 0 (بند 5).

## الـ CLI — مرجع سريع

| الأمر | الوظيفة |
|---|---|
| `doctor` | فحص المتاح + اقتراح كراسي |
| `councils [projectRoot]` | قراءة فقط: المجالس الموجودة في `.oumara/ui-rating` مع الحالة/المرحلة/الخطوة الجاية — للسؤال: استكمال ولا مسح ولا نسخة جديدة |
| `init <dir> --config <file>` | تهيئة مجلس جديد (`--force` يمسح مجلس قديم في نفس المجلد ويعيد من الأول بعد موافقة صريحة، `--new-copy` يسيب القديم وينشئ `<dir>-2`) |
| `reset <dir> --yes` | مسح المجلس بالكامل للبدء من الأول (بعد موافقة المستخدم الصريحة فقط) |
| `inventory <dir> [--root <projectRoot>]` | فحص المشروع (ستاك/راوتس/مكونات/توكنز/سكربتات) → `inventory.json` وبيتنسخ لحزم حكام المهارات |
| `prepare <dir> <round> --evidence <dir>` | حزمة حكام عمياء + صور محايدة + مهام + مقارنة (لـ `00b` بدون `--evidence`). **سريع:** `choiceTasks` (اختيار لكل مؤشر) + `scoreTasks` (حكام الصور) |
| `expand <dir> <round>` | **سريع فقط:** تحويل اختيار كل مؤشر (مهارة واحدة أو أكتر) إلى `skillTasks` — طلبات مهارات مستقلة معزولة لكل (مؤشر × مهارة) + `pendingChoices` |
| `measure <dir> <round> --kind a11y\|behavior --file <json>` | إرفاق أدلة مقاسة آلية (اختياري لكن موصى به) لحكام المهارات |
| `progress <dir> <round>` | قراءة فقط: مين خلص ومين لسه من الحكام (للتحديث اللحظي المختصر) |
| `ingest <dir> <round>` | تجميع + تحقق schema + summary |
| `noise <dir>` | هامش الضوضاء من 00 و 00b |
| `diff <dir> <round>` | فرق الدرجات مقابل آخر نسخة محفوظة |
| `decide <dir> <round> --changes "…"` | keep/revert آلي + تحديث الحالة |
| `behavior <dir> <round> --file <json>` | تسجيل Behavior pass |
| `dismiss <dir> --round R --seat S --criterion C --title "…" --reason "…"` | استبعاد blocker بعد التحقق |
| `target <dir>` | فحص الهدف/الأرضية/blockers/gaps/behavior/السقف |
| `status <dir>` | فين وقفت بالظبط (`stage` + `inProgress`) + الخطوة الجاية (`next`) للاستكمال من غير إعادة |
| `report <dir>` | تقرير تفاعلي ثنائي اللغة (عربي RTL / إنجليزي LTR) من `report-app/dist` |
| `cleanup-info <dir>` | قراءة فقط: حجم/مكان/عدد الملفات القابلة للمسح (temp / evidence) + حجم صور التقرير اللي تتسيب |
| `cleanup <dir> --scope temp\|evidence\|all --yes` | مسح الملفات المؤقتة بعد موافقة المستخدم الصريحة فقط |

## المؤشرات العشرة (ثابتة — التفاصيل والـ anchors في `rubric.md`)

`hierarchy` التسلسل البصري · `layout` التخطيط والمسافات · `typography` الخطوط والقراءة · `color_theme` الألوان والتباين والثيمات · `consistency` الاتساق وهوية النظام · `behavior` السلوك والاستجابة والمتانة · `affordance` وضوح الإجراءات والتنقل · `copy_rtl` الكتابة والـRTL والمحتوى · `a11y` إمكانية الوصول المرئية · `responsive` التجاوب عبر المقاسات.

## بنية المهارة

```
oumara-ui-ux-rating/
  SKILL.md
  references/  rubric.md · arabic-egyptian.md · capture-matrix.md · evidence-tools.md · skill-bench.md ·
               fix-routing.md · reference-sources.md · council-operations.md · reporting.md
  assets/      brief-template.md · compare-brief-template.md · judge-score-image.md · judge-score-skill.md ·
               judge-compare-image.md · config.example.json
  scripts/     council.mjs · inventory.mjs · selftest.mjs
  report-app/  Vue 3 + shadcn-vue + UISet + UI SDK + Lucide Vue + Vue Router 4 (المصدر + dist المبني)
```
