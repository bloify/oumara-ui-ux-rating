# مكتبات السلوكيات والأنماط والمراجع — دليل مرجعي لمكتبة الأنماط

> **تاريخ الفحص:** 2026-12-16 · **المصدر الأساسي:** تقرير `F:\rea app\reports\ui-behaviors-rich-libraries-2026-12-16.md` (جلسة «مكتبات UI غنية بالأنماط والسلوكيات») + فحص مباشر لصفحات docs/llms.txt الرسمية في نفس اليوم.
> **الاستخدام:** مرجع لتوسيع `references/ui-pattern-library.json` واختيار مكتبة/أساس لمشروع، وليس جزءًا من حزم الحكام (الحكام بياخدوا المكتبة المعزولة `ui-patterns-top.md` + `ui-pattern-library.json`).
> **قاعدة:** الأرقام/الإصدارات/التراخيص بتتغير أسبوعيًا — أعد الفحص قبل الاعتماد على أي رقم. كل الروابط في آخر الملف ومتضمنة أيضًا في `sources` جوه `ui-pattern-library.json`.

## 1) مكتبات نفس طبقة UI SDK (behaviors + primitives)

| المكتبة | الإصدار (2026-12-16) | المحتوى | Frameworks | Agent / AI | الترخيص | ملاحظات |
|---|---|---|---|---|---|---|
| **UI SDK** (Vercel Labs) | `@ui-sdk/core` 0.1.0-beta.25 · 9.1k★ | 50+ behavior · 55 مكوّن · Sink · 6 frameworks · ui-feed 89 عرض | React, Vue, Svelte, Solid, Web Components, Angular | Agent skill + agent bridge (`snapshot`/`query`/`act`) + WebMCP | Apache-2.0 | Beta؛ APIs ممكن تتغير |
| **React Aria** (Adobe) | `react-aria-components` 1.23.0 · 16.1k★ | ~60+ مكوّن + 60+ hook · 13 نظام تقويم · أمثلة Kanban/Photo Library/CRUD Table/Emoji Picker · Wizard/ProgressList/NavigationTree/Sheet/TokenField (v1.20–1.23) | React (+ React Native) | Agent Skill + MCP server `@react-aria/mcp` + markdown/llms.txt | Apache-2.0 | الأعمق في a11y/i18n/RTL؛ أصبح base في shadcn (`--base aria`) |
| **Base UI** (MUI) | `@base-ui/react` 1.9.0 · 11.7k★ | 37 مكوّن + handbook + llms.txt | React | docs للـ LLMs | MIT | الافتراضي في shadcn/ui من يوليو 2026 |
| **Ark UI** (Chakra) | `@ark-ui/react` 5.40.3 · 5.5k★ | 50+ مكوّن + ~20 utility (Tour، Floating Panel، QR Code، Signature Pad، Timer، TOC، JSON Tree) · Showcase | React, Vue, Svelte, Solid | MCP `@ark-ui/mcp` + llms.txt | MIT | مبني على Zag.js state machines؛ فيه tier Plus |
| **Zag.js** | `@zag-js/core` 1.49.3 · 5.3k★ | ~54 آلة حالة × 4 frameworks + 3 utilities | React, Vue, Svelte, Solid | llms.txt | MIT | المحرك تحت Ark UI؛ framework-agnostic |
| **Ariakit** | `@ariakit/react` 0.4.44 · 8.7k★ | 25+ مكوّن + 59+ مثال جاهز (Command Menu، Combobox Tabs، Dialog Router…) | React | — | MIT | أمثلة عملية غنية (Next.js App Router، forms) |
| **Radix Primitives** | `radix-ui` 1.8.4 · 19.8k★ | 30+ مكوّن · Themes منفصلة | React | — | MIT | الأساس التاريخي لـ shadcn؛ إيقاع إصدارات أبطأ لكن نشط |
| **Headless UI** (Tailwind Labs) | `@headlessui/react` 2.2.10 · 28.9k★ | ~20 مكوّن (Menu, Listbox, Combobox, Dialog, Tabs…) | React, Vue | — | MIT | آخر push 2026-04-13 (إيقاع بطيء) |
| **Reka UI** | `reka-ui` 2.12.0 · 7.0k★ | 60+ مكوّن + utilities · RTL/i18n guide · virtualization | Vue 3 | **`reka-ui/agent`**: snapshot/query/act + WebMCP + `data-agent-*` marks | MIT | نفس أدوات UI SDK حرفيًا؛ مدعوم رسميًا |
| **Bits UI** | `bits-ui` 2.24.1 · 3.7k★ | 43 مكوّن + utilities | Svelte 5 | **`bits-ui/experimental/agent`** + `composeAgents()` مع UI SDK + WebMCP | MIT | يدمج جسرين في toolset واحد بمراجع namespaced |
| **Kobalte** | `@kobalte/core` 2.1.1 · 1.9k★ | ~59 مكوّن (لـ Solid 2.0) | Solid | — | MIT | نسخة 0.13 لـ Solid 1.x |
| **Corvu** | — · 730★ | 9 primitives + 7 utilities | Solid | — | MIT | أصغر مجموعة |
| **TanStack** | Table 9.3.1 · Table 28.7k★ · Virtual 7.2k★ | Table/Virtual/Form/Query/Router/Store + examples ضخمة | React, Vue, Solid, Svelte, Angular | llms.txt | MIT | سلوكيات بيانات/جداول/نماذج مش شكل |
| **Floating UI** | `@floating-ui/react` 0.27.20 · 33k★ | positioning engine + interactions (dismiss, focus, hover, safe polygon) | React, Vue, Svelte, Solid, Web | — | MIT | طبقة التموضع تحت مكتبات كتير |
| **Web Awesome** (Shoelace) | `@awesome.me/webawesome` 3.16.0 · 1.4k★ | ~100 Web Component (منها ~16 Pro) + themes + utilities | Web Components (+ React/Vue/Angular/Svelte wrappers) | صفحة "Using with AI" | MIT core / Pro مدفوع | الأغنى لو Web Components خالصة |

