# ADR-003 — توسعة مكتبة الأنماط من أبحاث مكتبات UI الغنية (AI Elements، React Aria، Ark UI، Web Awesome، إلخ)

- **التاريخ:** 2026-12-16
- **الحالة:** مقبول ومطبَّق
- **المجال:** `oumara-ui-rating` — مكتبة أنماط الواجهات، دليل المراجع، الـ selftest
- **يُعدّل:** ADR-001/ADR-002 في أعداد المكتبة فقط (القرارات والقواعد كما هي)

## السياق

جلسة بحث منفصلة (`ses_d82258d79ffeSCL2OR9oe7jJHZ` — «مكتبات UI غنية بالأنماط والسلوكيات») أنتجت تقريرًا في `F:\rea app\reports\ui-behaviors-rich-libraries-2026-12-16.md` يرصد 3 طبقات:
1. مكتبات بنفس طبقة UI SDK (behaviors + primitives): React Aria (Adobe)، Base UI، Ark UI + Zag.js، Ariakit، Radix Primitives، Headless UI، Reka UI، Bits UI، Kobalte، Corvu، TanStack Table/Virtual، Floating UI، Web Awesome.
2. كيتات مبنية على UI SDK: UISet (128 عنصر)، Keyframery (204)، Kino (151)، Panelo (30 block)، agent-ui (72)، SPEC-01 (69)، Lenso، HextaUI، Sadu (بدون LICENSE)، awesome-ui-sdk.dev (73 مورد).
3. عائلة shadcn: shadcn/ui + AI Elements (21 pattern للوكلاء) + CLI 4.24.0 بدعم `-b ui-sdk` و`-b aria`، ReUI (1347)، Shadcn Space (745 ظاهر + 589 مدفوع)، coss UI (590)، Nasaq (409 RTL)، Cult UI (155)، Kokonut UI (133)، Magic UI (79)، Kibo UI (40).
4. مصادر محتوى غني: UI SDK Sink، ui-feed.dev (89)، The Component Gallery (60/95/2,671)، WAI-ARIA APG، React Aria Examples/Blog، Ariakit Examples (59+)، UI-Patterns.com، و`patterns.dev` (فشل فتحه وقت الفحص → غير متحقق).

المكتبة كانت 362 نمطًا في 24 تصنيفًا (منها 37 UI SDK) وسلوكيات هذه المكتبات — خصوصًا واجهات الذكاء الاصطناعي والوكلاء، سلوكيات الجداول/المخططات، وجسر الوكلاء وأمانهم — كانت ناقصة أو سطحية.

## القرار

وسّعنا `references/ui-pattern-library.json` إلى **الإصدار 1.2.0** بإضافة **156 نمطًا جديدًا** في **7 تصنيفات جديدة** → الإجمالي **518 نمطًا في 31 تصنيفًا و61 مصدرًا (70 must، 311 standard، 137 optional)**:

| التصنيف | العدد | المصادر الرئيسية |
|---|---:|---|
| `ai-agent-ui` | 40 | shadcn AI Elements (21 pattern: Chain of Thought، Reasoning، Plan، Task، Queue، Tool، Confirmation، Checkpoint، Context، Model Selector، Prompt Input، Attachments، Message Scroller، Sources، Inline Citation، File Tree، Terminal، Test Results، Stack Trace، Subagent، Trace، Suggestion، Questionnaire…)؛ agent-ui (Kind UI)؛ Keyframery AI pieces؛ وmarks/security في Reka UI وBits UI وUI SDK (`data-agent-secret`/`hidden`/`confirm`، `composeAgents`، untrusted content) |
| `interaction-behaviors` | 26 | React Aria (focus-visible/press/hover/collections/autoUpdate/selection popover)، Base UI (dismiss/focus/scroll lock)، Ark UI/Zag (focus trap/presence/roving)، Ariakit (dialog routes/unsaved/lazy/command menu)، Floating UI (safe polygon/autoUpdate)، Reka/Bits (`hidden until found`/dismiss stack) |
| `data-tables` | 22 | TanStack Table، ReUI، UISet data-grid، Web Awesome Data Grid، React Aria Table (resize/reorder/pin/visibility، multi-sort، selection+bulk، expandable/tree rows، inline edit، faceted filters، saved views، server pagination، virtualized rows، sticky header/col، density، export، empty/error/loading) |
| `data-visualization` | 24 | Kino (funnel/sankey/treemap/sunburst/radar/waffle/stream/scatter…)، Web Awesome Charts، UISet charts، Panelo، Chart.js wrappers (type choice، sparkline، legend toggle، brush zoom، baseline، annotations، table fallback، unit format، color scale، drilldown، KPI trend، contribution heatmap، link graph، progress ring، number ticker) |
| `forms-advanced` | 19 | React Aria (Autocomplete/ComboBox groups/multi-select/tags/Field/Fieldset/DateRangePicker/NumberField scrub)، Base UI (Field/Form/CheckboxGroup/OTP)، Ark UI (Tags Input/Date Picker)، Ariakit (Combobox Tabs/Textarea/Links)، HextaUI |
| `advanced-elements` | 17 | Web Awesome (Zoomable Frame، Animated Image، Copy Button، Relative Time، QR Code، Scroller، Lightbox/Comparison/Markdown/Timeline…)، Ark UI (Floating Panel، Signature Pad، Timer، Angle Slider، Marquee، JSON Tree View، Color Picker، TOC)، React Aria (Sheet/Wizard/ProgressList/TokenField/NavigationTree/PreviewTrigger) |
| `onboarding-guidance` | 8 | React Aria Wizard/ProgressList (v1.23)، Ark UI Tour، Empty/Onboarding patterns |

