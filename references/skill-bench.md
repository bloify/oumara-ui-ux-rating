# Skill bench — كراسي حكام المهارات والـ MCPs

في وضع "المهارات" (أو اللجنة المزدوجة)، الحاكم مش موديل بيتفرج على صورة: هو **subagent مستقل** بيحمّل مهارة/أكتر، ويقيّم المنتج بقواعدها — من الكود، التطبيق الشغال، القياسات، والصور كدليل لما المستخدم شايفه. كل الكراسي بتطلع **نفس JSON**؛ كراسي المهارات بتغطي الـ**9 مؤشرات التانية** (`layout` المدموج، `typography`، `color_theme`، `consistency`، `behavior`، `affordance`، `copy_rtl`، `a11y`، `responsive`)، و**`overall_look`** (وزن ×2) ليه حاكم/حكام شكل عام مستقلين بـ **impeccable فقط** (مش من الـ `seats`) — والحسبة/الضوضاء/keep-revert/التقرير شغالين على الـ10 كلهم. كل حزم حكام المهارات والشكل العام فيها كمان **مكتبة الأنماط المعزولة** (`patterns/`) لغرض `patternGaps`.

> **إلزامي — impeccable أولًا:** أي مجلس فيه لجنة مهارات لازم تكون `impeccable` (>= 4.13.16، تثبيت عالمي) مثبتة ومفعّلة؛ `doctor` بيفحصها و`init` بيرفض بدونها (ما عدا لجنة صور فقط). كل حاكم مهارة (وكمان كل worker) يحمّل `impeccable` ويطبّق الأوامر المرتبطة بمؤشراته فوق مهاراته التخصصية، وكل جولة لازم يكون فيها بوابة `detect + audit + critique` مسجلة بـ `gate` وموجودة في حزم الحكام (`impeccable/gate.json` + `impeccable/critique.md`). التفاصيل الكاملة والتوزيع والـ JSON schema في `references/impeccable-gate.md`.

## 1) اكتشاف المتاح عند المستخدم

قبل ما تقترح أي كرسي:

1. شغّل: `node "<skill-dir>/scripts/council.mjs" doctor` — بيدور على المهارات المثبتة في `~/.claude/skills`, `~/.agents/skills`, `~/.codex/skills`, `~/.opencode/skills`, `~/.config/opencode/skills` وبيرجّع المتاح + الاقتراحات.
2. بص في قائمة المهارات/الأدوات الحية في الجلسة: Playwright/browser MCPs؟ أدوات قياس؟ أدوات emulator؟ أي MCP لموديلات/حكام؟
3. **اعرض على المستخدم الكراسي المقترحة بالمهارات المتاحة عنده فعلاً**، واقترح 3–5 كراسي. لو مهارة أساسية مش موجودة، قول كده واستخدم بديل متاح أو أكمل بالـ rubric + مهارة عامة. **ممنوع تثبيت مهارة/MCP من غير موافقة.**
4. **لو فيه مهارات مقترحة ناقصة (`suggestedSeatsMissing`):** اعرض على المستخدم في سطرين: المتاح، والناقص، واخيّره:
   - **يثبّت الناقص:** بموافقة صريحة، وبأداة `find-skills` (`npx skills find "<query>"` للبحث، `npx skills add <package>` للتثبيت من مصدر موثوق) أو من المصدر اللي المستخدم يحدده (GitHub repo/مجلد). بعد التثبيت أعد `doctor` وشوف المهارة ظهرت في `benchAvailable` وبعدين كمّل الـ config.
   - **يكمّل بالمتاح:** ابنِ الكراسي من المهارات المثبتة فقط (ممكن كرسيين بدل 4، أو كراسي أقل تغطية)، والباقي يكون حكام صور. لو مفيش أي مهارة مناسبة متاحة → لجنة صور فقط (أو connector يدوي لحاكم مهارة).
   - **لجنة صور فقط.**
   - **ممنوع** تأليف أمر تثبيت لمهارة مش عارف مصدرها، أو تشغيل `npx skills add` من غير موافقة، أو تفعيل MCP/حساب/مفتاح بنفسك. التثبيت لازم يحصل **قبل `init`** (الكراسي والمهارات مجمّدة بعد كده؛ أي تغيير بعد البدء = baseline مزدوج جديد).