## 2) مبني على UI SDK نفسه (كيتات ومحتوى غني)

| المكتبة | Items (مباشر 2026-12-16) | أبرز المحتوى | الترخيص | ملاحظات |
|---|---|---|---|---|
| **UISet** | 128 (116 ui + 12 block) | kit كامل: data-grid, charts, scheduler, board, schema-form, rich-text, chat, blocks (auth/dashboard/settings/admin/inbox/checkout/invoice/pricing), 5 skins, `@uiset/web` | MIT | RTL متجرب (حسب ملف المكتبة)؛ بدون Tailwind إلزامي |
| **Keyframery** | 204 (198 component + 6 block) | مكوّنات يومية بحركة CSS + AI agent pieces (approval, prompt-composer, reasoning, tool-call, trace, diff-viewer) | MIT | Tailwind v4؛ RTL عبر `direction` |
| **Kino** | 151 (115 component + 36 block) | Charts قوية (sankey, treemap, funnel, radar, sunburst…) + table + marketing blocks | MIT (Pro waitlist) | Tailwind v4؛ ~100 helper lib |
| **Panelo UI (free)** | 30 (29 block + theme) | Dashboard blocks: stats, tables, charts, calendars, settings, login | MIT free / Pro مدفوع | انتبه لـ pins قديمة لـ `@ui-sdk/react` |
| **agent-ui** (Kind UI) | 72 (58 ui + 14 component) | واجهات AI/agent: conversation, composer, reasoning, tools, plan, sources, terminal, diff, file-tree… | MIT | React/Vue/Svelte/Solid/Web variants |
| **SPEC-01 Hardware** | 69 (62 ui + 7 block) | Hardware: knobs, dials, LCD, device + blocks (dashboard, image-editor, midi-editor, music-player…) | MIT | pins snapshot build لـ UI SDK |
| **Lenso UI** | — (149★) | React/StyleX glass + agent skills + previews لـ Vue/Svelte/Solid | MIT | جديد (push 2026-12-02) |
| **HextaUI (UI SDK collection)** | — (173★) | Color picker, token input, tree, timeline… | MIT | باقي HextaUI على Base UI |
| **Sadu** | — (7★) | UI SDK + عربي/RTL | **بدون LICENSE** | الاستخدام التجاري يحتاج ترخيص واضح — لا يُقترح تجاريًا |
| **أدوات/معارض** | — | `awesome-ui-sdk.dev` (73 مورد: 27 مكتبة، 4 adapters، 2 tools، 33 showcase، 7 official) · UI Lab · UI SDK Agent Inspector · ui-feed.dev (89) | — | مجتمعي |

