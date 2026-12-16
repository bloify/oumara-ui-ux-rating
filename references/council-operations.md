# Council operations — التشغيل الكامل

مرجع تشغيلي للـ CLI وبنية المجلس. كل الأوامر تتشغل من جذر المشروع (أو أي مكان) والمسار `<dir>` هو مجلد المجلس: `.oumara/ui-rating/<slug>/`.

## 1) التخزين

```
.oumara/ui-rating/<slug>/
  config.json               الإعدادات المجمّدة (الـ CLI بيطبّعها)
  state.json                حالة الجولات، keptRound، noise، الضوضاء، dismissals
  brief.md                  الـ brief المحايد اللي بيوصل للحكام
  compare-brief.md          brief المقارنة العمياء
  noise.json                نتيجة baseline 00 ضد 00b
  inventory.json            (اختياري) جرد المشروع من أمر inventory — بيتنسخ لحزم حكام المهارات
  rounds/
    round-00/
      evidence/             manifest.json + f01.png... (أسماء محايدة)
      round.json            token + خريطة الأسماء الأصلية + hashes + مفتاح A/B + measured
      measured/a11y.json …  (اختياري) أدلة مقاسة آلية: a11y / behavior (envelope فيه source/summary/data)
      judges/<seat>.json    ردود الحكام بعد التحقق
      summary.json          الحسابات (headline, panels, indicators, blockers, gaps, compare, measured)
      compare/<seat>.json   اختيار المقارنة بعد فك التشفير (جولات المرشحين)
      diff.json             الفرق مقابل آخر نسخة محفوظة
      decision.json         keep/revert + الأسباب
      behavior-pass.json    نتيجة Behavior pass
      target.json           نتيجة فحص الهدف
    round-00b/ ... (نفس أدلة 00 بالحرف)
    round-01/ ...
  judging/
    j-xxxxxxxx/             توكن الجولة (بدون أي رقم جولة) — لكل حاكم حزمة مستقلة تحته
      seats/<seat>/         الحزمة الوحيدة اللي تتسلّم للحاكم ده (مفيش فيها حاجة لحاكم تاني)
        shots/manifest.json + f01.png...
        brief.md, rubric.md
        task.md             مهمة الحاكم (من template)
        out/result.json     مكان كتابة رد الحاكم (خارج/داخل الحزمة حسب ما prompt بيقول)
        measured/*.json     أدلة مقاسة آلية — كراسي المهارات بس (مش موجودة أصلاً في حزم الصور)
        project-inventory.json  جرد المشروع — كراسي المهارات بس لو موجود
        compare/            للمقارنة العمياء — image seats بس في الجولات المرشحة (ورقم A/B عشوائي مستقل لكل حاكم)
          compare-brief.md, rubric.md
          A/shots/…  B/shots/…   (الترتيب عشوائي مستقل لكل حاكم)
          task.md, out/result.json
  capture/                  (اختياري) مجلدات التصوير المؤقتة
  report/
    index.html              التقرير النهائي (ستاتيك، يفتح أوفلاين)
    app/                    حزمة Vue المبنية (JS + CSS + خطوط محلية)
    report-data.js|json     بيانات التقرير (window.__OUMARA_REPORT__)
    favicon.svg
    assets/rounds/<round>/… الصور المنسوخة
```

**قواعد نظافة (إلزامية):**
- **`.oumara/` كله ممنوع يترفع على git.** دي أدوات شغل محلية مش جزء من المنتج. `init` بيضيف الـ pattern (`‎.oumara/` أو المسار النسبي لمجلد `.oumara`) تلقائياً في `.git/info/exclude` بتاع الريبو (من غير ما يلمس `.gitignore` المتتبع)، وبيطبع `gitExclude` في ناتجه. لو المجلد مش جوه git repo، مفيش حاجة تتعمل.
- **ممنوع `git add .` أو `git add -A`** جوه المشروع بعد كده؛ أي commit (من الإيجنت أو الـ workers) يضيف مسارات الملفات المعدّلة صراحةً، وقبل أي commit اتأكد إن `git status` مفيهوش أي ملف تحت `.oumara/`. لو ظهر، قف وصلّح الـ exclude الأول.
- **ممنوع** تحذف مجلدات الجولات القديمة من نفسك وقت الشغل؛ التقرير والـ resume بيعتمدوا عليها. المسح بيحصل بس في **الآخر خالص** وبعد سؤال المستخدم وموافقته (شوف §12).

## 2) config.json — الحقول

```json
{
  "schema": "oumara-ui-rating/config@1",
  "slug": "checkout-screen",
  "title": "تقييم شاشة إتمام الطلب",
  "runType": "climb",
  "panel": "dual",
  "mode": "deep",
  "judgeModel": "opencode-go/deepseek-v4.1-flash",
  "language": "ar-EG",
  "productBrief": "متجر إلكتروني مصري؛ شاشة إتمام الطلب فيها عنوان، دفع، وملخص.",
  "project": { "root": "C:/dev/shop", "baseUrl": "http://localhost:5173", "runCommand": "npm run dev", "notes": "" },
  "scope": {
    "surfaces": [
      { "id": "checkout", "name": "إتمام الطلب", "kind": "page", "notes": "" },
      { "id": "address-sheet", "name": "درج العنوان", "kind": "drawer", "notes": "" }
    ],
    "viewports": ["mobile", "tablet", "web"],
    "themes": ["light", "dark"],
    "states": ["default", "loading", "empty", "error", "disabled", "long-content"],
    "locales": ["ar"],
    "includeBehavior": true
  },
  "target": 8.5,
  "floorOffset": 1.5,
  "maxRounds": 6,
  "pauseAfterLosses": 2,
  "noiseFloor": 1.0,
  "targetRule": "both-panels",
  "requireBehaviorPass": true,
  "protected": ["الترويسة فيها لوجو العميل وممنوع تتغير", "اللون الأساسي برتقالي"],
  "overrides": ["أي ملاحظة تخص أداء الصفحة مش ضمن التقييم"],
  "seats": [
    { "id": "img-astra", "kind": "image", "label": "Astra", "maker": "Google", "model": "google/gemini-x", "connector": "subagent", "compare": true },
    { "id": "img-kimi",  "kind": "image", "label": "Kimi",  "maker": "Moonshot", "model": "moonshot/kimi-x", "connector": "subagent", "compare": true },
    { "id": "skill-craft", "kind": "skill", "label": "Craft & System", "connector": "subagent",
      "skills": ["ui-polish", "design-tokens", "ui-ux-pro-max"], "owns": ["hierarchy", "layout", "typography", "color_theme", "consistency"] },
    { "id": "skill-behavior", "kind": "skill", "label": "Behavior & States", "connector": "subagent",
      "skills": ["ux-check", "ui-ux-active", "ui-ux-passive", "motion"], "owns": ["behavior", "affordance"] },
    { "id": "skill-arabic", "kind": "skill", "label": "Arabic, RTL & Copy", "connector": "subagent",
      "skills": ["arabic-ui", "rtl-ui", "ux-writing"], "owns": ["copy_rtl"] },
    { "id": "skill-access", "kind": "skill", "label": "Access, Responsive & Robustness", "connector": "subagent",
      "skills": ["mobile-native", "web-design-guidelines", "break-ui"], "owns": ["a11y", "responsive"] }
  ]
}
```

