# ADR-004 — أنظمة v4.0 (Council OS)

- **الحالة:** معتمد في 4.0.0 (2026-12-22)
- **المتأثر:** `scripts/council.mjs`، `scripts/lib/*.mjs`، `report-app/`، `SKILL.md`، `references/systems-v4.md`، `assets/config.example.json`، `scripts/selftest.mjs`
- **ثابت:** Rubric 3.0 (10 مؤشرات، `overall_look ×2`، `layout` المدموج، بوابة impeccable، 518 نمطًا، Grilling) — **مش اتغير**.

## السياق (ليه v4؟)

Rubric 3.0 والمجالس كانت شغالة، لكن التشغيل اليومي كان فيه فجوات عملية:

1. تشغيل الحكام كان يدوي بالكامل: حزم تتجهز، والإيجنت يوزّع النداءات ويجمع الردود، وأي خطأ schema يفشل الجولة كلها.
2. مفيش قياس حقيقي للتكلفة/الاستهلاك رغم وجود عدد نداءات تقديري و`maxRounds`.
3. الملاحظات (blockers/gaps/gate findings/patternGaps) كانت تُكتب من أول وجديد كل جولة — مفيش إثبات إن حاجة اتقفلت أو رجعت تاني.
4. `prepare` كان بيتحقق من وجود الصور بس، مش من تغطية مصفوفة النطاق، والفرق البصري كان معتمد على الحكام بس (byte-equality للرفض).
5. الضوضاء كانت بتتقاس بين `00` و`00b`، لكن مفيش ملخص لموثوقية كل حاكم (انحياز/تشتت/ثقة/اتفاق A/B).
6. الـ workers كانوا بيشتغلوا في نفس الـ working tree والتحقق إرشادي في الـ prompt بس.
7. كل مجلس كان معزول تمامًا عن تاريخ المشروع (مفيش ذاكرة/مقارنة).
8. مكتبة الأنماط كانت عالمية بس، مش قابلة لأنماط الشركة المحلية ولا لتعلم الرفض.
9. التقرير كان للعرض والفلترة، مش لاتخاذ قرار وتصديره للـ CLI.
10. الـ state/config بيكتبوا بـ `writeFileSync` مباشر بدون lock ولا integrity audit.

## القرار

إضافة طبقة أنظمة اختيارية **additive** فوق الـ CLI والحالة، مع الحفاظ على توافق المجالس القديمة:

| النظام | الملف/الأوامر | ملاحظات القرار |
|---|---|---|
| Task runner | `tasks`، `submit` | IDs ثابتة (`score:…`، `choice:…`، `skill:…`، `image:…`، `compare:…`، `overall:…`)، تحقق schema فوري + retry بنفس الجلسة، JSON على stdout وexit 2 للأخطاء القابلة للتصحيح |
| Budget/usage | `budget [add]`، `usage.jsonl`، `config.budget` | calls/cost/tokens/minutes؛ أسعار اختيارية `pricesPerMTok`؛ حد يقف عند تجاوزه مش عند الوصول له؛ `--allow-over-budget` بموافقة المستخدم |
| Issues | `issues`، `issues.json`، `issues-manual.json` | effective rounds = `00` + الجولات المحفوظة + المرشحة الحالية المكتملة غير المحسومة؛ النمط `open→resolved→regressed`؛ `dismissed`/`accepted-debt`/`in_fix` يدوي |
| Coverage + visual diff | `coverage`، `shot-diff`، `coverage.json`، `visual-diff.json` | zero-dep PNG decoder في `scripts/lib/png.mjs`؛ grid 12×8 + bbox + threshold؛ عدم دعم أي PNG غريب = `unsupported` مش فشل |
| Calibration | `calibration`، `calibration.json` | إحصائيات للعرض والقرار فقط؛ **ممنوع تدخل أي حزمة حاكم** |
| Worktrees + verify | `worktrees`، `verify`، `worktrees.json`، `verify.json` | worktrees جوه `<council>/worktrees/` (مستثنى من git)؛ merge/discard محتاجين بوابات أمان (`--yes`)؛ فشل verify يمنع `target` |
| Memory + compare | `memory`، `compare`، `.oumara/ui-rating/memory.json` | مفيش قيم سرية/توكنز؛ تجميع متكرر + أنماط معتمدة/مرفوضة + أوضاع مفضلة |
| Pattern library 2.0 | `patterns --add-local`، `--import-review`، `patterns.local.json` | المشروع يقدر يعمل override لنمط عام بـ `overrides: true`؛ الحزم تاخد `relevant.json` + `local-patterns.json`؛ الرفض السابق يتعلّم عليه |
| Report 4.0 | صفحة `/review` + أقسام الصحة | كل الحقول الجديدة optional في `report.ts`؛ تصدير `review@1` JSON واستيراده بـ CLI |
| Ops | atomic writes، `.council.lock`، `integrity`، `--help` generated/updated | tmp+rename للكتابة؛ lock بـ PID/staleness؛ القفل يمنع أمرين mutating على نفس المجلس |

## بدائل اترفضت

- **إضافة dependencies (pixelmatch/commander/Inquirer):** مرفوضة حفاظًا على "Node 18+ zero dependencies".
- **إجبار كل المجالس على `budget`:** مرفوض؛ بدون `budget` في config بيشتغل الـ ledger للعرض بس من غير حدود.
- **تغيير معادلات الدرجة أو دمج calibration في الحساب:** مرفوض في v4؛ المعايرة للعرض/التحذير وممكن تصبح قرار في إصدار لاحق.
- **منع prepare بدون تغطية كاملة افتراضيًا:** مرفوض؛ `evidence.strict` أو `--strict-evidence` هما اللي يمنعوا.
- **تحويل التقرير لتطبيق بكتابة مباشرة على ملفات المجلس:** مرفوض؛ التقرير أوفلاين وبيصدّر JSON والـ CLI هو اللي يستورده.

## التبعات

- الترقية من 3.x: مفيش migration إلزامي؛ الحقول/الملفات الجديدة optional. `state.schemaVersion` بقى 4 للمجالس الجديدة.
- الـ selftest بقى **42 check** (38 قديمة + 4 سيناريوهات v4) وشامل: tasks/submit/budget/issues/regression/review import/coverage/visual diff/calibration/local patterns/worktrees/verify/memory/report data.
- الحدود الحالية: calibration بدون probes/κ؛ visual diff يدعم PNG 8-bit غير متداخل؛ worktrees محتاجة git؛ تكلفة الـ workers تتسجل بـ `budget add --kind worker` أو منفصلة.
- دروس المهارات المشابهة في [`similar-skills-lessons.md`](similar-skills-lessons.md) والتفاصيل التشغيلية في [`systems-v4.md`](systems-v4.md).
