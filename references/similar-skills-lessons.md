# دروس من مهارات ومشاريع مشابهة (v4.0)

مرجع مختصر بالأفكار اللي اتبنَت منها أنظمة v4.0 في المهارة. المبدأ: نتعلم **آليات** مش ننسخ كود. أي كود مقتبس حرفيًا لازم يكون بترخيص متوافق (MIT / Apache-2.0 / BSD / ISC) ومع ذكر المصدر؛ المشاريع بدون ترخيص واضح تتعلم منها كأفكار بس.

## 1) أنماط اتطبّقت فعلًا في v4.0

| المصدر (محلي/عام) | الفكرة | التطبيق عندنا |
|---|---|---|
| `design-hillclimb` (MIT) — https://github.com/amElnagdy/design-hillclimb | إعادة تشغيل الحكام الناقصين فقط بنفس الأدلة + hash للمدخلات + baseline مزدوج + رفض الترقيع فوق الخسارة | `tasks` / `submit` بيعيدوا تشغيل الـ pending/invalid بس؛ `evidenceHashes` بتتحقق في `integrity`؛ نفس قواعد الضوضاء وKeep/Revert |
| `claude-session-cost` (MIT) | تكلفة فعلية لكل طلب (tokens in/out + أسعار لكل مليون) مع ملف atomic وbudget gates | `budget` + `usage.jsonl` + `pricesPerMTok` + `warnAtPercent` + منع `submit` بعد الحد مع `--allow-over-budget`؛ الكتابة atomic |
| `code-review` (محلي) | preflight قبل الـ fan-out: تأكد إن فيه تغييرات/مدخلات صالحة قبل ما تصرف نداءات | `submit` بيتحقق من schema قبل الكتابة، و`prepare` بيحسب التغطية والـ visual diff قبل الحكام |
| `verification-before-completion` (محلي) | IDENTIFY → RUN → READ → VERIFY → CLAIM؛ ممنوع ادّعاء نجاح من غير تشغيل حقيقي | `verify <dir> <round>` بيشغّل الأوامر ويسجل exit code + stdout/stderr؛ فشله يمنع `target` |
| `allyward` (محلي) | finding ما يتقفلش إلا لما الفحص الجديد يأكد اختفاءه (ومعاه خطأ/exit مميز) | سجل الملاحظات `issues.json`: `resolved` بس لما تغيب عن جولة فعالة لاحقة، و`regressed` لو رجعت تاني |
| `jury` (محلي) | فصل الحكم عن الكود، scored evidence، منع إعطاء offset/درجات قديمة للناقد، compact verdict في التقرير | المعايرة `calibration` للعرض والقرار فقط وممنوعة من حزم الحكام؛ تقرير موثوقية للحكام + اتفاق A/B |
| `oumara-choose` (محلي) | قرارات المالك قابلة للتصدير (Copy/JSON) ومراجعة بند-بند بدل العرض السلبي | صفحة «المراجعة والقرارات» في التقرير + تصدير `review@1` JSON + `patterns/issues --import-review` |
| `grilling` (محلي) | جولة frontier واحدة لكل قرار + ترشيح واضح + انتظار الرد | نفس أسلوب الاعتماد في `patterns`؛ الـ review mode في التقرير امتداد اختياري مش بديل عن Grilling |
| `ux-check` (محلي) | جدول الملاحظات المنظم (المكان/الحالة/القاعدة/الإصلاح/الدليل/الخطورة) | حقول الـ issue ledger (`where` / `why` / `suggestion` / `criterion` / `severity`) |
| `design-tokens` (محلي) | احفظ أسماء/مراجع التوكنز، مش قيمها الحسّاسة | `memory.json` يحفظ أسماء الأنماط والعناوين والملخصات فقط، من غير أسرار أو قيم توكنز |
| `ui-ux-pro-max-skill` (MIT) | مكتبة أنماط بحالة (active/deprecated) وprovenance + قاعدة المشروع فوق البيسلاين | `patterns.local.json` + `overrides: true` + `appliesTo`/`sourceUrl`/`license` في الـ schema المحلي + `relevant.json` لكل كرسي |
| `anthropics/skills` — webapp-testing (Apache-2.0) | تحقق فعلي بأدوات المتصفح والـ scripts بدل التخمين | `verify` + `capture` scripts frameworks؛ فضّلنا سكربتاتنا بدون dependencies |
| `pixelmatch` (ISC) / `odiff` (MIT) | diff نسبتًا للبكسل مع عتبة + شبكة/خريطة تغييرات | `scripts/lib/png.mjs`: decoder + diff بدون dependencies + شبكة 12×8 + bounding box + عتبة `visualDiff.threshold` |

## 2) أفكار اتعلمناها وما اتطبّقتش (مؤجلة بوعي)

- **Calibration probes + Cohen κ / ICC:** `judgebench` و`llm-judge-calibration` بيقيسوا ثبات الحكام بأزواج A/B معكوسة وκ؛ نسختنا v4 بتحسب الانحياز/الانحراف/التشتت/اتفاق المقارنة من بيانات المجلس نفسه، والمؤجّل: شاشات Probe مرجعية + معامل κ.
- **Worst-case fixtures تلقائية:** `break-ui` بيختبر بيانات سيئة (أسماء طويلة/إيميلات مكسورة/أعداد ضخمة)؛ `visualDiff` عندنا جاهز للانحدار البصري بس مفيش مولّد fixtures.
- **Dependency-free主帅:** `pixelmatch`/`odiff` أسرع في الصور الكبيرة، لكن الحفاظ على "zero dependencies" أهم؛ لو الصور كبرت ممكن نضيف adapter اختياري مش dependency إجبارية.
- **فحوصات أداء متقدمة (Core Web Vitals / Lighthouse):** نطاق المهارة UX/UI بصري وسلوكي؛ القياسات الحالية (a11y/behavior) كافية.

## 3) أنماط مرفوضة (Anti-patterns)

- إعطاء الحكام calibration offset أو درجات/ملاحظات جولات سابقة (يكسر العمى).
- دمج `overall_look` جوه لجنة المؤشرات الـ9 (يكسر Rubric 3.0).
- قبول «self-score» من الـ worker أو اعتبار النجاح من غير تشغيل `verify`/Acceptance.
- ترقيع جولة خسرت (Keep/Revert لسه خط أحمر).
- نسخ كود من مشاريع بدون LICENSE واضح (مثلاً judgebench) — نتعلم الفكرة فقط.
- إضافة `prefers-reduced-motion` guards (قرار المالك: الحركة شغالة دايمًا).

## 4) مصادر محلية اتراجعت

`C:\Users\DELL\.claude\skills\` → `jury`، `code-review`، `allyward`، `webapp-testing`، `break-ui`، `ux-check`، `verification-before-completion`، `diagnosing-bugs`، `design-tokens`، `oumara-choose`، `grilling`، `web-design-guidelines`، `dogfood`، `core-web-vitals`، `performance`، `ui-ux-active`، `ui-ux-passive`، `find-skills`، `design-system`، `codebase-design`.

مصادر عامة اتراجعت كأفكار/معايير: `design-hillclimb` (MIT)، `anthropics/skills` (Apache-2.0 للـ skills)، `ui-ux-pro-max-skill` (MIT)، `pixelmatch` (ISC)، `odiff` (MIT)، `claude-session-cost` (MIT)؛ ومشاريع بدون ترخيص واضح (judgebench / ui-diff) اتاخد منها الفكرة فقط.