- `runType`: `climb` (جولات لحد الهدف) أو `review` (تقييم واحد + تقرير، بدون تعديل).
- `panel`: `image` | `skill` | `dual`. `dual` يشترط وجود النوعين النشطين.
- `mode`: `deep` (الافتراضي — الوضع العميق: كراسي خبراء متعددي المهارات) أو `quick` (الوضع السريع — كل حاكم على مجموعة مؤشرات 2 افتراضيًا + اختيار مهارة/أكتر مرة واحدة في الجولة لكل مجموعة + طلب مستقل لكل مهارة يقيّم كل مؤشرات المجموعة + متوسط عشري + نصائح مدموجة؛ أو **Super Quick** عبر `quickVariant: "super"`). 10 مؤشرات ثابتة في كل الأوضاع، وكلها شغالة للمهارات والصور وdual. **ممنوع تغيير الوضع في نص climb بدون baseline مزدوج جديد.**
- `quickVariant` (مع `mode: "quick"` فقط): `"standard"` (الافتراضي — الوضع السريع العادي) أو `"super"` (**Super Quick**: حاكم/حكام شاملين لكل لجنة يقيّموا العشرة مؤشرات في نداء واحد بحزمة مهارات ثابتة + impeccable، بدون choice/expand/طلبات مهارات منفصلة؛ الصور بتعمل مقارنة A/B العمياء جوه نفس النداء. القيمة مع `mode: "deep"` أو قيمة غير `standard`/`super` بترفض).
- `indicatorsPerJudge` (الوضع السريع standard): عدد المؤشرات اللي بيشتغل عليها كل حاكم في الجولة — رقم صحيح من **2 لـ 5**، الافتراضي **2** (الأفضل للدقة). بعد ما المستخدم يختار الوضع السريع في الـ intake اسأله العدد ورشّحله حسب طلبه (دقة → 2، سرعة/توفير → 3–4). المجموعات بتتكوّن تلقائيًا حسب قرابة المؤشرات: مع 2 → (hierarchy+layout)، (typography+copy_rtl)، (color_theme+consistency)، (behavior+affordance)، (a11y+responsive)؛ مع 3 → 4 مجموعات (3,3,2,2) وهكذا. `init` بيرجّع `quickGroups`. **مش مستخدم في Super Quick.**
- `superQuickJudges` (Super Quick): عدد الحكام الشاملين لكل لجنة نشطة — رقم صحيح من **1 لـ 3**، الافتراضي **1** (أسرع: نداء واحد لكل لجنة لكل تقييم). كل حاكم يقيّم العشرة مؤشرات كاملة ومتوسطهم لكل مؤشر هو الدرجة. `dual` = حكام لكل لجنة على حدة (skill N + image N).
- `superQuickSkills` (Super Quick): حزمة المهارات الثابتة لحكام المهارات الشاملين — array أسماء مهارات من غير تكرار، الافتراضي `["ui-ux-pro-max", "ui-polish", "allyward", "arabic-ui"]`؛ `impeccable` (>= 4.13.16) إلزامية فوقها ومش جزء منها. `init`/`status` بيرجّعوها.
- `workerModel` / `workerModels` (اختياري): موديل/موديلات **الـ workers** اللي بينفّذوا الإصلاحات — المستخدم يختارها في الـ intake (والترشيح الافتراضي لو سكت: `opencode-go/hy4-flash` أساسي + `opencode-go/subq-savant-1.4-free` بديل/موازي). كل عنصر نص `"provider/model"` أو object فيه model؛ `init`/`status` بيرجّعوهم. منفصلين تمامًا عن `judgeModel`.
- `captureModel` / `captureModels` (اختياري): موديل/موديلات وكلاء **التصوير/الفحص** المساعدين — أخف وأسرع ويفضل مجاني/قليل التوكنز. قبل ما تبعت agent يصور/يفحص شوف المتاح فعلًا واسأل المستخدم بأداة الاختيار ورشّحله الأخف (مثلاً `opencode/hy4-flash-free` + `opencode/flint-v1.1-free`)، وسجّل اختياره هنا. `init`/`status` بيرجّعوهم.
- `judgeModel` (اختياري): موديل حكام المهارات في الجولات (وكمان حكام الاختيار وطلبات المهارات المستقلة في الوضع السريع). يقبل نص `"provider/model"` أو `"provider/model#variant"` أو object `{ "provider": "opencode-go", "model": "deepseek-v4.1-flash", "variant": "…", "label": "DeepSeek V4.1 Flash 1214 (paid)" }`. `prepare`/`expand` بيرجّعوا `model` جاهز في كل task (بصيغة `provider/model#variant`) عشان يتبعت لباراميتر `model` بتاع الـ subagent. لو المستخدم طلب «المدفوع» استخدم الموديل المدفوع المحدد ومتنزلش لمجاني. لو فاضي، الحكام بيشتغلوا بموديل الإيجنت الافتراضي.
- `imageJudgeModel` (اختياري): نفس الفكرة لحكام الصور المستقلة في الوضع السريع (في العميق `seat.model` لكل صورة seat هو الأولوية).
- **`impeccable` إجبارية (الإصدار 2.0):** الحد الأدنى **4.13.16** (stable، Apache-2.0، تثبيت عالمي بدون vendoring). `doctor` بيرجّع `requiredSkills.impeccable`؛ `init`/`prepare`/`gate`/`ingest` بيرفضوا لوضع المهارات/المزدوج لو مش مثبتة/قديمة (لجنة الصور فقط مسموحة). `references/impeccable-gate.md` فيه التوزيع الكامل على المؤشرات وبوابة `detect` + `audit` + `critique` وschema `gate.json` و`gate` command. رد حكام المهارات لازم يحتوي `impeccable` block؛ P0/P1 من البوابة (بعد `overridden` بتجاوزات المالك) بتمنع `target` لحد الحل أو `dismiss --gate`.
- `target` (0–10)، `floorOffset` (الأرضية = target − floorOffset؛ افتراضي 1.5)، `maxRounds` (6)، `pauseAfterLosses` (2)، `noiseFloor` (1.0).
- `targetRule`: في `dual` — `both-panels` (الافتراضي: الهدف والأرضية لازم يتحققوا في اللجنتين) أو `combined` (على المتوسط المجمّع).
- `requireBehaviorPass`: لو `true` الهدف ما يتحققش غير بـ `behavior-pass.json` حالته `pass` للجولة المحفوظة. الافتراضي: `true` في `climb`، و`false` في `review` (لأن وضع المراجعة تقييم بدون تعديل؛ تقدر تفعّله صراحةً لو عايز تشترط Behavior pass كمان).
- `checkpoint`: `"ask"` (الافتراضي) = بعد كل جولة الإيجنت يبعت ملخص مختصر + توصية «نكمّل ولا نقف؟» ويستنّى رد المستخدم؛ `"auto"` = يكمّل أوتوماتيك مع طباعة التوصية (نفس السلوك لو المستخدم قال «لفّ لحد ما توصل»). في الحالتين قواعد الوقف الإجباري والسقف شغالة.
- `seats[].active: false` يعطّل كرسي من غير ما تحذفه. `connector`: `subagent` | `manual` | `mcp`.
- `image` seat يملك الـ10 مؤشرات تلقائياً. `skill` seat لازم يحدد `skills` و `owns` (المجموع لازم يغطي الـ10). `compare` بيتطبق على image seats بس.
- `protected`: قرارات محسومة للحكام ما يعيدوش فتحها. `overrides`: استثناءات من الخصم.

## 2ب) الاستكمال من مكان التوقف — مجالس قديمة (استكمال / إعادة / نسخة جديدة)

قبل الـ intake وقبل أي `init` في مشروع فيه شغل قديم، شغّل:

```
councils <projectRoot>
```