- **المراجع:** إضافة دليل مرجعي جديد `references/ui-behaviors-libraries.md` يحوي جداول المكتبات (إصدار/عدد/فريمورك/agent/ترخيص/ملاحظات RTL وتحذيرات) + إرشاد اختيار + فجوات، وربطه من `SKILL.md`/`README.md`. إضافة 45 مصدرًا جديدًا إلى `sources` في الـ JSON (الإجمالي 61 مصدرًا) تغطي: UI SDK docs/Sink، React Aria llms/AI/examples، Base UI llms، Ark UI llms/MCP، Zag، Ariakit examples، Radix، Headless UI، Reka UI agents guide، Bits UI agents docs، Kobalte، Corvu، TanStack Table/Virtual، Floating UI، Web Awesome، shadcn changelog/AI Elements/registry، ReUI، Shadcn Space، coss، Nasaq، Kokonut، Magic، Cult، Kibo، UISet، Keyframery، Kino، Panelo، agent-ui، SPEC-01، Lenso، HextaUI، Sadu (تحذير ترخيص)، Component Gallery، UI-Patterns، ui-feed، Keyframery blog، patterns.dev (غير متحقق).
- **`must` الجديدة (5):** `ai-tool-approval`، `focus-visible-keyboard-only`، `collection-keyboard-nav`، `overlay-layer-stack`، `drag-keyboard-alternative` (الإجمالي ارتفع من 65 إلى 70). الأساسيات المتعارف عليها فقط أُعطيت `must`؛ أنماط الوكلاء المتخصصة (bridge marks/WebMCP/JSON tree/signature/advanced charts) بقيت `standard`/`optional`.
- **الـ selftest:** تحديث فحص المكتبة ليؤكد ≥500 نمط و≥30 تصنيفًا ووجود التصنيفات الجديدة والمصادر (ui-sdk.dev, react-aria.adobe.com, ark-ui.com, base-ui.com, ariakit.org, reka-ui.com, bits-ui.com, webawesome.com, ui.shadcn.com) وتزامن الملفات المولّدة `ui-pattern-library.md`/`ui-patterns-top.md`.

## البدائل المدروسة
- **إضافة كل عناصر كل مكتبة كأنماط منفصلة:** مرفوض — كان سيحوّل المكتبة لكتالوج مكوّنات مكرر بلا قيمة تقييمية؛ اكتفينا بالأنماط/السلوكيات/العناصر ذات القيمة التقييمية والمكان/السلوك المتعارف عليه.
- **جعل أنماط الوكلاء كلها `must`:** مرفوض — كثير من المنتجات لا تعرض جسر وكلاء؛ `must` للأساسيات (إغلاق/تركيز/تنقل/بديل السحب) وباقي الوكلاء `standard`/`optional` مع فحص شرطي عند وجود الجسر.
- **نسخ جداول المكتبات كما هي في الـ SKILL.md:** مرفوض — وضعناها في `references/ui-behaviors-libraries.md` وربطناها فقط، للحفاظ على SKILL.md مختصرًا.

## النتائج والتبعات
- الحكام عندهم مرجع أوسع يغطي واجهات الوكلاء (AI Elements)، سلوكيات الشبكات/الجداول/المخططات، والتفاصيل الدقيقة للطبقات والتركيز والسحب والكيبورد.
- تقرير التوسعة يوثّق تحذيرات الترخيص/RTL (Sadu بلا LICENSE، Magic UI يكسر العربي، ReUI RTL غير متحقق، Shadcn Space/ReUI/Panelo Pro مدفوع، Headless UI بطيء، UI SDK Beta) لمنع التوصية الخاطئة في مشاريع العملاء.
- حجم المكتبة زاد (~700KB JSON / مولّدات أكبر) لكنها لسه تُنسخ معزولة بسهولة لكل حاوية حاكم.

## الاختبار والتحقق
- `node scripts/pattern-library-doc.mjs` → 518 نمط / 31 تصنيف / 70 must.
- `node scripts/selftest.mjs` → 38 check passed (مع تحديث فحص المكتبة).
- فحص تكرار المعرفات وربط المؤشرات لكل الأنماط الجديدة (156) عبر سكربت التوليد، مع التحقق من عدم وجود أحرف غير مقصودة.