> `doctor` بيجمع المهارات المثبتة من المسارات الخمسة دي (`~/.claude/skills`, `~/.agents/skills`, `~/.codex/skills`, `~/.opencode/skills`, `~/.config/opencode/skills`) ويطبع في الـ JSON: `benchAvailable` (الموجود من بنك الكراسي)، `benchMissing`، `suggestedSeats` (المتاح لكل كرسي)، `suggestedSeatsMissing` (الناقص لكل كرسي)، `referenceSkills` (مهارات المراجع المتاحة زي `oumara-visual-references` و`awesome-design-md` و`diagram-design`)، `workflowSkills`/`workflowMissing` (مهارات سوبر باورز المتاحة للـ orchestrator والـ workers مش للحكام)، و`installHint`. استخدم الناتج زي ما هو قبل ما تعرض الكراسي على المستخدم — متخمّنش وجود مهارة مش في القائمة.

## 2) الكراسي الافتراضية (4 كراسي)

| الكرسي (id مقترح) | المهارات (المتاح منها) | المؤشرات اللي يملكها |
|---|---|---|
| **Craft & System** (`skill-craft`) | `ui-polish`, `design-tokens`, `ui-ux-pro-max`, `unslop`, `awesome-design-md`, `no-ui-slop` (+ `impeccable` الإلزامية لكل الكراسي) | `layout` (مدموج hierarchy+layout)، `typography`, `color_theme`, `consistency` |
| **Overall Look** (`ov-1..N` — مش من `seats`) | `impeccable` فقط | `overall_look` (وزن ×2 — بعد الحكام العاديين) |
| **Behavior & States** (`skill-behavior`) | `ux-check`, `ui-ux-active`, `ui-ux-passive`, `motion`, `review-animations` | `behavior`, `affordance` |
| **Arabic, RTL & Copy** (`skill-arabic`) | `arabic-ui`, `rtl-ui`, `dualkit-rtl-layout`, `dualkit-type-pairing`, `dualkit-bilingual-copy`, `ux-writing`, `taste-copywriting` | `copy_rtl` + جزء الخطوط العربية (يتسجل ضمن `typography` مع كرسي Craft) |
| **Access, Responsive & Robustness** (`skill-access`) | `mobile-native`, `web-design-guidelines`, `allyward`, `break-ui` | `a11y`, `responsive` + جزء المتانة (ضمن `behavior`) |

**توزيع المؤشرات لازم يغطي الـ 10 كلهم** (الـ CLI يرفض لو مؤشر مش مملوك). لو كرسي مشترك في مؤشر (زي `typography` أو `behavior`)، المؤشر ياخد متوسط درجات الكراسي اللي بتملكه — وده مفيد (تقاطع خبرة). لما توزّع، خلي الملكية واضحة في `config.seats[].owns` وما تكررهاش بلا داعي.

### بدائل حسب العدد
- **3 كراسي:** ادمج العربي داخل Craft (أو Access)، وخلي Behavior مستقل.
- **5 كراسي:** افصل **Visual Craft** (`ui-polish` + `design-tokens` → layout/typography/color_theme) عن **Design System & Consistency** (`ui-ux-pro-max`/`impeccable`/`no-ui-slop` → consistency + مراجعة عامة)، أو ضيف كرسي حسب نوع السطح. (المراجعة العامة الشاملة بقت عند حكام الشكل العام `overall_look`.)
- **مهارات حسب السطح:** لو المطلوب فيه جدول/فورم/حوار/تاب/شارت/تاريخ، اربط `ui-ux-table`, `ui-ux-form`, `ui-ux-dialog`, `ui-ux-tabs`, `ui-ux-chart`, `ui-ux-date` بالكرسي الأقرب (Behavior أو Craft) وخلي ملكيتها للمؤشرات ذات الصلة. لو صفحة تسويقية/لاندنج: `design-taste-frontend`, `minimalist-ui` للكرسي البصري (بس بحذر: دي مهارات لاندنج مش أدمن/تطبيقات).

### إرفاق المهارات حسب السطح (auto-attach):

القاعدة: كل سطح في `config.scope.surfaces` (أو `manifest.items[].kind` / `surface`، و`project-inventory.json` لو موجود) يطابق نوعه مهارة إضافية تُرفق بالكرسي الأقرب. **يسجَّل الإرفاق في `seat.skills` قبل `init`** — الإعدادات مجمّدة بعد كده، وأي تغيير = baseline مزدوج جديد (شوف §5).

