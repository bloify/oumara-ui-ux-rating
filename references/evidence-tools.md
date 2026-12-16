# أدلة مقاسة آلية — automated measured evidence

> **بوابة الجودة الإلزامية منفصلة:** `impeccable` (context + detect + audit /20 + critique /40) تتسجل بأمر `gate` وتتنسخ في `impeccable/` جوه حزم حكام المهارات، و`ingest` يرفض بدونها لوضع المهارات؛ التفاصيل الكاملة في `references/impeccable-gate.md`. الملف ده يخص أدلة `measured/` (a11y/behavior) المكمّلة.

الصور بتقول "إيه الشكل اللي المستخدم شايفه"، بس فيه حاجات ما تتقاسش بالعين: تباين 3.2 بدل 4.5، هدف لمس 28px، قفز بصري 0.3 CLS، فوكس مفقود، أو فلو اتكسر بعد الخطوة التالتة. الأدلة المقاسة (measured evidence) بترفع دقة الحكام — وخصوصاً مؤشري `a11y` و`behavior` — لأنها بتربط الدرجة برقم أو فحص حتمي مش بانطباع. دي مكمّلة للصور والكود، مش بديل عنهم.

## 1) الفكرة

- الأدلة تُجمع من أدوات فحص/قياس على **نفس النسخة الحالية** اللي هتتصوّر وتتقيّم (نفس الكوميت/الحالة).
- تتسجّل بـ `measure` **بعد `prepare` وقبل تشغيل الحكام** — عشان الـ CLI ينسخها جوه حزمة الحكام العمياء اللي اتولّدت بالفعل:

```bash
node "<skill-dir>/scripts/council.mjs" measure <councilDir> <round> --kind a11y|behavior --file <file.json> [--source "…"] [--summary "…"]
```

- الـ CLI بيغلّف أي JSON object في الـ envelope ده:

```json
{
  "schema": "oumara-ui-rating/measured@1",
  "kind": "a11y",
  "round": "01",
  "source": "allyward.check",
  "summary": "سطر أو اتنين",
  "attachedAt": "2026-12-16T…",
  "data": { }
}
```

- `data` جوهه الملف اللي كتبته (الشكل في القسم 2). `schema`/`round`/`attachedAt` بيتولّدوا آلياً؛ `kind` من `--kind`؛ و`source`/`summary` تقدر تحطهم جوه الملف أو تمرّرهم كـ flags — الـ CLI مرن.
- الـ CLI بيحفظ النسخة في `rounds/round-XX/measured/<kind>.json` وينسخها في **حزم كراسي المهارات بس** (`judging/<token>/seats/<seat>/measured/<kind>.json` — كل حاكم في مجلده المعزول). يعني كل جولة ليها `a11y.json` و`behavior.json` منفصلين عن بعض.
- **مين بيقرأ إيه:** حكام المهارات (skill seats) بيقرأوا `measured/` كدليل جنب الصور والكود — وكمان `project-inventory.json` اللي بيتولّد بـ:

```bash
node "<skill-dir>/scripts/council.mjs" inventory <councilDir>
# أو
node scripts/inventory.mjs <root> --out <file>
```

- **حكام الصور (image seats) ممنوع يقرأوا `measured/`** — يفضلوا بصريين بالكامل زي ما الـ rubric بيقول. الدليل المقاس مخصّص لكراسي المهارات بس، وداعم كمان للـ Behavior pass والتقرير.

### ترتيب التشغيل (order of operations)

1. صوّر الأدلة في `capture/r<nn>/` (شوف `capture-matrix.md`) — استنى تحميل الخطوط والصور.
2. `prepare <dir> <nn> --evidence capture/r<nn>` — يتولّد الـ token وحزمة الحكام العمياء.
3. اجمع الدليل المقاس بالأدوات المتاحة على **نفس النسخة**، واكتب `a11y.json` / `behavior.json`.
4. `measure <dir> <nn> --kind a11y --file …` و`measure … --kind behavior --file …` (و`inventory` لو احتجت سياق الكود).
5. شغّل الحكام في جلسات جديدة — حكام المهارات يقرأوا `judging/<token>/seats/<seat>/measured/` (مجلد حزمتهم هم بس).
6. `ingest <dir> <nn>` وبعدين `decide` / `behavior` / `target` زي العادي.
7. لو حصل إصلاح بعد الفحص: أعد الفحص (regression gate) قبل التصوير الجديد، وبعد `prepare` الجديد أعد `measure` — الدليل القديم ممنوع يتنسخ لجولة تانية.
8. **استثناء `00b`:** `prepare 00b` بينسخ `measured` بتاع `00` بالحرف تلقائياً (عشان التقييمين يشوفوا نفس الحزمة بالملي والضوضاء تبقى اختلاف حكام مش اختلاف أدلة). عشان كده اعمل `measure 00` قبل `prepare 00b`، وممنوع `measure` على `00b`.