لو `count > 0` اعرض المجالس بالأرقام (عنوان، نوع، `stage`، آخر جولة محفوظة، الجولات المستخدمة/السقف، `updatedAt`، `next`) واسأل المستخدم صراحةً:

> «لقيت شغل قديم للمشروع ده — تحب تكمّل على القديم، ولا تمسح القديم وتبدأ من الأول، ولا تسيب القديم وتعمل نسخة جديدة؟»

| اختيار المستخدم | اللي يحصل | الأوامر |
|---|---|---|
| **1) أكمل على القديم** | استكمال من نفس النقطة بدون إعادة baseline أو جولات خلصت. `status` بيقول `stage` و`inProgress` و`next` بالظبط (مثلاً `candidate-judging` يبعتك لـ `progress`/الحكام الناقصين، `candidate-ingest` لـ `ingest`، `candidate-decide` لـ `decide`، `behavior-pending` لـ `behavior`، `achieved` لـ `report`). | `status <dir>` ثم `progress <dir> <round>` لو فيه جولة ناقصة → نفّذ `next` |
| **2) امسح القديم وابدأ من الأول** | **بعد موافقة صريحة** (المسح نهائي: config + state + جولات + حكام + تقرير + صور): امسح المجلس وجهّز config جديد واعمل init من الأول، أو استخدم `--force` بعد ما تجهّز الإعداد الجديد. | `reset <dir> --yes` ثم `init <dir> --config <file>`، أو `init <dir> --config <file> --force` |
| **3) سيب القديم واعمل نسخة جديدة** | القديم يفضل زي ما هو؛ بتنشئ نسخة جديدة فاضية في `<dir>-2` (أو `-3`…) وتبدأ منها. `init` بيرجّع `dir` الجديد و`keptExisting` و`newCopy: true`. | `init .oumara/ui-rating/<slug> --config <file> --new-copy` |

- **ممنوع** `reset --yes` أو `init --force` من غير رد صريح من المستخدم على السؤال الثلاثي. لو المستخدم قال «كمّل» وعنده أكتر من مجلس → اسأله يقصد أنهي رقم.
- `--new-copy` بيحدّث `slug` في config النسخة الجديدة لـ `<slug>-2` عشان يطابق اسم المجلد؛ لو حابب تغيّر باقي الإعدادات عدّل config قبل `init`.
- الفرق بين `reset` و`cleanup`: `cleanup` في آخر الشغل بيمسح الكاش/الأدلة بس والتقرير يفضل شغال؛ `reset` بيمسح **المجلس كله** عشان تبدأ من الصفر، وبيحصل بس لو المستخدم اختار «امسح وابدأ من الأول».

## 2ج) الوضع السريع (quick) — التفاصيل الكاملة

الوضع السريع بيغيّر طريقة الحكم مش الـ10 مؤشرات ولا قواعد الضوضاء/`decide`/Behavior pass/الهدف. **كل حاكم بيشتغل على مجموعة مؤشرات (2 افتراضيًا، من 2 لـ 5 عبر `indicatorsPerJudge`) بدل مؤشر واحد** — المجموعات بتتكوّن بقرابة المؤشرات:

| عدد المؤشرات للحاكم | المجموعات |
|---|---|
| **2 (الافتراضي — الأفضل للدقة)** | (hierarchy + layout)، (typography + copy_rtl)، (color_theme + consistency)، (behavior + affordance)، (a11y + responsive) → 5 حكام |
| 3 | (hierarchy + layout + responsive)، (typography + copy_rtl + consistency)، (color_theme + a11y)، (behavior + affordance) → 4 حكام (3,3,2,2) |
| 4 | (hierarchy + layout + responsive + a11y)، (typography + copy_rtl + consistency)، (color_theme + behavior + affordance) → 3 حكام (4,3,3) |
| 5 | مجموعتين (5,5): (hierarchy + layout + responsive + a11y + color_theme) والباقي |

1. **الاختيار مرة واحدة في الجولة لكل مجموعة:** `prepare` بيعمل لكل مجموعة مؤشرات حزمة اختيار (`choiceTasks[]`: `group` + `criteria` + `task` + `out/choice.json`). حاكم المجموعة (جلسة مستقلة) بيجاوب سؤال واحد: **«هتجاوب على المؤشرات دي بمهارة واحدة ولا أكتر؟»** ويختار من `pool` المجموعة (`init` بيرجّع `quickPools` و`quickGroups`؛ pool المجموعة = اتحاد مهارات مؤشراتها). شكل الرد:
   ```json
   { "schema": "oumara-ui-rating/skill-choice@1", "criteria": ["hierarchy", "layout"], "skills": ["ui-polish", "design-tokens"], "reason": "…" }
   ```
   الاختيار مرة واحدة في الجولة لكل مجموعة، مش لكل صورة ومش لكل مؤشر لوحده.
2. **`expand <dir> <round>`:** بعد ما الاختيارات توصل، بيحوّل كل اختيار لطلبات مهارات مستقلة (`skillTasks[]`) — حزمة معزولة لكل (مجموعة × مهارة مختارة) فيها `task.md` فيه مهارة واحدة ومجموعة المؤشرات (`criteria`)، والـ pool/الحزم التانية مش موجودة فيها. `pendingChoices` بيقول أي مجموعة اختيارها لسه ناقص/غير صالح. إعادة تشغيل `expand` آمنة (idempotent).
3. **طلبات مستقلة معزولة:** كل عنصر في `skillTasks[]` يتشغّل في **جلسة/طلب مستقل** ويكتب `out/result.json` بدرجة/ملاحظة/مقترح/دليل/ثقة **لكل مؤشر في المجموعة**:
   ```json
   { "schema": "oumara-ui-rating/skill-score@1", "criteria": ["hierarchy", "layout"], "skill": "ui-polish",
     "scores": {
       "hierarchy": { "score": 8.5, "note": "…", "suggestion": "…", "evidence": ["src/App.vue:1"], "confidence": "high" },
       "layout": { "score": 8.0, "note": "…", "suggestion": "…", "evidence": ["f03.png"], "confidence": "high" }
     },
     "blockers": [{ "criterion": "layout", "title": "…", "where": "…", "why": "…" }], "gaps": [] }
   ```
   الدرجة 0–10 بخطوات 0.5 لكل مؤشر. المهارات ما تشوفش ردود بعضها ولا state ولا جولات.
4. **حكام الصور في الوضع السريع:** `prepare` بيعمل حزم صور مستقلة لكل مجموعة (`scoreTasks[]`، `seat` = `q-image-<group>`، `criteria` = مؤشرات المجموعة) وكل حاكم يقيّم كل مؤشرات مجموعته بنفس `judge-score-image.md`. مفيش مقارنة عمياء في الوضع السريع؛ قرار keep بيعتمد على تحسّن أغلبية وحدات الحكام (المجموعات) + عدم التراجع > الضوضاء.
5. **`ingest` في الوضع السريع:**
   - لكل مؤشر في المجموعة: الدرجة = **المتوسط العشري** (`round2`) لدرجات المهارات المختارة على المؤشر ده — مش متقرّب لـ 0.5.
   - المتوسط العام/اللجنة/المؤشرات كلها بمنزلتين عشريتين (`meta.mode: "quick"`).
   - `judges/q-skill-<group>.json` بيحفظ `scores[criterion].bySkill` لكل مؤشر (كل مهارة بدرجتها/ملاحظتها/مقترحها/أدلتها/ثقتها) و`scores[criterion].mergedSuggestions` (النصائح بعد إزالة المتكرر ودمج المتشابه مع `sources`). حاكم المجموعة = وحدة واحدة في `summary.seats` تملك مؤشرات المجموعة (`owns`).
   - `judges/q-image-<group>.json` لحكام الصور (نفس الفكرة: وحدة لكل مجموعة).
   - لو أي اختيار/expand/مهارة/صورة ناقصة، `ingest` بيرجع `complete: false` و`pending` بالسبب بالظبط.
   - `measure` في الوضع السريع: الأدلة المقاسة تتحفظ في حزم المهارات الموجودة وقت `measure`؛ ولو `expand` اتعمل بعد `measure` الحزم الجديدة بتاخد نسخة تلقائياً.