| نوع السطح (`kind` / `surface`) | المهارات الإضافية للكرسي |
|---|---|
| جدول / قائمة بيانات (`table`) | `ui-ux-table` |
| فورم / حقول إدخال (`form`) | `ui-ux-form` |
| حوار / مودال (`dialog`, `modal`, `popup`) | `ui-ux-dialog` |
| تابات (`tabs`) | `ui-ux-tabs` |
| شارت / داشبورد (`chart`, `dashboard`) | `ui-ux-chart` + `dashboard-pro` (+ `diagram-design` لو فيه رسومات بيانية/مخططات مخصصة) |
| حقول تاريخ / وقت (`date`, `date-range`) | `ui-ux-date` |
| لاندنج / صفحة تسويقية (`landing`, `marketing`) | `design-taste-frontend` + `minimalist-ui` — **واحد منهن في نفس الكرسي** (قاعدة التعارض في §5) أو افصلهما في كرسيين (+ `taste-copywriting` لكرسي الكوبي) |
| تطبيق موبايل / Expo (`mobile`, `expo`) | `mobile-native` + مهارة `expo-*` المناسبة (`expo-router`, `expo-ui`, `expo-animation`…) |
| لوحة تحكم عربية (`dashboard`, `ar`) | `dashboard-pro` + `rtl-ui` |

لو السطح مش في الجدول، سيب الكرسي على مهاراته الافتراضية (§2) وسجّل «لا إرفاق إضافي» في الـ brief. الإرفاق بيخص الكرسي فقط — مبيغيّرش `owns` ولا يضيف مؤشر مش مملوك.

### مهارات إضافية في البنك (للإرفاق حسب الحاجة):

متاحة عند المستخدم وتُقترح ضمن الكراسي/الإرفاق لما السطح يستدعيها — **مش إلزامي تحمّلها كلها في كل كرسي**:

| المهارة / الأداة | متى تُرفق |
|---|---|
| `allyward-browser-audit` | تدقيق a11y بعد التنفيذ + فصل القياسات الحتمية عن الحكم البصري (كرسي Access) |
| `unslop` | مراجعة علامات الـ slop (spacing/color/icons/copy/type/layout/details/motion) + `references/rtl.md` على أي صفحة عربية — يُرفق مع Craft أو مع worker الإصلاح (مش بديل عن `design-taste-frontend` في نفس الكرسي) |
| `taste-copywriting` | كتابة/مراجعة نصوص الواجهة (landing, buttons, errors, empty states) — كرسي `copy_rtl` أو worker |
| `diagram-design` | أي رسمة/مخطط (architecture, flow, ERD, timeline, Sankey, org chart…) كـ HTML+SVG بهوية المشروع مع helper scripts للتحقق/التصدير/الاستيراد — للـ worker أو حاكم Craft عند وجود رسومات |
| `awesome-design-md` | مكتبة 134 brand DESIGN.md (Stitch format) لاستخراج توكنز/قواعد هوية حقيقية — **للـ worker/الإصلاح فقط** (مش داخل حزم الحكام — شوف `reference-sources.md`) |
| `dualkit-gulf-formats` | عملة/تاريخ/أرقام الخليج (AED/SAR/…) في `copy_rtl` |
| `dualkit-convert` | تحويل كبير ثنائي اللغة (عربي/إنجليزي) — للـ worker في مرحلة الإصلاح مش للتقييم |
| `animate-expo` / `expo-animation` | حركة و Gestures في تطبيق Expo (كرسي Behavior/موبايل) |
| `shadcn-ui-mcp-server` | مكوّنات ويب جاهزة (تركيب مكوّن جاهز) — MCP، يتستخدم بـ `connector:"mcp"` وبإذن فقط |

### مهارات سير العمل (Superpowers v7.1.0) — للـ orchestrator والـ workers، مش كراسي حكام

`using-superpowers`, `brainstorming`, `writing-plans`, `executing-plans`, `subagent-driven-development`, `dispatching-parallel-agents`, `using-git-worktrees`, `test-driven-development`, `systematic-debugging`, `requesting-code-review`, `receiving-code-review`, `verification-before-completion`, `finishing-a-development-branch`, `writing-skills`, `diagnosing-superpowers`.