## 2) الشكل المقترح للـ JSON

الـ CLI بيقبل أي object، بس الاتفاق ده بيخلي الحاكم يفهم الدليل بسرعة:

```json
{
  "source": "allyward.check | allyward-browser-audit | playwright | chrome-devtools | awwwards.analyze_hover_census | manual | …",
  "summary": "سطر أو اتنين بيقولوا إيه اللي ااتقاس وإيه النتيجة",
  "checks": [
    {
      "area": "contrast|touch-target|focus|keyboard|rtl|loading|...",
      "item": "وصف الفحص",
      "result": "pass|fail|warn|na",
      "severity": "blocker|major|minor",
      "evidence": "selector / قيمة مقاسة / ملف:سطر / اسم صورة",
      "note": "…"
    }
  ],
  "measurements": [
    { "name": "contrast", "value": 3.2, "unit": "ratio", "selector": ".muted", "pass": false }
  ],
  "raw": { }
}
```

- `checks[]` = حكم نصي لكل فحص؛ `measurements[]` = أرقام قابلة للمقارنة (`value` رقم، `pass` boolean)؛ `raw` اختياري لأي مخرجات أصلية من الأداة (json/text) عشان الحاكم يرجع لها لو احتاج.
- `result: "na"` للحاجات مش مطبقة على السطح — متسجلش `fail` عشان حاجة مش موجودة أصلاً.
- `severity` يروح لـ `blocker|major|minor`؛ الـ `blocker` لازم يوصف أثر حقيقي على المستخدم زي تعريف الـ blocker في `rubric.md`.
- كل سطر لازم فيه `evidence`: selector، قيمة مقاسة، `ملف:سطر`، أو اسم صورة. **مفيش درجة من غير دليل، ومفيش دليل من غير مصدر.**

### مثال مصغّر (a11y.json)

```json
{
  "source": "allyward.check",
  "summary": "فحص WCAG 2.2 AA على شاشة إتمام الطلب: تباين النص الثانوي وتحجيم زر الإجراء.",
  "checks": [
    { "area": "contrast", "item": "النص الثانوي في ملخص الطلب", "result": "fail", "severity": "major", "evidence": ".summary .muted — 3.2:1", "note": "أقل من 4.5:1" },
    { "area": "touch-target", "item": "زر إتمام الطلب", "result": "fail", "severity": "blocker", "evidence": ".btn-submit — 28px height", "note": "تحت 44px" },
    { "area": "focus", "item": "مؤشر focus على الحقول", "result": "pass", "severity": "minor", "evidence": "input:focus-visible — outline 2px" }
  ],
  "measurements": [
    { "name": "contrast", "value": 3.2, "unit": "ratio", "selector": ".summary .muted", "pass": false },
    { "name": "target-height", "value": 28, "unit": "px", "selector": ".btn-submit", "pass": false }
  ],
  "raw": { "tool": "allyward.check", "findings": 2 }
}
```

## 3) Playbook إمكانية الوصول (a11y)

- استخدم المهارات/الأدوات المتاحة فعلاً في الجلسة:
  - `allyward` — أداة `allyward.check` للفحص الحتمي WCAG 2.2 AA على الكود (Proven Findings).
  - `allyward-browser-audit` — قياسات DOM/styles في متصفح حقيقي، **منفصلة عن الحكم البصري** (مرحلة بعد إصلاح Findings الثابتة).
  - لو مش متاحين: `web-design-guidelines` أو `allyward` skill لو موجود، أو قياسات يدوية بأدوات المتصفح (DevTools: contrast ratio، target size، a11y tree).