6. **`progress` / `status`:** في الوضع السريع `phase` بيتنقل بين `choice` → `expand` → `skills` → `complete`؛ `pendingBits` بيقول الخطوة المطلوبة بالظبط.
7. **التقرير:** `meta.mode = "quick"`؛ الدرجات بمنزلتين؛ كارت لكل حاكم مجموعة (فيه كل مؤشرات المجموعة، وكل مؤشر جواه النصائح المدموجة + نتائج المهارات المستقلة)؛ مصفوفة "المؤشرات × المهارات المستقلة"؛ صفحة الإعداد بتعرض الوضع وشرحه.
8. **`noise`/`diff`/`decide`:** نفس المنطق لكن على وحدات الحكام (المجموعات `q-skill-*`/`q-image-*`، كل واحدة `owns` مؤشراتها) وبدقة منزلتين للفروق؛ `computeDiff` بيتتبع كل مؤشر جوه كل مجموعة.
9. **`expand` في الوضع العميق:** مرفوض برسالة إنه للوضع السريع بس.

## 2د) Super Quick (quickVariant: "super") — أسرع وضع

Super Quick يغيّر **عدد النداءات** بس، ومش بيغيّر الـ10 مؤشرات ولا بوابة impeccable ولا double baseline ولا `noise` ولا Behavior pass ولا شروط الهدف/`decide`:

1. **الإعداد:** `"mode": "quick"` + `"quickVariant": "super"` + `"superQuickJudges": 1` (1–3، الافتراضي 1) + `"superQuickSkills": [...]` (الافتراضي `["ui-ux-pro-max","ui-polish","allyward","arabic-ui"]`). شغال مع `panel`: `skill` أو `image` أو `dual`. `judgeModel` لحكام المهارات الشاملين و`imageJudgeModel` لحكام الصور الشاملين.
2. **الكراسي الافتراضية:** `activeSeats` بقت افتراضية: لكل لجنة نشطة `superQuickJudges` كراسي شاملة (`sq-skill-1..N` و`sq-image-1..N`)، كل واحد بيOWN العشرة مؤشرات. مفيش `quickGroups` ولا `quickPools` في Super Quick.
3. **`prepare`:** بيولّد `scoreTasks[]` مباشرة (حزمة معزولة لكل كراسي شامل `judging/<token>/seats/<seat>/` فيها shots + brief + rubric + task + out؛ لحكام المهارات كمان `measured/` و`project-inventory.json` و`impeccable/` بعد gate/measure). **مفيش `choiceTasks` ولا `compareTasks` منفصلة ولا `expand`** (أمر `expand` بيترفض). الناتج فيه `callsPerEvaluation` و`compareEmbedded`.
   - **حكام المهارات:** بيستخدموا قالب `judge-score-skill.md` نفسه لكن بكرسي شامل owns العشرة مؤشرات وskills = `superQuickSkills` (مع مساراتها المثبتة `SKILL_PATHS` + استثناء العزل)؛ لازم يكتب `scores` للعشرة + `impeccable` block بأوامر مسموحة لكل مؤشر من العشرة.
   - **حكام الصور:** بيستخدموا قالب `judge-super-image.md`: يقيّموا العشرة من اللقطات، وفي **جولات المرشحين** لازم يعملوا المقارنة العمياء A/B جوه نفس النداء ويكتبوا حقل `compare` (`pick`, `confidence`, `reason`, `perCriterion`) في نفس `out/result.json` (`compare/A/shots` و`compare/B/shots` + manifests + `compare-brief.md` جوه الحزمة، ومفتاح الترتيب العشوائي في `round.json` بس). في 00 و00b مفيش compare. لو `compare` ناقص/غير صالح في جولة مرشح، `ingest` يرجّع `complete: false` والحاكم يفضل `pending`.
4. **`ingest`:** نفس validation حكام المهارات/الصور + validation `impeccable` + validation الـ `compare` المدمج؛ بيبني `summary` عادي (كراسي owns العشرة مؤشرات، `summary.quickVariant = "super"`، `mode: "quick"`، الدرجات بمنزلتين) و`compare` من المقارنات المدمجة ويكتب `compare/<seat>.json` بعد حل المفتاح.
5. **`progress` / `status`:** `mode: "quick"`, `quickVariant: "super"`, `phase: "judging" | "complete"`؛ `scores.pending` و`compare.pending` بيوضحوا الحكام الشاملين الناقصين وسبب الرفض.
6. **`noise`:** مقارنة لكل مؤشر لكل كرسي شامل (`deltas` = 10 لكل كرسي؛ `round2`)؛ `noise = max(noiseFloor, maxDelta)`.
7. **`decide` / `target` / `behavior`:** نفس القواعد بالظبط — الكراسي الشاملة هي وحدات اللجنة؛ أغلبية الصور من `compare` المدمج لو `compare: true`، وأغلبية كراسي المهارات من تحسّن متوسطاتهم؛ البوابة الإلزامية وbehavior pass زي ما هم.
8. **التقرير:** `meta.mode = "quick"`, `meta.quickVariant = "super"`, `meta.superQuick = { judges, skills }`؛ الشيبس «Super Quick» ووصف الوضع؛ الكراسي في `seats` هي `sq-skill-*`/`sq-image-*` (كل واحد owns العشرة)؛ كارت كل حاكم فيه scores عادية لكل مؤشر (بدون bySkill/mergedSuggestions)؛ مصفوفة **حكام × مؤشرات** (مش مؤشرات × مهارات مستقلة).
9. **`init`/`status`:** بيرجّعوا `quickVariant` + `superQuickJudges` + `superQuickSkills` بدل `quickGroups`/`quickPools`.
10. **مقارنة سريعة للنداءات (لجنة المهارات):** standard quick ≈ `5 × (1 choice + متوسط المهارات المختارة)` نداء لكل تقييم؛ Super Quick `superQuickJudges` (افتراضي 1) لكل لجنة نشطة. بوابة الجودة لسه 3 نداءات (audit + critique A + critique B) لكل تقييم مرشح ومرة عند 00 (تتنسخ لـ 00b).

## 3) الأوامر

