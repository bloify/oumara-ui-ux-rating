# ADR-002 — ترقية المجالس القديمة في نفس المكان (Backfill) + أنماط UI SDK من Vercel Labs

- **التاريخ:** 2026-12-16
- **الحالة:** مقبول ومطبَّق — **أعداد المكتبة في البند (ب) اتوسّعت بـ ADR-003** (بقت 518 نمطًا في 31 تصنيفًا و61 مصدرًا؛ أنماط UI SDK نفسها 37 كما هي)
- **المجال:** `oumara-ui-rating` — الترقية من ما قبل 3.0، التقرير، مكتبة الأنماط
- **يُعدّل:** ADR-001 (بند منع استكمال المجالس القديمة + عدد أنماط المكتبة)

## السياق

1. بعد إطلاق Rubric 3.0 (ADR-001) كان الكود بيرفض المجالس القديمة (rubric 2.0 أو غير مختومة) برسالة «لازم baseline مزدوج جديد في مجلس/نسخة جديدة». ده كان قاسي على مجالس فيها شغل حقيقي (مثل `report-app` و`report-app-2`): المستخدم عايز يكمل في **نفس المجلد** مع الحفاظ على الجولات القديمة في التقرير ومن غير إعادة تصوير/إعادة تحكيم كامل.
2. مكتبة الأنماط كانت 325 نمطًا في 23 تصنيفًا، ومع إطلاق **UI SDK من Vercel Labs** (12 نوفمبر 2026، `ui-sdk.dev` / `vercel-labs/ui`) ظهرت أنماط سلوكية جديدة تستحق تكون مرجعًا للحكام: سلوكيات قابلة للتركيب (Roving focus، Typeahead، Popup dismissal/focus return، Modal inert، Sheet على الموبايل، Top layer، دخول/خروج الطبقات)، عقود تنسيق `data-slot`/سمات الحالة/CSS variables، وجسر الوكلاء (`createAgent` snapshot/act + WebMCP + صلاحيات + تاريخ/Undo) مع 55+ مكوّن بلا ستايل.

## القرار

### أ) ترقية المجالس القديمة في نفس المكان (`council.mjs migrate <dir>`)

1. **مفيش رفض للمجالس القديمة:** `loadCouncil` بيقبل الحالة القديمة في وضع `allowLegacy`؛ `status` و`councils` بيعرضوها بـ `stage: "legacy-upgrade-needed"` والخطوة الجاية `migrate <dir>`. باقي الأوامر بترفض برسالة توجّه لـ `migrate`.
2. **ترقية غير مدمّرة:** `migrate` بيعمل Backup مرة واحدة (`config.pre-v3.json` + `state.pre-v3.json`)، يحوّل `config.json` (يشيل `hierarchy` من `owns` ويسيب `layout` المدموج + يضيف `overallJudges: 1` وأي defaults 3.0)، **و`summary.json` الأصلي والجولات القديمة ما بتتعدلش**.
3. **Backfill بدون إعادة تصوير:** لكل جولة قديمة مكتملة (00، 00b، 01…) تتجهّز حزمة لحاكم/حكام الشكل العام (`judging/mig-<token>/seats/ov-N/`) فيها: صور الجولة الموجودة، brief/rubric 3.0، مكتبة الأنماط، `measured/`، البوابة القديمة لو موجودة، و`other-indicators.md` + `task.md` فيه ملاحظات/أرقام الحكام القديمة **inline** بعد دمج hierarchy+layout في الملاحظات والأدلة والـ blockers. الحكام يشتغلوا read-only، **impeccable فقط**، ويكتبوا نتيجة 3.0 (`overall_look` + `patternGaps` إلزامية + `impeccable`).
4. **التطبيع والدمج:** بعد ردود الحكام، `migrate` يتحقق منها ويكتب:
   - `rounds/round-XX/judges/ov-N.json` (جديد، مش متعارض).
   - `rounds/round-XX/summary-v3.json`: `layout = متوسط hierarchy+layout` لكل حاكم/مؤشر، الـ9 مؤشرات، `overall_look` من الـ Backfill، seats الجديدة + `ov-*`، `headline = (2×overall+sum9)/11`، blockers مترجمة (hierarchy→layout) + blockers/gaps/patternGaps حكام الشكل العام، و`legacy: true` + `legacyRubric`. `readSummary` بيفضّل `summary-v3.json` لو موجود.
   - `noise.json` جديد من `summary-v3` لـ `00` و`00b` (شامل layout المدموج + overall_look) + `state.noise`.
   - `state.rubricVersion = "3.0"` و`migration: { from, method:"backfill", status:"completed", rounds, noise, overallJudges, … }`، و`keptRound` زي ما هو.
5. **توافق الوضع السريع القديم:** الجولات القديمة بتحتفظ بمجموعاتها القديمة (`legacySeats` + `details` مطبّعة) في التقرير. الجولة الجديدة 3.0 بتتجمّع بمجموعات جديدة؛ `computeDiff` بيضيف `indicatorDeltas` للمؤشرات غير المغطاة بمطابقة seats (أو عند تطابق جزئي/كلي للمجموعات القديمة)، و`decide` بيستخدم أغلبية المؤشرات (`panelDelta`) لما التغطية جزئية، عشان القرار يفضل صحيح من غير مقارنة مجموعات غير متكافئة.
6. **`fixbrief` على جولة قديمة:** بيطبّع تفاصيل الحكام وقت القراءة (idempotent) فيدمج ملاحظات/اقتراحات hierarchy داخل layout بدل ضياعها.
7. **Idempotent:** إعادة تشغيل `migrate` بعد الترقية بترجّع `alreadyMigrated: true`؛ `--force` يعيد تجهيز حزم الـ Backfill.
8. **حدود:** لو فيه جولة قديمة لسه غير مكتملة (prepared/judging)، `migrate` يعمل Backfill للجولات المكتملة فقط؛ الجولات الناقصة تحتاج استكمال أو إعادة تجهيز تحت 3.0. لو `00b` مش موجود، الـ noise يستنى `noise` 3.0 العادي.