- سجّل النتائج (Proven Findings) في `a11y.json` بنفس شكل القسم 2 (checks/measurements + raw)، والمصدر `allyward.check` أو `allyward-browser-audit`.
- **التوقيت:** قبل الحكام لكل جولة على النسخة الحالية. وبعد كل إصلاح أعد الفحص كـ **regression gate** قبل التصوير الجديد — متصوّرش نسخة فحصتها قبل الإصلاح.
- **القاعدة:** القياس الحتمي **يغلب** التقدير البصري في مؤشر `a11y` عند حكام المهارات. ممنوع اختراع قياس مش مسجّل، وممنوع رفع نتيجة `fail` إلى `pass` في الملف من غير إعادة فحص.
- لو الأداة مش متاحة في الجلسة: سجّل **gap** صريح في `a11y.json` (مثلاً `result: "na"` + `note: "allyward.check غير متاح — فحص يدوي فقط"`) وقول للمستخدم، بدل ما تكتب نتيجة من عندك.

### قياسات اطلب تسجيلها (حد أدنى)

- `contrast`: نسبة تباين النص الثانوي والـ disabled والأيقونات — "اللون واضح" مش كفاية، اكتب الرقم والـ selector.
- `touch-target`: ارتفاع/عرض الأهداف القابلة للضغط (≥ 44px مفضل) مع الـ selector.
- `font-size`: مقاس النص العربي الصغير وارتفاع السطر.
- `focus`: وجود مؤشر focus واضح وترتيب Tab منطقي (من غير قفزات غريبة).
- `alt` / `disabled`: الصور المهمة ليها بديل، وحالات disabled مفهومة مش بس باهتة.
- `color-only`: أي معلومة معتمدة على اللون لوحدها (نجاح/خطأ/تحذير).
- سجّل `na` بدل `fail` لحاجات مش مطبقة على السطح، والـ `blocker` لازم يوصف أثر على المستخدم.

## 4) Playbook السلوك (behavior) والحركة

- `awwwards` MCP (لو متاح): `analyze_hover_census` (جرد حالات hover/active/focus)، `get_motion_dna` و`analyze_scroll_map` (بصمة الحركة والسلوك أثناء التمرير)، `analyze_network_capture`، `verify_flow` (تحقق خطوات فلو تفاعلي). `record_site_motion` محتاج ffmpeg والاستدعاءات rate-limited — استخدمه بحكمة واذكر المصدر في `source`/`raw`.
- `chrome-devtools` MCP: محاكاة `prefers-color-scheme` للثيم الليلي، device metrics للمقاسات، شبكة بطيئة/offline لتصوير `loading`/`error`/`offline`، console/network errors، a11y tree، وقياس CLS/long tasks كدليل على "الانتظار والقفز البصري".
  - **تجاوز المالك:** ممنوع الخصم على `prefers-reduced-motion`. سجّل **وقائع الحركة فقط**: المدّ، الـ easing، الـ origin، الانقطاع (interruptible ولا لا)، وأي layout shift — بدون ما تحوّلها لخصم.
- `playwright` / `playwright-cli` / `webapp-testing`: سكربتات تصوير متكررة بنفس الـ ids، محاكاة الحالات، وفحص الفلوّات خطوة بخطوة (أفضل دليل للـ behavior strips).
- `browse` / `browsermcp` (متصفح المستخدم الحقيقي): الفلوّات اللي ورا تسجيل دخول/2FA. **ممنوع** كتابة باسوردات أو حل CAPTCHA — اعمل `handoff` للمستخدم، استنّى، سلّم بعدها، واقفل التابات اللي فتحتها.
- لخّص النتائج في `behavior.json` (checks/measurements + raw) عشان حكام المهارات يستخدموها **كدليل مع** شرائط السلوك، مش بدل عنها. لو أداة مش متاحة، البديل: شرائط السلوك + Behavior pass اليدوي المسجّل بـ `behavior`.

### المحاور الستة — إيه تقيسها فعلياً

- **استجابة فورية:** زمن الرجع بعد الضغط (<300ms للتفاعلات العادية)، hover/press/focus/disabled واضحين، مفيش ضغطة ميتة.
- **الانتظار:** skeleton أو optimistic UI، الزرار متقفل وقت التنفيذ، مفيش spinner على الصفحة كلها، حالة الحفظ/الأوفلاين ظاهرة.
- **نجاح/فشل/استرجاع:** نجاح محدد + الخطوة الجاية، فشل بيقول إيه اللي حصل وإيه اللي اتحفظ + retry، وخطأ الحقل عند الحقل ومحافظ على الإدخال.
- **خطير/تراجع:** Undo واضح للقابل للتراجع، وتأكيد للفعل الخطير بيقول العدد/النتيجة، والخيار الخطير مش افتراضي.
- **حركة/انقطاع:** المدّ، الـ easing، الـ origin (بيطلع من الـ trigger مش من المركز)، قابلية الإلغاء، ومفيش layout shift تحت الإصبع/المؤشر — **بدون خصم على `prefers-reduced-motion`**.
- **متانة:** نصوص طويلة، 0/أرقام ضخمة، حقول ناقصة، صور مكسورة، offline — من غير كسر تخطيط ولا رسائل غامضة.