| الأمر | بيعمل إيه |
|---|---|
| `doctor` | يفحص Node والمهارات المتثبتة ويقترح كراسي مهارة |
| `councils [projectRoot]` | قراءة فقط: يلاقي المجالس في `<projectRoot>/.oumara/ui-rating/*` (أو يقبل مسار مجلس) ويرجّع لكل واحد `slug/title/runType/panel/status/achieved/stage/keptRound/roundsUsed/maxRounds/updatedAt/hasReport/next` + سؤال المستخدم الثلاثي. لو مفيش مجالس `count: 0`. |
| `init <dir> --config <file> [--force \| --new-copy]` | يتحقق من config، يكتب config.json + state.json + brief.md + compare-brief.md. **`--force`**: لو المجلد فيه مجلس قديم (`state.json`) يمسحه بالكامل ويعيد من الأول (بعد موافقة المستخدم الصريحة؛ بيرفض المجلدات اللي مش مجلس). **`--new-copy`**: يسيب القديم زي ما هو وينشئ نسخة جديدة في `<dir>-2` (أو `-3`…) بـ state فاضي و`slug` جديد `<slug>-2`، ويرجّع `dir` الجديد + `keptExisting`. متعارض مع `--force`. |
| `inventory <dir> [--root <projectRoot>]` | يشغّل `scripts/inventory.mjs` على المشروع (ستاك/راوتس/مكونات/توكنز/سكربتات/أسطح مقترحة) ويكتب `inventory.json` — بيتنسخ تلقائياً لحزم حكام المهارات في `prepare` باسم `project-inventory.json` |
| `prepare <dir> <round> --evidence <dir>` | يجهّز الجولة: نسخ محايد للأدلة + hashes + **حزمة مستقلة لكل حاكم** `judging/<token>/seats/<seat>/` (نسخة صور + brief + rubric + task + `out/`)؛ كراسي المهارات بس بتاخد `measured/` و`project-inventory.json`؛ image seats بـ `compare` بس بتاخد `compare/` بترتيب A/B عشوائي مستقل. لـ `00b` مش محتاج `--evidence`: بياخد أدلة `00` بالحرف **وكمان `measured` بتاع 00**. الناتج: `scoreTasks[]` (`seat, kind, task, output, packageDir, model`) و`compareTasks[]` (`seat, task, output, key, model`). في الوضع السريع standard: `choiceTasks[]` + `scoreTasks[]` (صور) وكلهم فيهم `model`. في Super Quick: `scoreTasks[]` جاهزة مباشرة (كرسي/كراسي شاملين لكل لجنة، بدون choice/expand؛ `compare/` جوه حزمة حكام الصور في جولات المرشحين و`compareTasks[]` فاضي) + `callsPerEvaluation` و`compareEmbedded` |
| `measure <dir> <round> --kind a11y\|behavior --file <json> [--source "…"] [--summary "…"]` | يرفق دليل مقاس آلي (أي JSON object — شوف `evidence-tools.md`) للجولة: يغلّفه في envelope `oumara-ui-rating/measured@1` ويحفظه في `round-XX/measured/<kind>.json` و**ينسخه لحزم كراسي المهارات بس** (`seats/<seat>/measured/`). **اتصل `prepare` قبلها وشغّل الحكام بعدها.** ممنوع على `00b` (بيتنسخ تلقائياً من 00) |
| `gate <dir> <round> --file <gate.json> [--critique-md <md>] [--detect-raw <json>]` | **إلزامي لوضع المهارات:** يتحقق من بوابة `detect + audit + critique` (5 أبعاد /20، 10 heuristics /40، findings P0–P3)، يحفظها في `round-XX/gate/` وينسخ `gate.json` + `critique.md` في `impeccable/` جوه حزم حكام المهارات (عميق: كراسي المهارات؛ سريع: choice + skill tasks). بيمنع `ingest` لو مش مسجلة؛ `00b` بياخد نسخة من 00 |
| `progress <dir> <round>` | قراءة فقط: بيقول مين خلص من الحكام (رد صالح) ومين لسه، ونفس الكلام للمقارنة العمياء — عشان التحديث اللحظي المختصر للمستخدم |
| `ingest <dir> <round>` | يقرأ `out/result.json` بتاع كل حاكم من حزمته، يتحقق من الـ schema، ينسخ الردود لـ `judges/`، يحسب `summary.json` + نتايج المقارنة (كل حاكم بترتيب A/B بتاعه من `round.json`). لو ناقص، `complete:false` و`pending` بتقول مين الناقص |
| `noise <dir>` | يحسب الضوضاء من `00` و`00b`: `noise = max(noiseFloor, أكبر فرق مطلق بين التقييمين)` ويحفظها في state/noise.json ويخلي `keptRound = 00` |
| `diff <dir> <round> [--kept 00]` | يحسب الفرق لكل seat/مؤشر مقابل آخر نسخة محفوظة (بيتعاد تلقائياً في decide) |
| `decide <dir> <round> --changes "…" [--note "…"]` | يطبّق قاعدة Keep/Revert ويكتب `decision.json` ويحدّث `keptRound` و`consecutiveLosses`. `--override keep|revert --reason "…"` للتجاوز اليدوي المسجّل (مثلاً Behavior pass كشف عيب خطير) |
| `behavior <dir> <round> --file <checks.json>` | يسجّل Behavior pass (الحالة pass/fail مشتقة من checks لو مش محددة) |
| `fixbrief <dir> [round] [--criteria a,b,c] [--worker label] [--out file] [--no-commits]` | بعد `decide`/قبل التنفيذ: يبني **worker prompt كامل** من الجولة المحقونة (ملاحظات واقتراحات الحكام كما هي + أدلتها + الـ rubric الكامل للمؤشرات + بوابة impeccable كلها + الأدلة المقاسة + Behavior pass + سجل الجولات السابقة + المهارات/مساراتها + أوامر وفخاخ التحقق + protected/overrides والنطاق) في `fixes/round-<r>/exec-prompt-<worker>.md` و`feedback.json`. اقرأ الملف كامل وابعته **كنص الـ prompt** للـ worker — ممنوع تختصره. `--criteria` لتقسيم المؤشرات على workers غير متداخلين؛ `--no-commits` لو الـ worker مش مسموح له commit |
| `dismiss <dir> --round R --seat S --criterion C --title "…" --reason "…"` | يستبعد blocker معين بعد التحقق إنه غلط (العنوان لازم يطابق blocker في summary) |
| `dismiss <dir> --round R --gate <findingId> --reason "…"` | يستبعد finding P0/P1 من بوابة الجودة بسبب موثّق (يتسجل في `state.dismissedGateFindings`؛ `target` يمشي) |
| `target <dir> [--round R]` | يفحص الهدف والأرضية والـ blockers والـ gaps والـ behavior pass والسقف، ويكتب `target.json` |
| `status <dir>` | حالة المجلس + `stage` + `inProgress` (جولة فيها حكام/مقارنة ناقصة) + `next` للاستكمال من مكان التوقف بالظبط: `baseline-00-not-started/judging`، `baseline-00b-not-started/judging`، `noise-pending`، `next-round`، `candidate-judging/ingest/decide`، `behavior-pending/failed`، `paused`، `budget-exhausted`، `achieved`، ومراحل `review-*` |
| `reset <dir> --yes` | يمسح مجلد المجلس بالكامل (الإعدادات + الجولات + الحكام + التقرير + الصور) بعد موافقة المستخدم الصريحة للبدء من الأول. بدون `--yes` يرفض ويقول الحجم/العدد؛ يرفض المجلدات اللي مش مجلس |
| `report <dir> [--open \| --no-auto-open]` | يبني/يحدّث تقرير تفاعلي ثنائي اللغة (عربي RTL / إنجليزي LTR) من `report-app/dist` في `report/` وينسخ الصور، ويسجّل في `state.report`: `autoOpen` و`generatedAt` و`lastRound` و`path`/`url` — الناتج فيه `autoOpen` و`shouldReopen`. **`--open`**: يعلّم إن التقرير مفتوح (وأول مرة يتفتح) عشان بعد كل جولة يتحدّث ويتفتح/يتعمل reload تلقائيًا؛ **`--no-auto-open`**: يلغي الفتح التلقائي |
| `cleanup-info <dir>` | قراءة فقط: بيحسب حجم/مكان/عدد الملفات القابلة للمسح في فئتين (`temp`: حزم الحكام والتصوير المؤقت، `evidence`: صور الأدلة في الجولات) + حجم صور التقرير اللي تتسيب — عشان تسأل المستخدم بالأرقام |
| `cleanup <dir> --scope temp\|evidence\|all --yes` | يمسح الفئات المختارة؛ **يرفض بدون `--yes`** — متشغّلهوش غير بعد موافقة المستخدم الصريحة على السؤال |