### ب) أنماط UI SDK من Vercel Labs

- إضافة تصنيف جديد `vercel-ui-sdk` (اسمه بالعربي: «أنماط UI SDK (Vercel) — سلوكيات جاهزة للوكلاء») بـ **37 نمطًا**: 4 `must` (Roving focus، عقد إغلاق الطبقات، إرجاع التركيز، Modal inert/scroll lock)، 20 `standard` (Anchored popup placement، Typeahead، Sheet موبايل، Top-layer، Enter/exit lifecycle، data-slot/state attributes، Token input، Command menu، Number input، OTP paste، Rating partial، Resizable persist، Meter vs Progress، Date/time locale parts، Menubar/Toolbar single tab stop، Overlay host، Scroll area، Collapsible height…)، 13 `optional` (CSS variable hooks، Agent snapshot/permissions/WebMCP/history-undo، Trigger menu @/#، Multi-select Shift/Ctrl، Drag reorder keyboard، Virtualized list، Pan/zoom viewport، Timeline arrows، Link hover card، Waterfall).
- المكتبة بقت **362 نمطًا في 24 تصنيفًا (65 must، 216 standard، 81 optional)**، الإصدار `1.1.0`.
- المصادر اتضافت في `sources` (ui-sdk.dev docs + Introducing UI SDK changelog + GitHub vercel-labs/ui). لأن UI SDK لسه Beta، الأنماط المتقدمة الخاصة بيه (agent bridge، WebMCP، CSS variable hooks) اتسابت `optional`/`standard` بدل `must`؛ الأساسيات السلوكية المتعارف عليها (إغلاق الطبقات، التركيز، Roving focus) هي اللي `must`.

## البدائل المدروسة
- **إلزام المستخدم بمجلس/نسخة جديدة للقديم:** رفضه المستخدم صراحةً؛ بيكسر الاستكمال ويفقد تاريخ الجولات في نفس المكان.
- **إعادة baseline 3.0 كامل (بكل الحكام) على أدلة آخر نسخة:** أصح إحصائيًا لكن أغلى بكتير (إعادة اختيار/expand/تحكيم كامل). اخترنا Backfill لحكام الشكل العام فقط لأنه الحاجة الوحيدة المفقودة فعليًا؛ الـ9 مؤشرات القديمة اتحوّلت حسابيًا (دمج hierarchy+layout) والضوضاء اتوسعت بالفروق الجديدة.
- **نسخ/إعادة كتابة summary.json الأصلي:** مرفوض؛ الحفاظ على الأصل + `summary-v3.json` مشتق أأمن للتدقيق والرجوع.
- **جعل كل أنماط UI SDK إلزامية:** مرفوض لأنها Beta وحديثة؛ `must` للأساسيات السلوكية المتعارف عليها بس.

## النتائج والتبعات
- المجالس القديمة (`report-app` و`report-app-2` وغيرهما) تقدر تكمل في نفس المجلد: `status` → `migrate` → شغّل حكام الشكل العام (2–3 نداءات حسب عدد الجولات) → `migrate` → `fixbrief`/جولة جديدة/`patterns`/`report`.
- تكلفة الترقية: 0 صور جديدة، ونداء شغل عام واحد لكل جولة قديمة (مضروب في `overallJudges`)، والـ Backup متاح للرجوع.
- التقرير بيعرض الجولات القديمة ببيانات مطبّعة (layout مدموج + كارت الشكل العام + patternGaps)؛ في الوضع السريع القديم تفضل بطاقات المجموعات القديمة `legacySeats`.
- حكام المكتبة عندهم مرجع أدق للسلوكيات الحديثة (خصوصًا الطبقات/التركيز/الوكلاء).

## الاختبار والتحقق
- `node scripts/selftest.mjs` → **38 check passed**، منها سيناريو كامل للمجالس القديمة: `status` قديم → `migrate` يجهّز مهام Backfill + Backup + config محوّل → نتائج شكل عام → `migrate` نهائي → `summary-v3` + noise + patterns/status/report/fixbrief + idempotent. وسلامة المكتبة 362/24/65 وتصنيف UI SDK و37 نمطًا ومصادر ui-sdk.dev ومزامنة الملفات المولّدة.
- تجربة يدوية على نسخ من `report-app` (قديم deep: 00/00b/01) و`report-app-2` (قديم quick: 00/00b): الترقية، تقرير الجولات القديمة وعرض الحكام، وجولة 01 جديدة بالوضع السريع 3.0 ثم `decide keep` بنجاح (مع تأكيد أن القرار استخدم مؤشرات اللجنة الـ9 عبر `panelDelta` وتقرير يعرض الجولة القديمة بمجموعاتها `legacySeats` + الجولة الجديدة).