- **استخدمها في تشغيل المجلس نفسه:** `brainstorming` قبل ما تحسم شكل جولة إصلاح كبيرة، `writing-plans`/`executing-plans`/`subagent-driven-development` لتقسيم workers، `using-git-worktrees` للعزل (v4 worktrees موجودة كذلك)، `test-driven-development`/`systematic-debugging` للـ workers، `verification-before-completion` قبل `verify`/`decide`، `requesting-code-review`/`receiving-code-review` للمراجعة، `finishing-a-development-branch` قبل الدمج/الإغلاق.
- `doctor` بيطبع المتاح منها في `workflowSkills` والناقص في `workflowMissing` — **مش شرط** لتشغيل المجلس، لكنها متاحة ومستحسنة للـ workers.

## 3) إزاي يشتغل كرسي المهارة (إلزامي في prompt)

- الحاكم يحمّل مهاراته الأول (أداة المهارات عند الـ harness أو قراءة `SKILL.md` بتاعتها)، **ويبدأ بـ `impeccable` الإلزامية** ويطبّق الأوامر المرتبطة بمؤشراته (من `references/impeccable-gate.md` §2) فوق مهاراته التخصصية. لازم يقرأ `impeccable/gate.json` + `impeccable/critique.md` جوه حزمته، ويكتب كائن `impeccable` (`skill`, `version`, `commands`, `findings`, `gateReviewed: true`) في ردّه — الـ ingest يرفض من غيرها.
- يقرأ `brief.md` و`rubric.md` والـ manifest والصور (اللي في حزمته المعزولة `judging/<token>/seats/<seat>/`).
- يفحص **الكود** (read-only) و/أو **التطبيق الشغال** (`baseUrl` + `runCommand` من الـ config) بأدوات read-only (متصفح/Playwright/MCP/أوامر قراءة) عشان يجيب دليل: `ملف:سطر`، `selector`، قياس، أو اسم صورة.
- **ممنوع** يعدّل كود، يثبت حزم، يعمل commit، يقرأ `state.json`/الجولات/الحكام التانيين/`git log|diff|show`. هو أعمى عن الهدف ورقم الجولة.
- يقيّم **المؤشرات المملوكة له بس**؛ أي حاجة برّاها تروح في `gaps` أو الملاحظة.
- **قاعدة الأثر:** أي خصم لازم يترجم لأثر على المستخدم. "hex hardcoded" مش مشكلة لو مفيش أثر ظاهر؛ "زرّين أساسيين بشكلين مختلفين في نفس المسار" مشكلة.
- لو التطبيق مش شغال أو المهارة ناقصة أو حاجة مش قابلة للتحقق: يكمّل بالمتاح ويسجّل `gaps` — **بدون تخمين**.
- ملاحظات عن العربي/الـ RTL: يقتبس النص حرفياً ويراجع `arabic-egyptian.md`.

### دليل المشروع والأدلة المقاسة في حزمة الحاكم:

- `prepare` بيحط `project-inventory.json` و`measured/*.json` جوه **حزمة كل كرسي مهارة بس** (`judging/<token>/seats/<seat>/`) — الناتجين بتاعين `council.mjs inventory` و `council.mjs measure`. `project-inventory.json` فيه جرد الستاك/الملفات/الأسطح/أوامر التحقق؛ `measured/*.json` فيه قياسات موضوعية (تباين، أحجام أهداف لمس، أطوال حركة، فحوصات a11y وسلوك). جولة `00b` بتاخد نسخة طبق الأصل من `measured` بتاع `00`.
- **حكام المهارات يبدأوا بـ `project-inventory.json`** عشان يعرفوا إيه موجود قبل ما يفتحوا الكود، ويستخدموا `measured/*.json` كأدلة موضوعية (مش كدرجات جاهزة) — كل قياس يُنقل في `evidence` مع اسم الملف/`selector`/`ملف:سطر`. فحوصات a11y/السلوك تُقرأ مع `references/evidence-tools.md` (دليل الأدوات وحدود كل قياس).
- **حزم حكام الصور مفيهاش `measured` ولا `project-inventory.json` أصلاً** — فيها الصور والـ manifest والـ brief والـ rubric و(في جولات المرشحين) `compare/` بتاعها بس، عشان يفضلوا أعمياء عن الكود والقياسات.
- لو `inventory`/`measure` مش متشغّلين أو الملفين مش موجودين: حاكم المهارة يكمّل بالكود والتطبيق الشغال ويسجّل غياب الدليل المقاس في `gaps` — **بدون تخمين**.

## 3ب) الوضع السريع (quick) — كراسي المهارات