## 3ب) الأدلة المقاسة الآلية (measure) — إزاي تستخدمها

التسلسل الصحيح لأي جولة (baseline أو مرشحة):

```
تصوير (capture) → prepare <dir> <round> --evidence … → measure <dir> <round> --kind a11y|behavior --file … → شغّل الحكام → ingest
```

- **ليه بعد prepare؟** لأن `prepare` هو اللي بيعمل حزم الحكام ويجهّز `measured/` جواها؛ `measure` بينسخ الملف لحزم كراسي المهارات فوراً فأي حاكم مهارة يتشغّل بعدها يلاقيه.
- **`00b` بياخد نفس `measured` بتاع 00 بالحرف** وقت `prepare 00b` (عشان الحكام في التقييمين يشوفوا نفس الحزمة بالملي، والضوضاء تبقى صوت اختلاف الحكام مش اختلاف الأدلة). عشان كده: `measure 00` قبل `prepare 00b`، وممنوع `measure` على `00b`.
- **الأنواع:** `a11y` (فحوصات/قياسات وصول: allyward.check، allyward-browser-audit، قياسات يدوية) و`behavior` (hover census، motion dna، scroll map، network، verify_flow، فحوصات سلوك). التفاصيل والأمثلة في `evidence-tools.md`.
- **الشكل الحر:** الملف لازم JSON object؛ الـ CLI بيحفظه زي ما هو جوه `data` ويضيف `source`/`summary` (summary بيتولد تلقائياً من `checks` لو مش مبعوت).
- **مين بيشوفها؟** حكام المهارات بس (بيقرأوها في `judging/<token>/seats/<seat>/measured/`). حزم حكام الصور **مفيهاش** `measured` ولا `project-inventory.json` أصلاً — عشان تفضل صورية بالكامل.
- **هل بتأثر على `target` آلياً؟** لأ. الـ rubric والـ target زي ما هما: الحاكم يقيّم ويحط الدرجة/blocker. الأدلة المقاسة بتغلب التقدير البصري عند حكام المهارات (قاعدة في `rubric.md`)؛ لو فحص حتمي فيه `fail` مؤثر، الحاكم المختص يسجله في ملاحظته/blocker. الـ report بيعرض الأدلة كاملة (checks + measurements + raw) في قسم "أدلة مقاسة آلية".
- **لو الأداة مش متاحة:** متألّفش قياس. كمّل بشرائط السلوك/Behavior pass اليدوي وسجّل الناقص في `coverage.missing` أو `gaps`.

### inventory (`project-inventory.json`)
`council.mjs inventory <dir>` (أو `node scripts/inventory.mjs <root> --json`) بيطلع ستاك المشروع، الراوتس، المكوّنات المصنّفة (modals/drawers/toasts/forms/…)، ملفات التوكنز، أوامر التشغيل/التست، وأسطح مقترحة. استخدمه في الـ intake (راجع المقترحات مع المستخدم — دي مش بديل عن سؤاله)، وفي حزم حكام المهارات (بيوصل تلقائياً مع `prepare` لو `inventory.json` موجود في مجلد المجلس). حكام الصور مش بيشوفوه.

## 4) قاعدة القرار (decide)

الجولة المرشحة تتحول لـ **kept** (النسخة المحفوظة الجديدة) لو **كل** الشروط دي:

1. **مفيش تراجع أكبر من الضوضاء:** مفيش أي `seat/مؤشر` نزل بمقدار أكبر من `noise` مقارنة بآخر نسخة محفوظة (النزول بيساوي الضوضاء مسموح). النزول الأقل من الضوضاء يتسجل في `withinNoiseDrops`.
2. **شرط لجنة الصور (لو موجودة):**
   - لو فيه image seats بـ `compare:true`: **أغلبية صريحة** (`> النص`) اختارت النسخة الجديدة في المقارنة العمياء. التعادل = فشل.
   - لو مفيش مقارنة (كل الـ image seats `compare:false`): أغلبية image seats متوسطهم تحسّن.
3. **شرط لجنة المهارات (لو موجودة):** **أغلبية صريحة** من skill seats متوسط درجاتهم (على المؤشرات المملوكة لهم) تحسّن مقارنة بآخر نسخة محفوظة.

غير كده → **revert**. **ممنوع** تعدّل فوق تغييرات خسرت. اعمل revert للـ commits بتاعتها. لو فيه إصلاحات منفصلة وواضحة تقدر تنجّيها (survivors): ارجع اللي خسر بس، صوّر الباقي كجولة `<n>r`، وشغّل الحكام عليها مرة واحدة مقابل نفس النسخة المحفوظة. لو النتيجة مش واضحة أو خسرت → ارجع الجولة كلها. الجولة `<n>r` بتتحسب ضمن عدد الجولات.

**ملاحظة على الأدلة المطابقة:** `decide` هيرفض لو الـ hashes بتاعة الصور مطابقة بالحرف لآخر نسخة محفوظة — يعني مفيش تصوير جديد بعد التعديلات.

## 5) تشغيل الحكام (كل جلسة جديدة، أعمى)

### عبر subagent (OpenCode / Claude Code / Codex …)
بعد `prepare`:

1. اقرأ من ناتج `prepare`: `scoreTasks[]` و `compareTasks[]` (كل عنصر فيه `seat`, `task`, `output`؛ و`scoreTasks` فيه كمان `packageDir` = الحزمة المعزولة بتاعة الحاكم، و`compareTasks` فيه `key` السري — خليه معاك إنت بس).
2. لكل seat: شغّل **subagent جديد مستقل** (مفيش مشاركة سياق ولا session ولا حتى ترتيب شغل مع حكام تانيين) وأمره:
   > "اقرأ الملف `<task>` ونفّذ المهمة حرفياً. اكتب النتيجة JSON في `<output>`. متقراش أي حاجة برّه `<packageDir>` **ما عدا ملفات مهاراتك الموكلة ليك (`SKILL.md` ومراجعها) والمهارة الإلزامية `impeccable` من مجلدات تثبيتها أو أداة `skill` — دي مسموحة ومطلوبة ومش جزء من مجلس الحكم.**"
   - **استثناء العزل ده مقصود:** استقلال الحكم معناه إن الحاكم مايشوفش حزم/ردود حكام تانيين ولا state/rounds/git history — **مش** إنه يتعمى عن ملف المهارة اللي بيحكم بيها. `prepare`/`expand` بيحطوا المسارات المثبتة جوه `task.md` (`SKILL_PATH`/`SKILL_PATHS`)، وسيبه يقرأ المهارة. لو المهارة مش مثبتة فعلًا ساعتها الـ gap مبرر.
   - **متبعتش للحاكم غير حزمته هو** (الجلسة بتشوف الملفات على الجهاز، فالأمر يحدد له الحزمة بتاعته بس، ومتذكرش له مسار `judging/<token>` كله ولا أسماء حكام تانيين).
   - اختار الموديل حسب الكرسي: image seats → موديل بيفهم الصور؛ skill seats → موديل قوي في استخدام الأدوات وقراءة الكود. لو الـ harness بيسمح بتحديد الموديل، استخدم اللي المستخدم اختاره ومتسرّبش نموذج من عائلة الموديل الأساسي (عشان ما يصححش لنفسه) وفضّل 3 عائلات مختلفة للـ image seats.
   - شغّل الحكام **بالتوازي** لو ممكن. تقدر تشغلهم على دفعات لو فيه حد أقصى للتوازي.