## 5) أدلة من المتاح فقط

- اعرض/اقرأ الأدوات والـ MCPs الحية في الجلسة الأول (الخطوة 0 في `SKILL.md` و`doctor`) — واستخدم اللي موجود فعلاً.
- **ممنوع** تفعيل أو إضافة MCP جديد، أو تثبيت حزم، من غير موافقة صريحة من المستخدم.
- لو الأدوات مش موجودة: اكتب البديل اليدوي (قياسات DevTools / فحص كود / شرائط سلوك) وسجّل اللي اتغطّى واللي فات في `coverage.missing` و`gaps` — **متعملش دليل من تأليفك**.
- أسماء الأدوات/الـ tools والـ JSON keys بالإنجليزي زي ما هي؛ الكلام حوالينها بالمصري.

## 6) الخصوصية والعدالة

- الأدلة لازم تكون على **نفس النسخة اللي اتقيمت** (نفس الكوميت/الحالة/البناء) — دليل من نسخة قديمة بيضلّل الحكام وممنوع يتحسب.
- **ممنوع بيانات حقيقية** (أسماء عملاء، إيميلات، تليفونات، أكواد، توكنز) جوه `checks`/`measurements`/`raw`. استخدم demo data أو اطمس القيم الحساسة قبل الحفظ.
- **ممنوع تسريب أي كلام من الإيجنت أو درجات سابقة أو رقم هدف للحكام** — الدليل المقاس وصف موضوعي مش تعليق على الجولة.
- الحاكم لازم يسجّل **مصدر الدليل في `evidence`** (مثلاً `allyward.check: contrast .muted = 3.2` أو `chrome-devtools: CLS 0.3`)، عشان الدليل يتتبّع ويتحقّق منه.
- زي باقي القواعد الذهبية: إنت مش حاكم — دورك تجمع الدليل وتسجّله، مش تقيّمه أو تصلّح رد حاكم.

## 7) جدول سريع — tool routing

| نوع الدليل | الأداة/المهارة | الـ tool / الأمر | الملف الناتج | مين بيستخدمه |
|---|---|---|---|---|
| فحص WCAG حتمي على الكود | `allyward` | `allyward.check` | `measured/a11y.json` | skill seats (`a11y`) |
| قياس DOM/styles في متصفح | `allyward-browser-audit` | browser audit | `measured/a11y.json` | skill seats (`a11y`) |
| جرد hover/active/focus | `awwwards` MCP | `analyze_hover_census` | `measured/behavior.json` | skill seats (`behavior`) |
| بصمة الحركة والتمرير | `awwwards` MCP | `get_motion_dna` / `analyze_scroll_map` | `measured/behavior.json` | skill seats (`behavior`) |
| تحقق خطوات فلو | `awwwards` MCP | `verify_flow` | `measured/behavior.json` | skill seats + Behavior pass |
| ثيم/مقاس/offline/CLS | `chrome-devtools` MCP | emulation + metrics | `measured/behavior.json` | skill seats (`behavior`, `color_theme`) |
| تصوير وفحص فلوّات متكررة | `playwright` / `webapp-testing` | `playwright-cli` / سكربت | صور + `measured/behavior.json` | كل الحكام (صور) + skill seats |
| فلوّات ورا تسجيل دخول | `browse` / `browsermcp` | handoff للمستخدم | `measured/behavior.json` | skill seats (`behavior`) |
| جرد ملفات المشروع | CLI / inventory script | `council.mjs inventory` / `inventory.mjs` | `project-inventory.json` | skill seats (سياق الكود) |
| إرفاق الدليل بالجولة | `council.mjs` | `measure … --kind a11y\|behavior --file …` | `rounds/round-XX/measured/<kind>.json` + نسخة في `judging/<token>/seats/<seat>/measured/` | skill seats بس |

> تذكير أخير: `measured/` و`project-inventory.json` **لحكام المهارات بس**. حكام الصور يشوفوا الصور والـ manifest بس — يفضلوا عميان عن القياسات.