- الـ `seats` في الـ config بتفضل نفس البنية (skills + owns) لكن دورها في الوضع السريع standard إنها **مصادر المهارات**: كل مؤشر من الـ9 لازم يكون له مهارة واحدة على الأقل ضمن skill seats النشطة (`quickPools`). المجموعات بتتكوّن حسب `indicatorsPerJudge` (2–5، الافتراضي 2 — الأفضل للدقة): (layout+responsive)، (typography+copy_rtl)، (color_theme+consistency)، (behavior+affordance)، (a11y)؛ والـ pool بتاع المجموعة = اتحاد مهارات مؤشراتها (`init` بيرجّع `quickGroups`). `overall_look` مش في المجموعات — ليه حاكم الشكل العام.
- في **Super Quick** (`quickVariant: "super"`) الكراسي بقت افتراضية: `superQuickJudges` (1–3، افتراضي 1) كراسي شاملة لكل لجنة نشطة، كل واحد يملك الـ**9 مؤشرات**؛ حكام المهارات يحمّلون الحزمة الثابتة `superQuickSkills` (افتراضي `ui-ux-pro-max` + `ui-polish` + `allyward` + `arabic-ui`) + `impeccable` الإلزامية + مكتبة الأنماط، وحكام الصور لا يحمّلون مهارات لكن بيعملوا مقارنة A/B العمياء جوه نفس الطلب. **`overall_look` دايمًا حاكم/حكام شكل عام منفصلين** (`overallJudges`، افتراضي 1، impeccable فقط) بعدهم عن طريق `overall <dir> <round>`. مفيش `quickGroups` ولا `quickPools` في Super Quick.
- **حاكم المجموعة** (جلسة مستقلة لكل مجموعة مؤشرات): يقرأ `judge-quick-choice.md` ويختار مهارة واحدة أو أكتر من `pool` المجموعة مرة واحدة في الجولة (`out/choice.json` فيه `criteria` = مؤشرات المجموعة + `skills`). الاختيار ده مش درجة (ومش مطلوب منه `impeccable` block؛ لكنه يقدر يقرأ `impeccable/gate.json` المساعدة في الاختيار).
- **`impeccable` في السريع:** إلزامية فوق كل طلب مهارة (`judge-quick-skill.md`) بغض النظر عن المهارات المختارة؛ كل task لازم يرجّع كائن `impeccable` بالنفس.
- **`expand`** بيولّد لكل (مجموعة × مهارة مختارة) حزمة معزولة (`judge-quick-skill.md`): مهارة واحدة، مجموعة مؤشرات (2 افتراضيًا)، نفس `brief.md`/`rubric.md`/`shots`/`measured`/`project-inventory.json`. كل حزمة تتشغّل في **طلب/جلسة مستقلة** ومتعرفش أي مهارة تانية اتسألت ولا ردّت إيه، وترجّع `scores` لكل مؤشر في المجموعة.
- الـ `ingest` بيجمع لكل مؤشر في المجموعة: درجة المؤشر = **المتوسط العشري** لدرجات المهارات (0.5 خطوات لكل مهارة، المتوسط منزلتين)، و`bySkill` بكل نتيجة، و`mergedSuggestions` للنصائح بعد إزالة المتكرر ودمج المتشابه مع `sources`. حاكم المجموعة = وحدة حكم واحدة في الملخص والتقرير.
- **حكام الصور في الوضع السريع:** حاكم مستقل لكل مجموعة مؤشرات (`q-image-<group>`) بياخد نفس حزمة الصور الكاملة ومهمته تقييم كل مؤشرات مجموعته؛ مفيش مقارنة عمياء.
- الـ prompt بتاع حاكم المجموعة وحاكم/مهارة الوضع السريع في `assets/judge-quick-choice.md` و`assets/judge-quick-skill.md`.

## 4) دعم المهارات والـ MCPs المتاحة (connectors)

### أ) تصوير/فحص (main agent + skill judges)
اختار من المتاح في الجلسة حسب المنصة:
- **ويب:** Playwright MCP / `playwright-cli` / `browser` tools / `chrome-devtools` / `webapp-testing`.
- **موبايل (Expo/RN/Android/iOS):** `agent-device` مع `android-emulator` أو `ios-simulator`، أو `eas-simulator` للسحابة.
- **فحص وصول/قياسات:** `allyward` + `allyward-browser-audit` (Check/browser audit لو متاح)، axe عبر المتصفح، DOM measurements.
- **أصول/أيقونات:** `icons8` / `ouch` / `asset-check` لو متاح — للاقتراحات مش للتقييم.
- **مراجع ذوق (اختياري وبإذن):** `design-inspiration`, `awwwards`, `Mobbin` MCP، و`oumara-visual-references` — للإلهام في **مرحلة الإصلاح** و«نظرة السوق» الاختيارية في التقرير فقط. **ممنوع** تدخل حزم الحكام أو الدرجات. التفاصيل والحدود القانونية في `references/reference-sources.md`.