3. لو الحاكم ردّه JSON في الشات مش في ملف: احفظه بنفسك في `output` (بعد ما تتأكد إنه JSON نضيف — لو فيه كلام حواليه، خد الـ JSON block بس). لو الرد مش JSON، اطلبه تاني من نفس الحاكم؛ متصلّحش الدرجات بإيدك.
4. **المقارنة العمياء:** نفس الكلام لـ `compareTasks[]` — لكل image seat حزمة مقارنة جوه مجلده (`<packageDir>/compare/`) وترتيب A/B عشوائي **مستقل لكل حاكم**؛ حاكم مستقل (أو نفس الحاكم في **نداء مستقل** بعد ما يخلص الـ score، لكن الأفضل جلسة/نداء منفصل) يقرأ `<packageDir>/compare/task.md` ويكتب في `<packageDir>/compare/out/result.json`. متقولوش إيه اللي "جديد" ولا "قديم".
5. لما يخلصوا: `ingest <dir> <round>`. لو `complete:false`، الـ `pending` بيقول مين الناقص. شغّل الناقص بس بنفس الـ task (نفس حزمته) وأعد `ingest` — **ممنوع** تحل محل حاكم ناقص برأيك.

### عبر MCP / أداة خارجية (`connector: "mcp"`)
- ملف `task.md` (داخل حزمة الحاكم) هو الـ prompt الكامل. ابعت محتواه للأداة الخارجية مع مسارات الصور/المجلد اللي محتاجها (من `packageDir` بتاعه بس).
- لو الأداة مش بتوصل للملفات المحلية، ابعتلها الصور كـ image inputs + الـ manifest + الـ brief + الـ rubric (نفس المحتوى؛ ولو الحاكم مهارة: كمان `measured` + `project-inventory.json`).
- أي رد يرجع → لازم يكون JSON بنفس الـ schema. احفظه في `output` بتاعه (أو `compare/out/result.json` جوه `compare/` بتاعته) واعمل `ingest`. لو الأداة ما بترجعش JSON صالح، اعتبرها pending واطلب مرة تانية أو حوّلها `manual`.
- لو الأداة الخارجية أنسب كـ **حاكم مهارة** (عندها وصول للملفات وتشغّل أوامر)، ابعتلها مهمة الكرسي من نوع `skill` (نفس `judge-score-skill.md`) بدل الـ image.

### manual
- `prepare` جهّز كل حاجة. الحاكم البشري/الموديل اليدوي ياخد **مجلد حزمته هو** `judging/<token>/seats/<seat>/` (أو `.../compare/` بس للمقارنة) — **ماتديش اللي برّاه**.
- يقرأ `task.md`، يشوف الصور (والأدلة المتاحة ليه)، يكتب `out/result.json`.
- بعدين `ingest` عادي.

### تهيئة الموديلات (discovery)
- لو مش عارف إيه الموديلات المتاحة اللي بتفهم صور: شوف أدوات/قائمة الموديلات المتاحة عندك في الـ harness (مثلاً `opencode models` أو أداة البحث عن موديلات) — **اعرض على المستخدم 3–5 مرشحين وسببه** واتفقوا. متختارش من دماغك ومتستخبيش لو مش متأكد إن الموديل بيقرأ صور.
- **استبعد** عائلة موديل الإيجنت الأساسي من image seats لو ممكن.
- الـ skill seats مش لازم يكونوا vision: المهم يقدروا يقرأوا ملفات ويشغلوا أدوات.

## 6) سير الجولة (climb)

1. **Intake** (شوف SKILL.md) → `config.json` → `init`.
2. **Baseline مزدوج:** صوّر الأدلة (manifest + صور) → `prepare <dir> 00 --evidence capture/baseline` → **`gate <dir> 00 --file gate.json --critique-md critique.md`** (impeccable: context + detect + audit + critique) → `measure` للأدلة المتاحة (قبل `00b`!) → شغّل الحكام → `ingest <dir> 00` → `prepare <dir> 00b` (بياخد نفس أدلة 00 بالحرف + نفس `measured` و`gate`) → شغّل الحكام (جلسات جديدة برضه!) → `ingest <dir> 00b` → `noise <dir>`. دلوقتي `keptRound = 00` والضوضاء معروفة.
3. **لوب الجولات:** جولة `01`, `02`, … (والسقف `maxRounds`):
   - حلّل ملاحظات الحكام على آخر نسخة محفوظة (اللي اتقبلت). تحقق من الملاحظات على الصور/الكود، ولو فيه لبس → اسأل المستخدم (بوابة الغموض). **ولّد الـ worker prompt بالأمر `fixbrief <dir> <keptRound> --worker <label> [--criteria ...]`** — بيجمع كل الملاحظات والاقتراحات والأدلة والـ rubric والبوابة والأدلة المقاسة وسجل الجولات جوه البرومت؛ **ابعته كنص الـ prompt كامل للـ worker (متختصروش)**. وزّع المؤشرات على workers غير متداخلين في الملفات.
   - نفّذ الإصلاحات: **worker subagent** (أو أكتر) ينفّذ كل الاقتراحات على الأسطح المحددة؛ يحترم `protected`/`overrides`؛ يعمل commit مستقل لكل إصلاح قابل للعزل (أو `--no-commits`). حافظ على شغل المستخدم غير المتعلق.
   - تحقق من التسليم ومعايير القبول: build/tests/typecheck/لينت + راجع Checklist Done/Not done والفحوصات؛ لو بند Done من غير فحص حقيقي أو فشل رجّعه لنفس الـ worker قبل التصوير. صلّح أي كسر ظاهر قبل التصوير.
   - **صوّر** نفس المصفوفة (نفس الـ ids) → `prepare <dir> <n> --evidence capture/r<nn>` → **شغّل بوابة الجودة الإلزامية** (`detect` + `audit` + `critique`) وسجّلها بـ `gate <dir> <n> --file gate.json --critique-md critique.md`، وبعدها `measure` للأدلة المقاسة.
   - **عميق:** شغّل حكام الـ score + حكام المقارنة العمياء (جلسات جديدة) → `ingest <dir> <n>`.
   - **سريع:** `choiceTasks` (جلسة مستقلة لكل مؤشر) → `expand <dir> <n>` → `skillTasks` + `scoreTasks` (كل واحدة طلب مستقل معزول) → `ingest <dir> <n>`.
   - **Super Quick:** `prepare` يولّد `scoreTasks` مباشرة (نداء لكل حاكم شامل لكل لجنة؛ الصور بتقارن A/B جوه نفس الطلب) → شغّل كل حاكم في جلسة جديدة → `ingest <dir> <n>`.
   - `decide <dir> <n> --changes "…" --note "…"`.
     - **keep:** اعمل **Behavior pass** حقيقي (شوف تحت) للفلو المتأثر وسجّله بـ `behavior`، وبعدين `target <dir>`. لو الهدف اتحقق → **خلص** واعمل التقرير. لو لأ → الجولة اللي بعدها.
     - **revert:** رجّع commits الجولة. لو فيه survivors منفصلين: كرّر التصوير/الحكام كـ `<n>r` مرة واحدة (قواعد `decide` نفسها). بعدين شوف الحالة:
       - `consecutiveLosses >= pauseAfterLosses` → **وقف إجباري** واقفل مع المستخدم: اشرح الخسارتين، اللي لسه مفتوح، والخطة المقترحة، واستنّى قراره.
       - `roundsUsed >= maxRounds` → وقف واعمل تقرير نهائي باللي اتحقق واللي لسه ناقص.
