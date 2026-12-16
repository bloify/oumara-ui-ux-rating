![OUMARA: UI & UX Rating](docs/assets/hero.svg)

# OUMARA: UI & UX Rating

[![License: MIT](https://img.shields.io/badge/License-MIT-ff7a1a.svg)](LICENSE)
[![Node 18+](https://img.shields.io/badge/Node-18%2B-34d399.svg)](https://nodejs.org)
[![Agent Skill](https://img.shields.io/badge/Agent-Skill-ff7a1a.svg)](#install)
[![Arabic First](https://img.shields.io/badge/Arabic-RTL-0ea5e9.svg)](#arabic)

مهارة للـ AI coding agents (زي Claude Code وOpenCode وCodex) بتقيّم واجهة منتجك وتحسّنها **بجولات عمياء موثوقة**: لجنة حكام جداد كل جولة بيقيّموا الصور والكود، والإيجنت بيصلّح اللي لقوه، والتغيير ما يتقبلش غير لو الأغلبية فضّلته ومفيش حاجة رجعت لورا. في الآخر بتاخد **تقرير تفاعلي ثنائي اللغة (عربي RTL افتراضي + إنجليزي LTR)** بثيم داكن/فاتح، فيه قبل / في النص / بعد، والدرجات، وملاحظات كل حاكم.

المهارة شغّالة على أي لغة برمجة وواجهة، ومحتاجة **Node 18+ بس**. مفيش `npm install` ولا أي dependencies للمستخدم — واجهة التقرير (Vue 3 + shadcn-vue + UISet + UI SDK + Lucide Vue + Vue Router 4) مبنية وجاهزة جوه `report-app/dist`.

**فهرس الصفحة:** [بتعمل إيه](#what) · [وضعين الحكم](#modes) · [المؤشرات](#indicators) · [إزاي بتشتغل](#loop) · [التقرير](#report) · [التثبيت](#install) · [أول تشغيل](#usage) · [أوامر الـ CLI](#cli) · [الإعدادات](#config) · [المهارات والـ MCPs](#companions) · [العربي والمصري](#arabic) · [مشاكل شائعة](#faq) · [المساهمة](#contribute) · [English](#english)

<a id="modes"></a>

## وضعين للحكم: العميق (deep) والسريع (quick)

المهارة بتسألك في الأول تختار وضع الحكم وتشرحلك الفرق. الاتنين فيهم نفس **10 مؤشرات ثابتة**، ونفس الضوضاء و`decide` وBehavior pass والهدف المركّب، والاتنين شغالين للجنتين: **المهارات** و**الصور**.

| | الوضع العميق `"mode": "deep"` (الافتراضي) | الوضع السريع `"mode": "quick"` |
|---|---|---|
| **الحكام** | 3–5 كراسي لكل لجنة؛ كل كرسي بيملك مجموعة مؤشرات ويحمّل كل مهاراته مرة واحدة ويطلع حكم واحد لكل مؤشر | كل حاكم بيشتغل على **مجموعة مؤشرات (2 افتراضيًا؛ من 2 لـ 5)**. في المهارات بيسأل **مرة واحدة في الجولة**: «هتجاوب بمهارة واحدة ولا أكتر؟» وبعدها كل مهارة تجاوب في **طلب مستقل معزول** وتقيّم كل مؤشرات المجموعة؛ وفي الصور حاكم صورة مستقل لكل مجموعة |
| **الدرجة** | درجة الكرسي لكل مؤشر (خطوات 0.5) | **متوسط عشري** (منزلتين) لدرجات المهارات المستقلة لكل مؤشر، مش متقرّب لـ 0.5 |
| **النصائح** | مقترح واحد لكل مؤشر | التقرير يعرض **كل نصائح المهارات** + **النصائح المدموجة** بعد إزالة المتكرر ودمج المتشابه مع مصدر كل نصيحة |
| **التقرير** | مصفوفة حكام × مؤشرات | كارت لكل حاكم مجموعة (فيه كل مؤشراته ونتائج المهارات المستقلة والنصائح المدموجة لكل مؤشر)، ومصفوفة **مؤشرات × مهارات مستقلة**، والدرجات بمنزلتين |

**بعد ما تختار الوضع السريع**، المهارة بتسألك: «كل حاكم يشتغل على كام مؤشر مع بعض؟» — **الأفضل للدقة 2** (الافتراضي)، وممكن من 2 لـ 5. وبتقدر ترشّح عدد حسب هدفك: دقة/جودة → 2؛ سرعة/توفير وطلبات أقل → 3 أو 4. المؤشرات المتقاربة بتتجمع تلقائيًا: **(التسلسل البصري + التخطيط)، (الخطوط + الكتابة والاتجاه)، (الألوان + الاتساق)، (السلوك + وضوح الإجراءات)، (إمكانية الوصول + التجاوب)** — ولو اخترت 3+ بتتوازن المجموعات (مثلاً 3 → 3,3,2,2).

**خطوات الوضع السريع في كل تقييم:** `prepare` (حزم اختيار لكل مجموعة مؤشرات + حزم صور لكل مجموعة) → حكام الاختيار (`choiceTasks`) → `expand` (توليد حزم معزولة لكل مجموعة × مهارة مختارة) → طلبات المهارات المستقلة (`skillTasks`) → `ingest` (المتوسط العشري + `bySkill` + `mergedSuggestions`). التفاصيل الكاملة في [`references/council-operations.md`](references/council-operations.md).

<a id="impeccable"></a>

## طبقة الجودة الإلزامية: impeccable (الإصدار 2.0)

`impeccable` (الحد الأدنى **4.13.16**، ترخيص Apache-2.0، تثبيت عالمي) هي **الطبقة الحاكمة الإلزامية** لأي مجلس فيه لجنة مهارات (`panel: skill` أو `dual`). `doctor` بيفحصها (`requiredSkills.impeccable`) و`init` بيرفض بدونها/لو قديمة — **لجنة صور فقط** هي اللي مسموحة من غيرها.

- **كل حاكم مهارة وكل worker** يحمّل `impeccable` ويطبّق الأوامر المرتبطة بمؤشراته فوق مهاراته التخصصية. الترتيب: `brief + protected + overrides` > `impeccable` > باقي المهارات.
- **بوابة مشتركة لكل جولة مُقيّمة** (00 وكل جولة مرشحة؛ و00b بينسخ أدلة 00): `detect --json` + `audit` (5 أبعاد /20) + `critique` (تقييمين مستقلين A/B + 10 Nielsen heuristics /40) — تتسجل بـ `gate` وتتنسخ في حزم الحكام (`impeccable/gate.json` + `critique.md`).
- **كل رد حاكم مهارة** لازم يحتوي كائن `impeccable` (`skill`, `version`, `commands`, `findings`, `gateReviewed: true`)؛ الـ `ingest` يرفض الناقص.
- **findings P0/P1** من البوابة (بعد تطبيق تجاوزات المالك — زي عدم الخصم على `prefers-reduced-motion` والأداء غير المؤثر) بتمنع `target` لحد الحل أو `dismiss --gate <id> --reason "…"`.
- **التقرير:** جوه صفحة الأدلة والفحوصات قسم محايد «فحص الجودة الشامل» + كارت صغير «فحص الجودة» في Overview + «أدوات الفحص» لكل حاكم، من غير بروز اسم المحرك في العناوين.
- **التوزيع الكامل للأوامر على الـ10 مؤشرات + schema البوابة + واجبات الـ workers:** [`references/impeccable-gate.md`](references/impeccable-gate.md).
- **تغيير الـ rubric/الـ schema لإصدار 2.0:** أي مجلس نشط لازم يعمل baseline مزدوج جديد (00 + 00b) على النسخة الجديدة.

<a id="questions"></a>

## الأسئلة: جولات Grilling واختيارات native

كل سؤال للمستخدم في المهارة (الـ intake، الغموض، اختيار الوضع/المؤشرات، المهارات الناقصة، checkpoint بين الجولات، موافقة المسح) بيتعمل **بمهارة `grilling`** وبشكل جولات — مش رص أسئلة:

- **جولة frontier واحدة كل مرة:** اسأل بس القرارات اللي prerequisites بتاعتها محسومة، رقم كل سؤال، وحط **ترشيح واضح** مناسب لهدف المستخدم فعلًا. استنّى رده، وبعدها الإجابات بتحدد جولة الأسئلة اللي بعدها. مفيش أسئلة متعارضة أو تابعة لقرار لسه ما اتجاوبش.
- **اختيارات native في الإيجنت:** لو الأيجنت فيه أداة أسئلة/اختيارات أصلية (OpenCode `question`، Claude Code `AskUserQuestion`، أو البديل)، الخيارات تظهر كأزرار/قائمة يختار منها المستخدم مش كتابة — الترشيح أول خيار «موصى به» + وصف قصير للفرق. لو مفيش أداة native يرجع لشكل Grilling النصي (❓ Q + ➡️ ترشيح).
- **عربي RTL افتراضيًا** في الأسئلة والخيارات والأجوبة (اللاتيني/الأرقام/الأكواد معزولة)، **وإيموجي وقت الحاجة بس**.
- **شجرة الـ intake:** الجولة 1 الهدف/الأسطح (وشغل قديم لو موجود) → الجولة 2 درجة الهدف/اللجنة/وضع الحكم → الجولة 3 (لو سريع) عدد المؤشرات للحاكم (الترشيح 2 للدقة) أو (لو عميق) الكراسي/الحكام + موديل الحكام + **موديلات التنفيذ (workers)** (الترشيح الافتراضي: `opencode-go/hy4-flash` + `opencode-go/subq-savant-1.4-free` — والمستخدم يختار) + التغطية والمهارات → الجولة 4 تأكيد وتكلفة. التفاصيل الكاملة والقواعد وأمثلة الاستدعاء في [`references/question-playbook.md`](references/question-playbook.md).

<a id="what"></a>

## المهارة دي بتعمل إيه؟

بتقول للـ agent: «قيّم الشاشات دي وحسّنها لحد ما توصل للدرجة الفلانية»، وهو يمشي الخطوات دي:

- **يسألك الأول بالمصري** عن الأسطح اللي عايز تتقيّم (كل الشاشات، أو الـ modals والـ drawers والـ toasts وحالات الـ empty/loading/error والعناصر اللي بتظهر في وقت معين)، وعن الهدف: درجة معينة ولا عدد جولات، وعن الحكام المتاحين
- **يصوّر دليل كامل**: نهاري وليلي، موبايل وتابلت وويب، كل الحالات، وشرائط سلوك (قبل الفعل، أثناءه، بعده)
- **يختار وضع الحكم معاك**: الوضع العميق (كراسي خبراء متعددي المهارات) أو الوضع السريع (كل حاكم على مجموعة مؤشرات — 2 افتراضيًا والأفضل للدقة — ومهارة/أكتر كل واحدة في طلب مستقل + متوسط عشري + نصائح مدموجة)
- **يشغّل لجنة حكام جدد** كل جولة: موديلات بتفهم صور، و/أو agents بيحمّلوا مهارات UI/UX عندك ويفحصوا الكود والتطبيق الشغال، أو الاتنين مع بعض
- **ياخد من كل حاكم** لكل مؤشر: درجة من 10، ملاحظة، مقترح، ودليل
- **يصلّح** اللي الحكام لقوه بـ worker subagents، وبعدها يعيد التصوير والتحكيم بجلسات جديدة
- **يقبل أو يرجّع** كل جولة بقاعدة واضحة وضوضاء محسوبة، مش بمزاج
- **يعمل Behavior pass** حقيقي بالفعل (كيبورد، فوكس، Escape، ريسبونزيف، فشل الشبكة، Undo)
- **يسلّمك تقرير تفاعلي ثنائي اللغة** (عربي RTL / إنجليزي LTR، داكن/فاتح) فيه الصور قبل وبعد والرسومات والملاحظات، ويتحفظ كل حاجة عشان تقدر تكمّل في أي وقت
- **يستكمل من حيث ما وقفت**: لو المشروع فيه شغل قديم، المهارة بتدوّر عليه الأول وبتسألك: تحب **تكمّل على القديم** (من نفس المرحلة بالظبط: حكام ناقصة / ingest / decide / behavior / جولة جديدة / تقرير)، ولا **تمسح القديم وتبدأ من الأول**، ولا **تسيب القديم وتعمل نسخة جديدة** جنبه — ومفيش حاجة بتتمسح غير بموافقتك الصريحة

> [!TIP]
> المهارة مش بتجيب درجات من عندها ومش بتحكم على شغلها. كل درجة بتيجي من حاكم مستقل، وكل حكم لازم يكون معاه دليل.

### ليه مختلفة؟

- **الحكام دايماً جداد وأعمياء**: كل حاكم بياخد حزمة معزولة فيها صوره وملفاته هو بس، من غير رقم جولة ولا هدف ولا درجات سابقة ولا كلام الإيجنت ولا ردود حكام تانيين
- **حزم منفصلة تماماً**: حاكم الصور ما يشوفش كود ولا قياسات ولا inventory، وحاكم المهارة ما يشوفش حزمة غيره
- **الضوضاء محسوبة**: نفس الأدلة بتتقيّم مرتين في البداية، والفرق بينهم هو هامش الضوضاء اللي بيتسامح معاه
- **قرار Keep / Revert آلي**: الجولة اللي تخسر تترجع بالـ commits، وممنوع «ترقيع» الخسارة
- **أدلة مش تقديرات**: لو فيه أدوات قياس متاحة (فحص وصول حتمي، hover census، motion DNA، فحص تدفق) بتتحول لأدلة مقاسة توصل لحكام المهارات
- **عربي أولاً**: الحوار معاك بالمصري، والتقرير عربي RTL افتراضيًا مع تبديل كامل لإنجليزي LTR، والمهارة بتفهم العربي من غير تشكيل

<a id="indicators"></a>

## المؤشرات العشرة الثابتة

كل مؤشر بيتقيّم من **0 لـ 10** بخطوات نص درجة. القواعد والـ anchors كاملة في [`references/rubric.md`](references/rubric.md).

| # | المفتاح | المؤشر | بيسأل عن إيه |
|---|---|---|---|
| 1 | `hierarchy` | التسلسل البصري والتركيز | هل فيه عنصر رئيسي واضح؟ العين تعرف تبدأ منين؟ فيه ازدحام ولا تنافس بين العناصر؟ |
| 2 | `layout` | التخطيط والمحاذاة والمسافات | grid متماسك، محاذاة، مسافات متسقة، مفيش تراكب ولا قص |
| 3 | `typography` | الخطوط والقراءة | مقاسات وتسلسل الخطوط، وضوح العربي، النص الصغير، القص والعناوين الطويلة |
| 4 | `color_theme` | الألوان والتباين والثيمات | تباين النصوص، معاني الألوان، جودة الثيم الليلي، اتساق اللوحة |
| 5 | `consistency` | الاتساق وهوية النظام | نفس العناصر بنفس الشكل والسلوك، الالتزام بالتوكنز، اللمسة النهائية |
| 6 | `behavior` | السلوك والاستجابة والمتانة | استجابة فورية، انتظار وتحميل، نجاح وفشل واسترجاع، أفعال خطرة و Undo، حركة وانقطاع، متانة مع البيانات القصوى |
| 7 | `affordance` | وضوح الإجراءات والتنقل | هل القابل للضغط شكله كده؟ الإجراء الأساسي والثانوي، الرجوع والإغلاق، وضوح الخطوات |
| 8 | `copy_rtl` | الكتابة والـ RTL والمحتوى | جودة النص واتساق اللهجة، صحة الاتجاه، مشاكل bidi، الجمع والقواعد، رسائل الحالات |
| 9 | `a11y` | إمكانية الوصول المرئية | تباين، أحجام أهداف اللمس، فوكس واضح، مش معتمد على اللون لوحده |
| 10 | `responsive` | التجاوب عبر المقاسات | تصرف الشاشة على موبايل وتابلت وويب، مفيش overflow ولا فقدان أولويات |

> [!NOTE]
> مؤشر السلوك محتاج **شرائط سلوك** (إطارين على الأقل: قبل الفعل، أثناءه، بعده). لو المؤشر مالوش دليل، الحاكم يسجّل `gap` وما يخمّنش، والهدف ما يتحققش وفي gap شغال.

<a id="loop"></a>

## إزاي بتشتغل؟

### الصورة الكبيرة

```mermaid
flowchart TD
    A["١. النطاق والهدف"] --> B["٢. تصوير الأدلة"]
    B --> C["٣. تحكيم أعمى"]
    C --> D["٤. قرار الجولة"]
    D -- Keep --> E["٥. Behavior pass"]
    D -- Revert --> F["رجوع الـ commits"]
    E --> G{"الهدف اتحقق؟"}
    G -- أيوه --> H["٦. تقرير تفاعلي عربي/إنجليزي"]
    G -- لسه --> I["جولة جديدة"]
    F --> I
    I --> B
```

### جوه الجولة: مين بيعمل إيه؟

```mermaid
sequenceDiagram
    autonumber
    participant U as المستخدم
    participant A as الإيجنت
    participant W as Worker
    participant J as الحكام
    participant C as council.mjs
    A->>U: أسئلة البداية
    U-->>A: الاختيارات
    Note over A,C: Baseline مزدوج لقياس الضوضاء
    loop كل جولة مرشحة
        A->>W: fix brief + مهارات الإصلاح
        W-->>A: commits + نتيجة التحقق
        A->>C: prepare (حزمة معزولة لكل حاكم)
        A->>J: كل حاكم ياخد حزمته (جلسة جديدة)
        J-->>A: JSON: درجات + ملاحظات + أدلة
        A->>C: ingest ثم decide
        alt Keep
            A->>C: behavior ثم target
        else Revert
            A->>A: رجوع commits الخاسرة
        end
    end
    A->>C: report
    A-->>U: التقرير + ملخص قصير
```

وإنت متابع أول بأول: كل ما حاكم يخلص بيوصلك **سطر واحد مختصر** («✅ الحاكم 1 من 3 خلص — فاضل 2»)، وبعد كل جولة المهارة **تقترح عليك تكمّل ولا تقف** مع توصية وسببها، وتستنّى ردك — إلا لو قلت من الأول «لفّ لحد ما توصل» أو ظبطت `checkpoint: "auto"`.

### الضوضاء: Baseline مزدوج قبل أي مقارنة

الحكام LLM، ودرجاتهم فيها اهتزاز طبيعي. عشان نفرّق بين «تحسّن حقيقي» و«اختلاف مزاج»، المهارة بتقيّم **نفس الأدلة بالحرف مرتين** (`00` و`00b`) بحكام جداد، وبتحسب:

```text
هامش الضوضاء = أكبر فرق بين التقييمين لكل حاكم ومؤشر، بحد أدنى noiseFloor
```

مثال بأرقام حقيقية:

| الحاكم | المؤشر | جولة `00` | جولة `00b` | الفرق |
|---|---|---|---|---|
| Astra | `hierarchy` | 7.0 | 7.5 | 0.5 |
| Kimi | `hierarchy` | 7.5 | 7.0 | 0.5 |
| Astra | `layout` | 6.5 | 6.0 | 0.5 |

أكبر فرق = 0.5، والحد الأدنى `noiseFloor` = 1.0، يبقى **هامش الضوضاء = 1.0**. أي مؤشر ينزل في جولة بعد كده بمقدار **أكبر من 1.0** يتحسب تراجع حقيقي، والنزول لحد 1.0 مسموح.

### القرار: Keep ولا Revert؟

```mermaid
flowchart TD
    S["جولة مرشحة"] --> E{"أدلة جديدة؟"}
    E -- لأ --> X["مرفوضة"]
    E -- أيوه --> R{"تراجع أكبر من الضوضاء؟"}
    R -- أيوه --> RV["Revert"]
    R -- لأ --> I{"أغلبية الصور فضّلت الجديد؟"}
    I -- لأ --> RV
    I -- أيوه --> K{"أغلبية المهارات تحسّنت؟"}
    K -- لأ --> RV
    K -- أيوه --> KP["Keep"]
```

لو لجنة مش موجودة في التشغيل (صور بس أو مهارات بس)، الشرط بتاعها بيتخطّى تلقائيًا.

- **المقارنة العمياء**: صور آخر نسخة محفوظة والنسخة الجديدة تتحط قدام كل حاكم صور بترتيب **A/B عشوائي مستقل لكل حاكم** ومن غير تسمية «جديد» أو «قديم»
- **أغلبية صريحة**: التعادل أو نص اللجنة = رفض
- **Survivors**: لو الجولة فيها إصلاحات منفصلة وقابلة للعزل، الإيجنت يرجّع الخاسر بس ويعيد فحص الباقي كجولة `<n>r` مرة واحدة مقابل نفس النسخة المحفوظة
- **مفيش ترقيع فوق الخسارة**: الجولة اللي تترجع، تغييراتها تترجع بالـ commits

### Behavior pass: فحص حقيقي مش صورة

بعد كل جولة تتقبل، الإيجنت يمشي الفلو المتأثر بالفعل بأدوات المتصفح أو الجهاز ويسجّل `checks.json`:

- كيبورد: Tab لكل عنصر، فوكس ظاهر، فوكس يرجع لمكانه، Escape يقفل الحوار
- hover وpress وdismiss، والأفعال اللي ليها حالات مؤكدة
- resize و zoom 200% والـ RTL من غير قص ولا سكرول أفقي
- العناصر العائمة قرب الحواف، وسط التمرير، ومع الكيبورد الافتراضي
- تحميل بطيء وفشل شبكة وretry، وسلوك Undo والتوستات

### الهدف بيتحقق إمتى؟

> [!IMPORTANT]
> الوصول للهدف قاعدة مركّبة، مش رقم واحد:
> 1. **متوسط اللجنة** (أو اللجنتين في الوضع المزدوج مع `targetRule: "both-panels"`) ≥ الهدف
> 2. **كل مؤشر** ≥ (الهدف − الأرضية) في اللجنة/اللجنتين
> 3. **مفيش blockers نشطة** (blocker حاكم بيتشال بس بـ `dismiss` وسبب موثق بعد التحقق من الدليل)
> 4. **مفيش gaps** (أي فجوة دليل لازم تتسد وتتعاد)
> 5. **Behavior pass = pass** (في الـ climb افتراضياً)

| الإعداد | الافتراضي | معناه |
|---|---|---|
| `target` | مطلوب | درجة الهدف من 0 لـ 10 |
| `floorOffset` | `1.5` | الأرضية = الهدف − الأرضية؛ مفيش مؤشر يقل عنها |
| `maxRounds` | `6` | سقف جولات المرشحة (الجولات `01`, `01r`, `02` …) |
| `pauseAfterLosses` | `2` | وقفة إجبارية بعد جولتين خسارة ورا بعض |
| `noiseFloor` | `1.0` | أقل هامش ضوضاء حتى لو الحكام اتفقوا |
| `targetRule` | `both-panels` في الوضع المزدوج | الهدف والأرضية في اللجنتين، أو `combined` للمتوسط المجمّع |
| `requireBehaviorPass` | `true` في الـ climb، `false` في المراجعة | شرط Behavior pass لتحقق الهدف |
| `checkpoint` | `"ask"` | بعد كل جولة: توصية «نكمّل ولا نقف؟» واستنّاء ردك؛ `"auto"` يكمّل لوحده |

<a id="report"></a>

## التقرير: قبل / في النص / بعد

[![لقطة من التقرير التفاعلي الحقيقي](docs/assets/report-preview.png)](docs/assets/report-preview.png)

*لقطة حقيقية من التقرير اللي بتولده المهارة: تقييم تجريبي لشاشة إتمام الطلب في متجر «لمّة»، 3 جولات مرشحة (اتقبلت، اترجعت، اتقبلت) والنتيجة 8.7 من 10. اضغط على الصورة تفتح بالحجم الكامل.*

التقرير بيتولد في `report/index.html` مع `report/app/` (الحزمة المبنية والخطوط) و`report/report-data.js` و`report/assets/`، ويفضل شغال لوحده أوفلاين من غير إنترنت. دي واجهة **Vue 3** كاملة مبنية بـ **shadcn-vue + UISet (Web Components) + UI SDK + Lucide Vue + Vue Router 4**، وفيها:

- **لغتين واتجاهين**: عربي RTL افتراضي وإنجليزي LTR كامل من قائمة اللغة في الهيدر، مع ثيم داكن/فاتح — والاختيار بيتحفظ. عناوين الصفحات والمؤشرات والقوائم كلها مترجمة؛ كلام الحكام وملاحظاتهم بيفضل بلغته الأصلية.
- **نظرة عامة**: الدرجة الحالية، الهدف، هل اتحقق، والجولات في كروت KPI بـ `uiset-stat`، وملخص سريع للهدف والتقنيات
- **الدرجة في كل جولة**: خط برتقالي للمتوسط وشريط شفاف لمدى الحكام، مع tooltip فيه درجة كل حاكم، وفلتر للجنة (الكل / صور / مهارات)
- **كل مؤشر في أول وآخر جولة**: dumbbell لكل مؤشر من العشرة
- **كل حاكم في أول وآخر جولة**: كارت لكل حاكم بتغييره
- **مصفوفة الحكام × المؤشرات**: heatmap تفاعلي بـ `uiset-heatmap` بألوان البراند، مع تبديل عرض **مخطط / جدول** (والأعمدة بتتعكس تلقائيًا في RTL)
- **الهدف والشروط**: كل شرط أخد ✓ ولا ✗ بنفس القاعدة اللي اتحسب بيها القرار
- **قبل / في النص / بعد**: سلايدر بمقبض `< >` تسحبه أو تستخدم الأسهم، فلاتر (Select) للعنصر/الحالة، فريمات لشرائط السلوك، وصور الجولات الوسيطة، مع تايملاين changelog لكل جولة: اتقبلت ولا اترجعت، إيه اللي اتغير، وليه
- **فحص الجودة الشامل** (جوه صفحة الأدلة والفحوصات): مراجعة تجربة المستخدم /40 بمعايير Nielsen العشرة، تدقيق تقني /20 بأبعاد خمسة، نتائج الفحص الآلي، والملاحظات P0–P3 مع حالة كل ملاحظة (مفتوحة/مستبعدة بالتجاوزات/مستبعدة بموافقة) — من غير بروز اسم المحرك في العناوين + كارت صغير «فحص الجودة» في Overview
- **أدلة مقاسة آلية**: جداول checks وmeasurements بأسماء الأدوات والقياسات، مع JSON خام قابل للفتح
- **Behavior pass**: جدول فحوصات آخر جولة محفوظة
- **تفاصيل الحكام**: تابات للجولات وفلتر للجنة؛ لكل حاكم درجاته وملاحظاته ومقترحاته وأدلته وblockers وgaps، وسبب اختياره في المقارنة العمياء
- **الإعداد والنطاق**: الأسطح والمقاسات والثيمات والحالات، القرارات المحمية، تجاوزات المالك، هامش الضوضاء، وقاعدة الهدف
- **لو المجلس في الوضع السريع**: الدرجات بمنزلتين عشريتين (متوسط عشري)، المصفوفة بتبقى **المؤشرات × المهارات المستقلة**، وكارت كل مؤشر فيه **النصائح المدموجة بعد إزالة المتكرر** (مع مصدر كل نصيحة) و**نتائج كل مهارة لوحدها** (درجة + ملاحظة + مقترح + دليل + ثقة)

والسلايدر شغال فعليًا: اسحب الخط البرتقالي أو استخدم أسهم الكيبورد، وبدّل بين `قبل` و`بعد`:

[![تجربة سحب السلايدر بين قبل وبعد](docs/assets/slider-demo.gif)](docs/assets/slider-demo.gif)

<details>
<summary>رسم توضيحي مبسّط لمكونات التقرير</summary>

![رسم توضيحي لمكونات التقرير](docs/assets/report-wireframe.svg)

</details>

<a id="install"></a>

## التثبيت

### المطلوب قبل ما تبدأ

- **Node.js 18 أو أحدث** (الـ CLI بدون أي dependencies، والتقرير جاي مبني جاهز في `report-app/dist`)
- **agent** بيقرأ ملفات `SKILL.md` ويقدر يشغّل subagents بجلسات جديدة، زي Claude Code أو OpenCode أو Codex-style agents
- **git** اختياري: محتاجينه بس لو عايز commit لكل إصلاح وقدرة على الرجوع
- **مهارات وأدوات إضافية** اختيارية خالص: لجنة المهارات والأدلة المقاسة بيشتغلوا لما تكون متاحة عندك (التفاصيل في [المهارات والـ MCPs](#companions))

### الطريقة الموصى بها: clone جوه مجلد مهارات الـ agent

**Windows (PowerShell):**

```powershell
$skills = "$env:USERPROFILE\.claude\skills"
$name = "oumara-ui-ux-rating"
$url = "https://github.com/bloify/" +
  "oumara-ui-ux-rating.git"
mkdir $skills -Force | Out-Null
git clone $url "$skills\$name"
```

**macOS / Linux:**

```bash
skills="$HOME/.claude/skills"
name="oumara-ui-ux-rating"
url="https://github.com/bloify"
url="$url/$name.git"
mkdir -p "$skills"
git clone "$url" "$skills/$name"
```

### لو بتستخدم harness تاني

- **Claude Code:** `~/.claude/skills/oumara-ui-ux-rating`
- **Codex والوكلاء المشتركين:** `~/.agents/skills/oumara-ui-ux-rating`
- **Codex:** `~/.codex/skills/oumara-ui-ux-rating`
- **OpenCode:** `~/.opencode/skills/oumara-ui-ux-rating` أو `~/.config/opencode/skills/oumara-ui-ux-rating`

عايزها في أكتر من مكان من غير ما تكرر الملفات؟ اعمل junction (Windows) أو symlink (macOS/Linux):

```powershell
$r = "$env:USERPROFILE"
$n = "oumara-ui-ux-rating"
$s = "$r\.claude\skills\$n"
$l = "$r\.agents\skills\$n"
New-Item -ItemType Junction -Path $l -Target $s
$l = "$r\.codex\skills\$n"
New-Item -ItemType Junction -Path $l -Target $s
```

```bash
n=oumara-ui-ux-rating
s=~/.claude/skills/$n
ln -s "$s" ~/.agents/skills/$n
ln -s "$s" ~/.codex/skills/$n
```

### تأكد إن التثبيت تمام

```bash
cd ~/.claude/skills/oumara-ui-ux-rating
node scripts/council.mjs doctor
node scripts/selftest.mjs
```

- `doctor` بيقول لك Node شغال ولا لأ وإيه المهارات المساعدة المتاحة عندك
- `selftest.mjs` اختبار كامل بيعمل كل حاجة في مجلد مؤقت ويسيبه نضيف. لو عدّى هيطبع: `SELFTEST PASSED (17 checks)`

> [!NOTE]
> المهارة مش محتاجة أي MCP أو skill تاني عشان تشتغل. تقدر تبدأ بلجنة صور بس، وبعدين تضيف المهارات والأدوات المتاحة عندك.

<a id="usage"></a>

## أول تشغيل: من الطلب للتقرير

افتح مشروعك في الـ agent واطلب من المهارة كده مثلاً:

> «قيّم شاشة إتمام الطلب في المشروع اللي في `C:\dev\shop` وحسّنها بجولات لحد ما توصل 8.5. عايز لجنة مزدوجة: 3 حكام صور + كراسي مهارات للمهارات المتاحة عندي. غطّي النهاري والليلي، موبايل وتابلت وويب، وكل الحالات والـ popups والـ drawers.»

أول حاجة المهارة هتعملها إنها تستكشف المشروع وتعرض عليك **جرد مرقّم بالأسطح**، وبعدها تسألك كل أسئلة البداية في رسالة واحدة:

| السؤال | مثال للإجابة |
|---|---|
| نطاق الأسطح | «كلهم» أو «1، 3، 5» |
| نوع التشغيل | `climb` (جولات لحد هدف) ولا `review` (تقييم مرة واحدة بدون تعديل) |
| الهدف | الهدف 8.5، الأرضية 1.5، سقف 6 جولات، وقفة بعد جولتين خسارة |
| اللجنة | مزدوجة (صور + مهارات)، 3 حكام صور، و4 كراسي مهارات |
| التغطية | موبايل 390×844، تابلت 820×1180، ويب 1440×900، نهاري وليلي، كل الحالات |
| مهارات ناقصة ومراجع | «ثبّت الناقص» أو «كمّل بالمتاح»، و«عايز مراجع Mobbin تستلهم منها الإصلاحات» |
| قرارات محمية | «اللوجو واللون البرتقالي ممنوع يتغيروا» |

بعد ما توافق، الإيجنت يكتب `config.json` (نموذج كامل في [`assets/config.example.json`](assets/config.example.json)) ويبدأ الشغل. كل حاجة بتتخزن في مشروعك تحت `.oumara/ui-rating/<slug>/`، والتقرير النهائي التفاعلي (عربي/إنجليزي) في `.oumara/ui-rating/<slug>/report/index.html`.

**`.oumara/` عمره ما يترفع على git:** أول ما المجلس يتبني، `init` بيضيفه تلقائيًا في `.git/info/exclude` بتاع المشروع (من غير ما يلمس `.gitignore`)، والـ workers بيعملوا commits بمسارات محددة مش `git add -A`. وفي **آخر الشغل خالص** المهارة تسألك: «نمسح الصور والكاش اللي مش محتاجينها تاني؟» وتقولك الحجم والمكان والعدد قبل أي مسح — ومفيش حاجة بتتمسح غير بموافقتك، وصور التقرير النهائي بتفضل مكانها عشان التقرير يشتغل.

### أوضاع التشغيل

| الوضع | القيمة في `config.json` | بيحصل إيه |
|---|---|---|
| Climb | `"runType": "climb"` | جولات تحسين لحد الهدف أو نفاد السقف، مع keep / revert و Behavior pass |
| Review | `"runType": "review"` | تقييم أعمى مرة واحدة وتقرير، بدون تعديل كود وبدون قرارات جولات |
| لجنة صور | `"panel": "image"` | موديلات بتفهم صور بس |
| لجنة مهارات | `"panel": "skill"` | agents بيحمّلوا مهارات UI/UX ويفحصوا الكود والتطبيق |
| لجنة مزدوجة | `"panel": "dual"` | الاتنين مستقلين، والهدف مطلوب في الاتنين (أو `combined`) |
| Connector | `seats[].connector` | `subagent` (افتراضي)، `mcp` لأداة خارجية، أو `manual` لحاكم بشري/موديل يدوي |

### عندك شغل قديم؟ استكمال / إعادة / نسخة جديدة

لو فتحت المهارة على مشروع فيه مجلد `.oumara/ui-rating/` قديم، المهارة مش هتبدأ من الأول ولا هتمسح حاجة لوحدها. أول حاجة بتشغّل `council.mjs councils <projectRoot>` وتعرض عليك المجالس الموجودة (العنوان، النوع، المرحلة، آخر جولة محفوظة، الجولات المستخدمة/السقف، والخطوة الجاية)، وبعدها تسألك:

| اختيارك | اللي بيحصل |
|---|---|
| **1) أكمل على القديم** | `status <dir>` بيحدد `stage` و`next` بالظبط (حكام ناقصة، ingest، decide، behavior، target، جولة جديدة، report) وتكمّل من نفس النقطة — بدون إعادة baseline ولا جولات خلصت. لو فيه جولة فيها حكام لسه، `progress <dir> <round>` بيقول مين خلص ومين لسه |
| **2) امسح القديم وابدأ من الأول** | بعد تأكيدك الصريح بس: `reset <dir> --yes` (بيمسح المجلس كله: الإعدادات + الجولات + الحكام + التقرير + الصور) وبعدها `init` جديد، أو `init <dir> --config <file> --force` بعد ما تجهّز الإعدادات الجديدة. المهارة بتقولك الحجم والعدد قبل المسح |
| **3) سيب القديم واعمل نسخة جديدة** | القديم يفضل زي ما هو، و`init <dir> --config <file> --new-copy` ينشئ `<dir>-2` (أو `-3`…) فاضية بـ `slug` جديد وتكمّل عليها |

<a id="cli"></a>

## أوامر الـ CLI

```bash
node scripts/council.mjs <command> [args]
```

| الأمر | وظيفته |
|---|---|
| `doctor` | فحص Node والمهارات المتثبتة واقتراح كراسي مهارة |
| `councils [project_root]` | قراءة فقط: المجالس الموجودة في `.oumara/ui-rating` مع `stage`/`keptRound`/`next` — للسؤال: استكمال / إعادة / نسخة جديدة |
| `init <dir> --config <file> [--force \| --new-copy]` | التحقق من الإعدادات وإنشاء الحالة والـ briefs؛ `--force` يمسح مجلس قديم في نفس المجلد ويعيد من الأول (بعد موافقة صريحة)، `--new-copy` يسيب القديم وينشئ `<dir>-2` فاضية |
| `reset <dir> --yes` | مسح المجلس بالكامل للبدء من الأول (بعد موافقة صريحة فقط؛ يرفض المجلدات اللي مش مجلس) |
| `inventory <dir> [--root <project_root>]` | فحص المشروع (ستاك، راوتس، مكونات مصنّفة، ملفات توكنز، سكربتات، أسطح مقترحة) ← `inventory.json` |
| `prepare <dir> <round> --evidence <dir>` | أدلة محايدة + حزمة عمياء معزولة لكل حاكم + حزمة مقارنة A/B مستقلة لكل حاكم صور. **الوضع السريع:** حزم اختيار لكل مؤشر (`choiceTasks`) + حزم حكام الصور (`scoreTasks`) |
| `expand <dir> <round>` | **الوضع السريع فقط:** تحويل اختيار كل مجموعة مؤشرات (مهارة واحدة أو أكتر) إلى `skillTasks` — حزم معزولة لكل (مجموعة × مهارة) + `pendingChoices` |
| `measure <dir> <round> --kind a11y\|behavior --file <json>` | إرفاق دليل مقاس لحزم كراسي/طلبات المهارات بس |
| `gate <dir> <round> --file <gate.json> [--critique-md <md>]` | **إلزامي لوضع المهارات:** تسجيل بوابة الجودة المشتركة (detect + audit /20 + critique /40) ونسخها لحزم حكام المهارات؛ 00b ينسخها من 00 |
| `progress <dir> <round>` | قراءة فقط: مين خلص ومين لسه من الحكام (للتحديث اللحظي المختصر) |
| `ingest <dir> <round>` | التحقق من ردود الحكام وحساب الملخص وحل المقارنة العمياء |
| `noise <dir>` | حساب هامش الضوضاء من `00` و`00b` |
| `diff <dir> <round>` | فرق الدرجات مقابل آخر نسخة محفوظة |
| `decide <dir> <round> --changes "…" --note "…"` | تطبيق قاعدة Keep / Revert وتحديث الحالة |
| `behavior <dir> <round> --file <json>` | تسجيل Behavior pass |
| `dismiss <dir> --round R --seat S --criterion C --title "…" --reason "…"` | استبعاد blocker غلط بعد التحقق منه |
| `dismiss <dir> --round R --gate <findingId> --reason "…"` | استبعاد finding P0/P1 من بوابة الجودة بسبب موثّق |
| `target <dir> [--round R]` | فحص الهدف والأرضية والـ blockers والـ gaps والـ behavior والسقف |
| `status <dir>` | فين وقفت بالظبط (`stage` + `inProgress`) والخطوة الجاية (`next`) للاستكمال من غير إعادة |
| `report <dir> [--open \| --no-auto-open]` | بناء/تحديث تقرير Vue تفاعلي ثنائي اللغة (عربي RTL / إنجليزي LTR، داكن/فاتح) من `report-app/dist` ونسخ الصور. `--open` يسجّل إن التقرير مفتوح عشان بعد كل جولة يتحدّث ويتفتح/يتعمل reload تلقائيًا؛ `--no-auto-open` يلغي الفتح التلقائي |
| `cleanup-info <dir>` | قراءة فقط: حجم/مكان/عدد الملفات المؤقتة القابلة للمسح + حجم صور التقرير |
| `cleanup <dir> --scope temp\|evidence\|all --yes` | مسح الصور والكاش المؤقت بعد موافقتك الصريحة فقط |

مثال تسلسل جولة واحدة (بعد الـ baseline):

```bash
node scripts/council.mjs prepare .oumara/ui-rating/checkout 01 --evidence .oumara/ui-rating/checkout/capture/r01
node scripts/council.mjs measure .oumara/ui-rating/checkout 01 --kind a11y --file a11y.json --source allyward.check
node scripts/council.mjs ingest .oumara/ui-rating/checkout 01
node scripts/council.mjs decide .oumara/ui-rating/checkout 01 --changes "تحسين التباين وتوحيد الأزرار"
node scripts/council.mjs behavior .oumara/ui-rating/checkout 01 --file checks.json
node scripts/council.mjs target .oumara/ui-rating/checkout
```

مثال إضافي للوضع السريع (كل تقييم):

```bash
node scripts/council.mjs prepare .oumara/ui-rating/checkout 00 --evidence .oumara/ui-rating/checkout/capture/r00
# شغّل choiceTasks (حاكم مستقل لكل مجموعة مؤشرات — 2 افتراضيًا) وكتب choice.json لكل مجموعة
node scripts/council.mjs expand .oumara/ui-rating/checkout 00
# شغّل skillTasks (طلب مستقل معزول لكل مجموعة × مهارة) و scoreTasks (حكام الصور لكل مجموعة) ثم:
node scripts/council.mjs ingest .oumara/ui-rating/checkout 00
```

> [!TIP]
> مش محتاج تكتب الأوامر دي بنفسك. دي اللي الإيجنت بيشغلها في الخلفية، وأنت ترد على الأسئلة وتاخد التقرير.

<a id="config"></a>

## الإعدادات (`config.json`)

نموذج كامل جاهز للتعديل في [`assets/config.example.json`](assets/config.example.json). أهم الحقول:

| الحقل | مثال | معناه |
|---|---|---|
| `slug` | `"checkout-screen"` | اسم المجلد تحت `.oumara/ui-rating/` |
| `runType` | `"climb"` | `climb` أو `review` |
| `panel` | `"dual"` | `image` أو `skill` أو `dual` |
| `mode` | `"deep"` | `deep` (الوضع العميق) أو `quick` (الوضع السريع: كل حاكم على مجموعة مؤشرات — 2 افتراضيًا — + طلب مستقل لكل مهارة + متوسط عشري + نصائح مدموجة). 10 مؤشرات في الوضعين وللجنتين |
| `indicatorsPerJudge` | `2` | الوضع السريع فقط: عدد المؤشرات لكل حاكم مجموعة (2–5؛ الافتراضي والأفضل للدقة 2). المهارة بتسألك عنه بعد اختيار الوضع السريع وترشّح عدد حسب هدفك |
| `workerModels` | `["opencode-go/hy4-flash", "opencode-go/subq-savant-1.4-free"]` | موديلات **الـ workers** المنفّذين للإصلاحات — المستخدم يختارها في الـ intake، والترشيح الافتراضي لو سكت هو `hy4-flash` أساسي + `subq-savant-1.4-free` بديل/موازي. (`workerModel` لموديل واحد). منفصلة عن `judgeModel` |
| `judgeModel` | `"opencode-go/deepseek-v4.1-flash"` | اختياري: موديل حكام المهارات (وحكام الاختيار/طلبات المهارات في السريع). يقبل `"provider/model"` أو `{ provider, model, variant, label }`. `prepare`/`expand` بيرجّعوا `model` جاهز في كل task — يتسجّل ويتحدد في `config.json` ومتنزلش لموديل مجاني لو المستخدم طلب المدفوع. اختياري كمان `imageJudgeModel` لحكام الصور في السريع |
| `productBrief` | وصف سطرين للمنتج | سياق محايد بيتحط في الـ brief لكل حكام |
| `project.root` | `"C:/dev/shop"` | مسار المشروع لحكام المهارات |
| `scope.surfaces` | `[{ "id": "checkout", "name": "إتمام الطلب" }]` | الأسطح المختارة؛ أي `surface` في الـ manifest لازم يكون موجود هنا |
| `scope.viewports` | `["mobile", "tablet", "web"]` | المقاسات المغطاة |
| `scope.themes` | `["light", "dark"]` | الثيمات المتاحة |
| `scope.states` | `["default", "loading", "empty", "error"]` | الحالات المطلوبة |
| `protected` | قائمة نصوص | قرارات محسومة ممنوع الحكام يعيدوا فتحها |
| `overrides` | قائمة نصوص | استثناءات من الخصم (زي ملاحظات الأداء) |
| `seats` | قائمة حكام | لكل حاكم `id` و`kind` (`image` أو `skill`) و`label` و`connector` و`model`/`maker` و`skills` و`owns` |

أقل إعداد صالح للجنة مزدوجة (حاكم صور واحد + كرسي مهارة واحد). غيّر `project.root` لمسار موجود عندك، لأن الـ CLI بيتحقق منه:

```json
{
  "slug": "checkout-screen",
  "title": "تقييم شاشة إتمام الطلب",
  "runType": "climb",
  "panel": "dual",
  "productBrief": "متجر إلكتروني مصري؛ شاشة إتمام الطلب فيها العنوان والدفع والملخص.",
  "project": { "root": "C:/dev/shop", "baseUrl": "http://localhost:3000", "runCommand": "npm run dev" },
  "scope": {
    "surfaces": [{ "id": "checkout", "name": "إتمام الطلب" }],
    "viewports": ["mobile", "tablet", "web"],
    "themes": ["light", "dark"],
    "states": ["default", "loading", "empty", "error"],
    "locales": ["ar"]
  },
  "target": 8.5, "floorOffset": 1.5, "maxRounds": 6,
  "seats": [
    { "id": "img-astra", "kind": "image", "label": "Astra" },
    { "id": "skill-craft", "kind": "skill", "label": "Craft & System",
      "skills": ["ui-polish", "design-tokens"],
      "owns": ["hierarchy", "layout", "typography", "color_theme", "consistency"] }
  ]
}
```

النسخة الكاملة (3 كراسي مهارة + صور) في [`assets/config.example.json`](assets/config.example.json).

<a id="companions"></a>

## المهارات والـ MCPs الاختيارية

المهارة بتستخدم بس المتاح فعلاً في الجلسة، وعمرها ما تثبّت حزمة أو تفعّل MCP من غير موافقتك. دي الحاجات اللي بتستفيد منها لما تكون موجودة.

### كراسي حكام المهارات

| الكرسي | مهارات مقترحة | المؤشرات اللي يملكها |
|---|---|---|
| Craft & System | `ui-polish`, `design-tokens`, `ui-ux-pro-max`, `impeccable` | hierarchy, layout, typography, color_theme, consistency |
| Behavior & States | `ux-check`, `ui-ux-active`, `ui-ux-passive`, `motion` | behavior, affordance |
| Arabic, RTL & Copy | `arabic-ui`, `rtl-ui`, `dualkit-rtl-layout`, `ux-writing` | copy_rtl (وجزء من typography) |
| Access, Responsive & Robustness | `mobile-native`, `web-design-guidelines`, `allyward`, `break-ui` | a11y, responsive (وجزء من behavior) |

الـ `doctor` بيقول لك أنهي مهارات من دول متثبتة عندك، وتقدر تبدّل المرشحين أو تضيف كراسي حسب الأسطح (جدول، فورم، حوار، شارت…). التفاصيل في [`references/skill-bench.md`](references/skill-bench.md).

### عندك مهارة ناقصة؟ تثبّتها ولا تكمّل بالمتاح؟

قبل ما تبدأ، `doctor` بيقول إيه المهارات الموجودة وإيه الناقص لكل كرسي. لو فيه ناقص، المهارة تسألك تختار:

1. **تثبّت الناقص بموافقتك:** المهارة تدور وتثبّت بأداة `find-skills` (`npx skills find` للبحث و`npx skills add` للتثبيت من مصدر موثوق) أو من المصدر اللي إنت تحدده، وبعدين تعيد `doctor`.
2. **تكمّل بالمتاح:** الكراسي تتبني من المهارات المثبتة عندك بس، والباقي يكون حكام صور.
3. **لجنة صور فقط.**

مفيش أي تثبيت تلقائي لمهارة أو حزمة أو MCP: لازم موافقتك الصريحة، والتثبيت بيحصل قبل بدء الجلسات عشان الكراسي تفضل ثابتة.

### أدوات التصوير والقياس

| المصدر | ممكن تعمل بيها إيه |
|---|---|
| Playwright / `playwright-cli` / `webapp-testing` | تصوير متكرر بنفس الـ ids، محاكاة حالات، فحص تدفقات |
| `chrome-devtools` MCP | محاكاة الثيم الليلي، مقاسات الأجهزة، شبكة بطيئة أو offline، قياسات DOM وCLS |
| `browser` / `browse` / `browsermcp` | فلوّات ورا تسجيل دخول في متصفحك الحقيقي (من غير ما تلمس باسوردات) |
| `agent-device` + محاكيات Android/iOS أو `eas-simulator` | تطبيقات الموبايل |
| `allyward` + `allyward-browser-audit` | فحص وصول حتمي WCAG 2.2 AA وقياسات متصفح ← `--kind a11y` |
| `awwwards` MCP | hover census، motion DNA، scroll map، verify flow ← `--kind behavior` |

مثال دليل مقاس بيترفق بـ `measure`:

```json
{
  "source": "allyward.check",
  "summary": "تباين النص الثانوي فاشل في حالتين",
  "checks": [
    { "area": "contrast", "item": "تباين النص الثانوي", "result": "fail", "severity": "major", "evidence": ".muted 2.9:1" },
    { "area": "focus", "item": "focus ring واضح", "result": "pass", "evidence": ".btn:focus-visible" }
  ],
  "measurements": [
    { "name": "contrast", "value": 2.9, "unit": "ratio", "selector": ".muted", "pass": false }
  ]
}
```

الأدلة المقاسة بتوصل لحزم حكام المهارات بس، وبتغلب التقدير البصري في مؤشرها. حكام الصور ما بيشوفوهاش أصلاً. التفاصيل في [`references/evidence-tools.md`](references/evidence-tools.md).

### مراجع بصرية اختيارية (Mobbin وغيره)

المراجع البصرية **مش حكام ومش جزء من الدرجات**. لو طلبتها في الـ intake، المهارة تجيب 3–6 مراجع لنوع الشاشة (Mobbin MCP لو متاح عندك، أو `oumara-visual-references`، Awwwards، لقطات من التطبيقات) وتستخدمها **إلهام للـ worker في مرحلة الإصلاح بس** (أنماط وهيكل، مش نسخ أصول ولا نصوص ولا هوية). ممنوع تدخل حزم الحكام أو تؤثر في قرارات keep / revert. لو Mobbin مش متاح، كمّل بالبدائل أو من غير مراجع. التفاصيل والحدود في [`references/reference-sources.md`](references/reference-sources.md).

<a id="arabic"></a>

## العربي والمصري في المهارة

- **الحوار كله بالمصري**: الأسئلة والملخصات بالمصري، والتقرير عربي RTL افتراضي بلغة واضحة مع نسخة إنجليزي LTR كاملة
- **بوابة الغموض**: لو أي حاجة مش واضحة 100%، المهارة تقف وتسأل: «تقصد كذا ولا كذا ولا كذا؟» قبل أي تصوير أو تعديل
- **من غير تشكيل**: المهارة متعودة إنك بتكتب عربي من غير تشكيل، وبتطبّع النص تلقائياً قبل أي مطابقة (تشكيل، تطويل، أ/إ/آ ← ا، ى ← ي، ة ↔ ه، أرقام عربية ← غربية)
- **مفيش خصم على غياب التشكيل**: نصوص الواجهة من غير تشكيل عادية؛ الخصم بس لو غيابه يخلق لبس حقيقي في المعنى
- **مراجعة عربي حقيقية**: اقتباس النص حرفياً، فحص bidi والأرقام والتليفونات والأكواد، الجمع والقواعد، اللهجة، القص
- **تجاوز المالك**: ممنوع الخصم بسبب `prefers-reduced-motion` أو غياب نسخة «تقليل الحركة»

<a id="faq"></a>

## مشاكل شائعة وحلولها

| المشكلة | السبب | الحل |
|---|---|---|
| `summary … ناقصة` أو `complete: false` | حاكم لسه ما ردّش أو ردّه فيه أخطاء | شغّل الحاكم الناقص بس بنفس مهمته (نفس حزمته) وأعد `ingest` |
| `decide` بيرفض برسالة فيها «مطابقة» | صور الجولة الجديدة مطابقة بالحرف لآخر نسخة محفوظة | صوّر من جديد بعد التعديلات |
| `ingest` بيرفض رد حاكم (`score بخطوات 0.5 فقط`، `note مطلوبة`، `blocker محتاج why`) | الرد مش مطابق للـ schema | ابعت الأخطاء لنفس الحاكم يصححها؛ ممنوع تعدّل الدرجات بنفسك |
| `measure` على `00b` مرفوض | `00b` لازم يكون نفس أدلة `00` بالحرف | اعمل `measure 00` قبل `prepare 00b`؛ `00b` بيورث الأدلة تلقائياً |
| `init` رفض يقول «فيه مجلس قديم (state.json)» | فيه شغل قديم في نفس المجلد | المهارة بتسألك: تكمّل على القديم (`status <dir>`) ولا تمسح وتبدأ من الأول (`reset <dir> --yes` أو `init --force` بعد موافقتك) ولا نسخة جديدة (`init --new-copy`) |
| `prepare` بيقول surfaces مش موجودة في `scope.surfaces` | فيه `surface` في الـ manifest مش في الإعدادات | ضيفه في `scope.surfaces` أو صحّح الـ id في الـ manifest |
| أدوات القياس مش متاحة | مفيش allyward ولا متصفح قياس في الجلسة | كمّل بشرائط السلوك وBehavior pass اليدوي، والحكام هيسجّلوا `gaps` بدل التخمين |
| التقرير فتح من مكان تاني والصور اختفت | الصور في `report/assets/` جنب `index.html` | انقل مجلد `report/` كله مع بعضه |
| المهارة وقفت بعد جولتين خسارة | وقفة إجبارية بعد جولتين بدون قبول | اقرأ سبب الخسارة والخطة المقترحة، وقرر تكمل بخطة مختلفة ولا توقف |
| السقف خلص والهدف لسه مش متحقق | عدد الجولات وصل `maxRounds` | التقرير بيوضح الناقص؛ لو عايز تكمل زوّد `maxRounds` وكمّل من `status` |

<a id="contribute"></a>

## المساهمة والتطوير

عايز تعدّل حاجة أو تضيف كرسي مهارة جديد؟

1. اعمل fork واستنسخ الريبو
2. عدّل `SKILL.md` أو الملفات في `references/` أو `assets/` أو `scripts/`، أو واجهة التقرير في `report-app/src`
3. شغّل الاختبار الكامل قبل أي PR:

```bash
node scripts/selftest.mjs
```

4. لو غيّرت سلوك الـ CLI، ضيف check في `scripts/selftest.mjs` يغطيه
5. لو غيّرت حاجة في `report-app/src`، لازم تبني الواجهة وتحدّث `report-app/dist` قبل الـ commit:

```bash
cd report-app
npm install
npm run build
cd ..
node scripts/selftest.mjs
```

6. ابعت PR واشرح فيه إيه اللي اتغير وليه

```text
SKILL.md                 الخطوات اللي الإيجنت بيمشي عليها
references/              rubric، العربي والمصري، التصوير، الأدلة المقاسة، المهارات، توجيه الإصلاح،
                         مصادر المراجع البصرية (reference-sources.md)، التشغيل، التقارير
assets/                  قوالب briefs وprompts الحكام ونموذج config
scripts/council.mjs      الـ CLI الأساسي (بدون dependencies)
scripts/inventory.mjs    فاحص المشروع
scripts/selftest.mjs     اختبار end-to-end
report-app/              واجهة التقرير: Vue 3 + shadcn-vue + UISet + UI SDK + Lucide Vue + Vue Router 4
                         (المصدر في src/ والـ dist المبني الجاهز للنسخ وقت report)
docs/assets/             بانر الـ README، لقطة التقرير الحقيقية، GIF السلايدر، والرسم التوضيحي
```

<a id="english"></a>

## In English (quick overview)

OUMARA UI & UX Rating is a zero-dependency agent skill (Node 18+, any `SKILL.md`-capable coding agent) that rates and improves a product's UI/UX in blind, auditable rounds. Impeccable (>= 4.13.16) is a hard mandatory governing layer for any skill/dual panel: every skill judge and fix worker loads it, each evaluated round carries a shared gate (`detect` + `audit` /20 + `critique` /40 with two independent assessments), judge JSON must include an `impeccable` usage block, and open P0/P1 gate findings block the target until fixed or dismissed with a documented reason. Every user question runs as Grilling rounds (frontier-only decisions, each with a tailored recommendation, one round unlocks the next) through the agent's native choice/question tool when available, Arabic RTL first with light emoji. It offers two judging modes explained at intake: Deep Mode (3–5 expert judges per panel) and Quick Mode (each judge handles a group of 2–5 related indicators, default 2 — the user is asked how many after choosing Quick Mode, with a recommendation based on their goal; each group judge asks once per round whether to answer with one skill or more; each chosen skill answers in its own isolated request and scores every indicator in its group; indicator score = decimal mean of skill scores; the report shows every skill's result plus deduplicated merged advice, and the image panel uses one independent image judge per indicator group; same 10 indicators for both panels). It asks for scope and a target (or a round budget), captures full evidence (light/dark, mobile/tablet/web, all states, overlays and behavior strips), and sends it to a fresh council of independent judges: vision models, skill-backed expert subagents that load your installed UI/UX skills and inspect code + live app, or both. Judges score 10 fixed indicators out of 10 with a note, suggestion and evidence each. A double baseline measures judge noise; every candidate round is scored and blind-compared, then kept only when a strict majority prefers it and nothing regresses beyond noise, otherwise reverted. A real behavior pass and a compound target (panel mean + per-indicator floor + no blockers + no gaps + behavior pass) decide when the climb ends. If the project already has council work, the skill resumes from the exact step where it stopped (`status` reports the stage and next command) — and before touching anything it asks the user whether to continue on the old council, delete it and start over (`reset --yes` / `init --force`, explicit confirmation only), or keep it and start a separate new copy (`init --new-copy` → `<dir>-2`). The result is a bilingual interactive report app (Arabic RTL by default, full English LTR switch, dark/light themes) built with Vue 3, shadcn-vue, UISet Web Components, UI SDK, Lucide Vue and Vue Router 4 — shipped prebuilt in `report-app/dist` and copied into `report/` with `council.mjs report`, so it opens offline with before/action/after sliders, score charts, a judge × indicator heatmap, measured evidence and every judge's notes. Read the Arabic sections above for the full guide, or start with [install](#install) and [usage](#usage).

## شكر وتقدير

الفكرة اتبنت بإلهام من [`design-hillclimb`](https://github.com/amElnagdy/design-hillclimb) (MIT): لجنة من موديلات شركات مختلفة، baseline مزدوج لقياس الضوضاء، مقارنة عمياء Keep أو Revert، ممنوع الترقيع فوق الخسارة، وBehavior pass حقيقي بعد الجولات. المهارة دي طوّعت الأفكار دي لـ 10 مؤشرات ثابتة، حزم معزولة لكل حاكم، لجنة مهارات، أدلة مقاسة، هدف مركّب، شغل عربي ومصري، وتقرير تفاعلي.

## الترخيص

[MIT](LICENSE) © 2026 bloify