**ممنوع** تفعّل/تضيف MCP جديد أو تثبت حزم من غير موافقة صريحة من المستخدم.

### ب) connectors الحكام (في `config.seats[].connector`)
- `subagent` (الافتراضي): الإيجنت الأساسي يشغّل subagent جديد لكل حاكم لكل جولة بأمر يقرأ `task.md` بتاعه (جوه حزمته المعزولة) ويكتب في `out/result.json`.
  - OpenCode: أداة `subagent`/task بنوع agent وموديل مناسب؛ **جلسة جديدة كل مرة**.
  - Claude Code/غيره: Task/subagent بنفس الشرط.
- `manual`: لو مفيش وسيلة تشغيل تلقائي أو المستخدم عايز حاكم خارجي/بشري: **مجلد حزمة الحاكم** `judging/<token>/seats/<seat>/` هو "المجلد اللي تسلّمه للحاكم" (مفيش فيه حاجة لحاكم تاني)؛ الحاكم يقرأ `task.md` ويكتب JSON في `out/result.json` (وللمقارنة: `compare/out/result.json` جوه `compare/` بتاعته). الـ CLI يجمّعها عادي.
- `mcp`: لو عند المستخدم MCP/أداة بتشغّل موديل أو agent (أو API عبر CLI/MCP). الإيجنت الأساسي:
  1. يجهّز الحزم (prepare).
  2. يقرأ `task.md` (من `packageDir` بتاع الحاكم) ويبعته للأداة الخارجية (مع الصور/المسارات من حزمته هو حسب ما الأداة تتطلب).
  3. يحفظ الرد JSON (بعد التأكد إنه valid) في `out/result.json` بتاعه، أو `compare/out/result.json` بتاع المقارنة.
  4. يكمل `ingest` عادي.
  **أي مصدر حكام خارجي لازم يخرج بنفس الـ schema** — مفيش استثناءات. لو الأداة ما بترجعش JSON نظيف، الإيجنت الأساسي يطلب منها تاني أو يسجّل الحاكم pending (ممنوع يتألّف رد مكانه).

**مهم:** الـ CLI مش بينده MCP بنفسه. هو بيجهّز الحزم، بيتحقق، بيحسب، وبيرندر. النداء نفسه بيحصل من الإيجنت الأساسي بالأداة المتاحة.

## 5) قواعد الجودة للكراسي

- **كرسي = مهارات + مؤشرات مملوكة.** متحطش مهارتين متعارضتين في نفس الكرسي (زي `design-taste-frontend` مع `minimalist-ui`). لو المستخدم عايز حاجة منهم، خليهم في كراسي منفصلة أو اختار واحد.
- **التجميد:** نفس الكراسي ونفس المهارات ونفس الملكية طول الـ climb. أي تغيير = baseline مزدوج جديد.
- **الاستقلالية:** الكراسي ما تشوفش نتائج بعضها، ولا حتى أسماء بعض في الـ prompt (إلا اللي في config).
- **التكلفة:** 4 كراسي مهارة = 4 نداءات لكل عينة (baseline مزدوج = 8، كل جولة = 4 للـ score + 4 مقارنة عمياء لو فيه لجنة صور). قدّر ده للمستخدم في الـ intake.
- **تعارض المهارات مع تجاوزات المالك:** الـ brief دايماً فيه بند "لا خصم على prefers-reduced-motion". أي مهارة بتقول العكس (زي قواعد motion اللي بتخصم على تقليل الحركة) — التجاوز يعلو.

## 6) ربط الإصلاح بالمهارات

بعد `decide`، الإيجنت الأساسي يحوّل ملاحظات الحكام لـ fix brief ويشغّل worker subagent؛ جدول توجيه المؤشر/نوع العيب ← المهارات اللي يحمّلها الـ worker (وقالب الـ prompt)، موجود في `references/fix-routing.md`.