4. **التقرير:** `report <dir>` ثم ملخص قصير في الشات.

### `review` (مراجعة بدون تعديل)
`prepare <dir> 00 --evidence …` → شغّل الحكام (score بس؛ مفيش مقارنة) → `ingest <dir> 00` → `behavior <dir> 00 --file …` (اختياري لكن مفيد) → `target <dir> --round 00` (بس للعرض؛ التقرير مش محتاج تحقيق) → `report <dir>`. ممنوع تعدّل كود في وضع المراجعة.

## 7) Behavior pass — فحص السلوك الحقيقي

بيتعمل بعد كل جولة **kept** (وعلى الأقل قبل إعلان تحقيق الهدف). بنمشي الفلو المتأثر فعلياً بأدوات المتصفح/الجهاز (مش صور ثابتة) ونسجّل `checks.json`:

```json
{
  "round": "01",
  "status": "pass",
  "by": "agent",
  "summary": "جرّبت فلو الحذف والـ undo وحالة الفشل على موبايل وويب.",
  "checks": [
    { "area": "keyboard", "item": "Tab يوصل لكل عناصر الحوار و focus واضح", "result": "pass", "evidence": "Playwright: Tab x6، focus ring ظاهر" },
    { "area": "dismiss", "item": "Escape يقفل الدرج ويرجّع الفوكس للزرار", "result": "pass", "evidence": "Playwright" },
    { "area": "async", "item": "الفشل بيعرض retry وبيحافظ على الإدخال", "result": "pass", "evidence": "شبكة بطيئة/offline" },
    { "area": "resize", "item": "zoom 200% و RTL مفيهمش قص", "result": "pass" }
  ]
}
```

غطّي حسب اللي اتغير وقدرتك: كيبورد (تاب/فوكس/Enter/Escape/فوكس ريترن)، hover/press/اضغط-واضغط طويل، resize/zoom و RTL، العناصر العائمة قرب الحواف ووسط التمرير والكيبورد الافتراضي، التحميل البطيء والفشل والـ retry، والـ toasts/Undo. أي `fail` خطير → `behavior` تبقى fail وتمنع تحقيق الهدف (لو ظهر بعد `decide keep`، اعمل revert للـ commit المسؤول بـ `--override revert --reason "Behavior pass: …"` أو صلّحه في جولة جديدة، وسجّل ده للتقرير). حط `na` للحاجات مش المطبقة على السطح.

## 8) الهدف (`target`)

- لكل لجنة: **المتوسط ≥ الهدف** و**كل مؤشر مملوك ≥ (الهدف − floorOffset)**.
- في `dual` مع `targetRule: "both-panels"`: الشرطين لازم يتحققوا في لجنة الصور **و** لجنة المهارات.
- `combined`: المتوسط الكلي (متوسط الـ 10 مؤشرات من كل الحكام) ≥ الهدف وكل مؤشر ≥ الأرضية.
- **مفيش blockers شغالين** (blockers اللي حاكم سجّلها في الجولة دي ما لم تكن dismissed بـ سبب موثّق).
- **مفيش gaps** (أي فجوة دليل لازم تتسد وتتصور وتتحكم تاني — أو تتشال بمقابل).
- **Behavior pass = pass** (لو `requireBehaviorPass`).
- السقف: `roundsUsed` = عدد الجولات المرشحة المقضية (`01`, `01r`, `02` …). لو وصل `maxRounds` بدون تحقيق → `budgetExhausted`، والتقرير يقول الحقيقة.

## 9) Retry / pending / أعطال

- **حاكم ناقص:** `ingest` يرجّع `pending` بالاسم والسبب. صلّح السبب (schema غلط، ملف مش مكتوب) وأعد تشغيل **الناقص بس** بنفس الـ task، وبعدين `ingest` تاني. **ممنوع** تملأ مكانه بنفسك أو تحسبه من عندك.
- **رد JSON فيه أخطاء schema:** الـ `ingest` بيقول الأخطاء بالتفصيل. اطلب من نفس الحاكم (جلسة جديدة) يصححها — أو لو الخطأ بسيط في التغليف (فين الـ JSON) استخرجه الإيجنت الأساسي من غير تغيير في المحتوى. متعدّلش الدرجات.
- **صور مشتركة بالحرف بين جولتين:** `decide` يرفض — يعني نسيت تصور بعد التعديل.
- **نسيت `behavior`:** `target` هيفشل — سجّله.
- **النسخ:** لو هتنسخ councilDir، انسخ الكل بما فيه `judging/` و`rounds/`.

## 9ب) التنظيف في الآخر خالص (بس بعد سؤال المستخدم)

بعد ما التقرير النهائي يتسلّم والملخص يتبعت — **وفي آخر المحادثة خالص** — شغّل:

```bash
node scripts/council.mjs cleanup-info .oumara/ui-rating/<slug>
```

الناتج JSON فيه `categories.temp` و`categories.evidence` و`categories.reportAssets` و`reclaimable` — كل واحدة فيها `paths` و`files` (العدد) و`bytes`/`human` (الحجم) و`label`/`note`. اعرض على المستخدم بالأرقام:

- **الحجم الإجمالي القابل للمسح** + **المكان** (`dir` والفئات) + **عدد الملفات** لكل فئة.
- وضّح: `temp` (حزم الحكام المعزولة + مجلدات `capture/` المؤقتة) مسحه آمن؛ `evidence` (صور `rounds/*/evidence`) مسحه يسيب التقرير شغال بس يمنع إعادة التحكيم/المقارنة القديمة من غير تصوير جديد؛ `report/assets` **مش للطول** لأنه بيشغّل صور التقرير.
- اسأل صراحةً: «نمسح الصور والملفات المؤقتة اللي مش محتاجينها تاني؟» واستنّى رد.
- لو وافق: `cleanup <dir> --scope temp --yes` (أو `evidence` أو `all` لو وافق على الأدلة كمان) وبلّغه اللي اتمسح. لو رفض أو سكت: **متمسحش حاجة**.
- الأمر بيرفض الشغل من غير `--yes`، ومش بيلمس `report/` ولا `summary.json` ولا `decision.json` ولا `config.json`.

## 10) Resume

- `status <dir>` يقول لك فين وقفت والخطوة الجاية. `state.json` فيه `rounds` (complete/decided/kept/outcome/headline/delta/behaviorPass) و `keptRound` و `noise`.
- لو الجولة متجهزة ولسه الحكام ما ردّوش: اقرأ `rounds/round-<n>/round.json` → `packages[seatId]` فيه `task` و`output` و`dir`؛ شغّل الناقص من `task` بتاعه ثم `ingest`.
- لو الجولة اتقيّمت و`complete` ولسه مفيش قرار: `decide`.
- متعيدش تصوير جولة محفوظة ولا تعيد تقييم شغل خلص إلا لو الـ config اتغير (أو `--force`).

## 11) يتعارض مع إيه؟

- أي تعديل بره الأسطح المختارة أو في protected decisions → **ممنوع**.
- أي محاولة تغيّر الدرجات أو تحسب حاكم بنفسك أو تكمّل بلا حكام → **ممنوع**.
- أي **MCP/حزمة/هوك جديد** من غير موافقة المستخدم → **ممنوع**.
- أي حكم على صور/شاشات مش موجودة أو مش متصورة → **ممنوع**.