## 3) عائلة shadcn (Base UI / Radix / React Aria / UI SDK)

| Registry | Items حرة (مباشر) | المميز | الترخيص | ملاحظات RTL/مدفوعة |
|---|---|---|---|---|
| **shadcn/ui** | 65 ui + blocks + AI Elements (21 pattern) | 4 bases: Base UI افتراضي / Radix / React Aria (`-b aria`) / UI SDK (`-b ui-sdk` من CLI 4.24.0، 2026-12-03) · MCP · skills · 8 styles · RTL رسمي | MIT | RTL first-party (`rtl: true`, `migrate rtl`, DirectionProvider)؛ أخطاء RTL مفتوحة: Switch thumb (#10274)، InputOTP slot (#11201)، migrate rtl not idempotent (#9734) |
| **ReUI** | 1347 (82 ui + 1265 block/example) + 687 مدفوع مخفي | تشغيلي: data-grid, filters, kanban, gantt, event-calendar, forms | MIT free | تفاعلياته (data grid/gantt/calendar/kanban) **مش متحقق منها رسميًا في RTL** |
| **Shadcn Space** | 745 ظاهر (82 block + 663 component) + 589 مدفوع مخفي | dashboard shells, stats cards, marketing | MIT free | ~600 مدفوع (`meta.isPro` / 403) |
| **coss UI** | 590 (59 ui + 531 block) | نظيف/خفيف على Base UI (Cal.com) | MIT | Base UI فقط |
| **Nasaq** | 409 (392 ui + 17 theme) | عربي/إنجليزي RTL حقيقي · React/Vue/Laravel/HTML+Alpine | MIT | شاب، maintainer واحد، بيستبدل ملفات shadcn شائعة عند التثبيت |
| **Cult UI** | 155 | حركات/marketing | MIT | — |
| **Kokonut UI** | 133 | AI/marketing | MIT free | Pro مدفوع |
| **Magic UI** | 79 | marketing/animations | MIT free | بعض مؤثرات النصوص **بتكسر تشكيل العربي** (PR #1101 أُغلق بدون دمج) |
| **Kibo UI** | 40 | table, kanban, gantt, calendar, editor | MIT | آخر نشاط مايو 2026 — راجع قبل الاعتماد |

## 4) مصادر «محتوى غني» للأنماط والسلوكيات (مراجع مش كود)

- **UI SDK Sink** — معرض تفاعلي رسمي لمكوّنات/سلوكيات UI SDK + أكواد.
- **ui-feed.dev** — 89 عرض تفاعلي لتصاميم على UI SDK مع «Copy prompt» وروابط docs.
- **The Component Gallery** — 60 مكوّن/نمط × 95 نظام تصميم × 2,671 مثال (مرجع بصري/سلوكي).
- **WAI-ARIA Authoring Practices (APG)** — المرجع الأساسي للأنماط والكيبورد/ARIA.
- **React Aria Examples + Blog** — أمثلة كاملة (Kanban، Photo Library، CRUD Table، Emoji Picker، iOS List، Swipeable Tabs) + مقالات سلوكيات (Press/Hover/Focus، Drag & Drop، Submenu، Date/Time i18n/RTL، Sheet).
- **Ariakit Examples** — 59+ مثال جاهز (Command Menu، Combobox Tabs/Textarea/Groups/Links، Dialog Router/Unsaved/Backdrop، Selection Popover…).
- **UI-Patterns.com** — أنماط UX (إدخال، onboarding، navigation…) + مكتبة screenshots.
- **patterns.dev** — لم يُفتح وقت الفحص (transport error) → **غير متحقق**؛ متدرجش كمرجع مؤكد.

## 5) إرشاد اختيار سريع
1. **React + أعمق محتوى/a11y:** React Aria (أو shadcn `--base aria`) — والإلهام من Sink/ui-feed.
2. **مشروع shadcn/Base UI:** Base UI + ReUI/coss/Kibo حسب الحاجة؛ انتبه لـ RTL غير المتحقق في ReUI.
3. **مشروع UI SDK:** Kino/UISet/Keyframery للـ blocks والمحتوى، وagent-ui لو واجهات AI؛ راقب تعارض pin `@ui-sdk/*`.
4. **عربي/RTL:** Nasaq (Base UI) أو UISet (UI SDK)؛ Sadu ممنوع تجاريًا لحين وجود LICENSE؛ shadcn RTL الرسمي للأساس.
5. **Multi-framework:** Ark UI/Zag.js أو UI SDK (Beta).
6. **Vue:** Reka UI · **Svelte:** Bits UI · **Solid:** Kobalte/Ark.
7. **Web Components:** Web Awesome (core MIT).

## 6) اللي اتضاف للمكتبة من البحث ده (إصدار 1.2.0)

المكتبة بقت **518 نمطًا في 31 تصنيفًا** (70 must، 311 standard، 137 optional) و**61 مصدرًا**. التصنيفات الجديدة:
- `ai-agent-ui` (40): من shadcn AI Elements (21 pattern)، agent-ui، Keyframery، وmarks/jsecurity في Reka/Bits/UI SDK: Chain of Thought، Reasoning، Plan، Task، Queue، Tool، Confirmation، Checkpoint، Context meter، Model selector، Prompt input، Attachments، Message Scroller، Sources/Inline citation، File tree، Terminal، Test results، Stack trace، Diff، Code block، Subagent، Trace، Suggestion، Questionnaire، Artifact، Voice input، Agent console، و agent-secret/hidden/confirm/scoped/untrusted-content.
- `interaction-behaviors` (26): Focus-visible، Unified press، Hover/focus parity، Collection keyboard nav، aria-activedescendant، autoUpdate/flip، origin-aware animation، submenu safe polygon، overlay layer stack، scroll lock+gutter، validate timing، server errors، dirty guard، modal routes، lazy overlay، selection popover، URL tabs، shortcut scope، copy feedback، hidden-until-found، scroll cues، scroll-margin، live politeness، drag indicator/keyboard alternative، toast queue.
- `data-tables` (22): من TanStack/ReUI/UISet/WebAwesome/React Aria: resize/reorder/pin/visibility، multi-sort، selection+bulk، expandable/tree rows، inline edit، faceted filters، saved views، server pagination، virtualized rows، sticky header/first col، density، export، empty states، row actions، grid keyboard، page size، loading/error.
- `data-visualization` (24): من Kino/Web Awesome/UISet/Panelo: type choice، funnel، sankey، treemap، sunburst، radar، waffle، stream، scatter، sparkline، legend toggle، brush zoom، baseline compare، annotations، table fallback، unit format، color scale، drilldown، loading، KPI trend، heatmap، link graph، progress ring، number ticker.
- `onboarding-guidance` (8): product tour (Ark)، checklist، wizard validation، ProgressList (React Aria v1.23)، contextual help، what's new، sample data، permission priming.
- `advanced-elements` (17): zoomable frame، animated image controls، relative time، locale number/bytes، floating panel، signature pad، countdown timer، angle slider، marquee، JSON tree viewer، image ambiance palette، safe Markdown، QR code، emoji picker، accessible color picker، drag-to-scroll، scrollable tab strip.
- `forms-advanced` (19): async/free-text/chips/grouped/link ComboBox، tags input، fieldset، input group addons، clearable input، phone country input، input mask، schema form، dual-month range calendar، scrub number field، checkbox as button/card، conditional fields، grid select، paste upload، selection summary pills.

## 7) فجوات وحدود
- `patterns.dev` لم يُفتح وقت الفحص (transport error).
- أعداد مكوّنات React Aria/Kobalte/Ark تقريبية ±1–2 حسب قوائم docs الرسمية.
- «Rich content» حكم نسبي: قيس بالأعداد المعلنة (items/components/examples/blocks) لا بجودة كل مكوّن.
- أنماط UI SDK/Reka/Bits للوكلاء لسه حديثة/Beta؛ الأساسيات السلوكية فقط اتعلّمت `must`، والباقي `standard`/`optional` لتجنّب معاقبة منتجات مش مستهدفة للوكلاء.
- مكتبة `oumara-ui-web-sdk-libraries/references/libraries.md` (فحص 2026-12-02) أرقامها قديمة؛ لم تُعدّل في هذه الجلسة.
