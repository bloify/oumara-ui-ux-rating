# report-app — واجهة تقرير OUMARA UI & UX Rating

واجهة التقرير التفاعلي بتاعة مهارة `oumara-ui-ux-rating`: **Vue 3 + TypeScript + Vite + Tailwind v4**، ثنائية اللغة (عربي RTL افتراضي / إنجليزي LTR) وثيم داكن/فاتح، وبتتفتح أوفلاين كملفات ستاتيك.

## الستاك

- **Vue 3** (`<script setup lang="ts">`) + **Vue Router 4** (hash history عشان يشتغل من `file://` ومن أي سيرفر ستاتيك)
- **shadcn-vue** (مبني على `reka-ui`): Button, Card, Badge, Select, Tabs, DropdownMenu, Sheet, Tooltip, Separator
- **UISet Web Components** (`@uiset/web`): `<uiset-stat>` لكروت الـ KPI و`<uiset-heatmap>` لمصفوفة الحكام × المؤشرات
- **UI SDK Vue** (`@ui-sdk/vue`): `SegmentedControl` في فلتر اللجنة (الكل / صور / مهارات)
- **Lucide Vue** (`lucide-vue-next`) للأيقونات
- خطوط محلية: `@fontsource-variable/cairo` + `@fontsource-variable/jetbrains-mono` (مفيش أي طلبات شبكة)

## أوامر التطوير

```bash
cd report-app
npm install
npm run dev        # معاينة محلية على Vite
npm run typecheck  # vue-tsc -b
npm run build      # vue-tsc -b && vite build → dist/
```

`vite.config.ts` مضبوط على `base: './'` و`assetsDir: 'app'` و`outDir: 'dist'`، والبناء **IIFE bundle واحد** (`inlineDynamicImports`) مع `<script defer>` عادي بدل `type="module"` — لأن المتصفحات بترفض module scripts من `file://`، والتقرير لازم يفتح بالدبل كليك أوفلاين. مجلد `dist/` **محفوظ في الريبو** عشان المستخدم النهائي للمهارة ما يحتاجش `npm install`. بعد أي تعديل في `src/` لازم تشغّل `npm run build` وتعمل commit للـ `dist/` الجديد.

## الصفحات

| المسار | الصفحة |
|---|---|
| `#/` | نظرة عامة: الهيرو، KPIs (UISet stat)، شريط صحة v4 (قضايا تحتاج متابعة / الميزانية المستخدمة / تحذيرات المعايرة)، الدرجة في كل جولة (خط + شريط مدى + tooltip + فلتر لجنة)، dumbbell للمؤشرات، كروت الحكام، الهدف والشروط، ملخص سريع، مصفوفة الحكام × المؤشرات (UISet heatmap) |
| `#/gallery` | قبل / في النص / بعد: سلايدر مقارنة (`< >`) بالسحب والكيبورد، فلتر Select للعنصر/الحالة، صور الجولات الوسيطة، وتايملاين الـ changelog |
| `#/judges` | الحكام والملاحظات: الموثوقية/المعايرة (v4: انحياز/انحراف/تشتت/ثقة/اتفاق المقارنة/flags)، تابات للجولات + فلتر لجنة؛ verdict، ملاحظة/مقترح/دليل/ثقة لكل مؤشر، topFixes، blockers، gaps، والمقارنة العمياء |
| `#/evidence` | الأدلة والفحوصات: Behavior pass + الأدلة المقاسة الآلية (a11y/behavior) بالجداول والـ JSON الخام + (v4) تغطية الأدلة، الانحدار البصري (heatmap + تغيير الملفات)، وتحقق الإصلاح (`verify`) |
| `#/review` | **جديد v4 — المراجعة والقرارات:** دورة حياة الـ issues مع فلاتر حالة وملاحظات المالك، مراجعة مقترحات الأنماط (approve/reject + ملاحظة لكل جولة)، تصدير/استيراد `review@1` JSON، طباعة/PDF، حفظ محلي في `localStorage` (`oumara-report-review`) |
| `#/setup` | الإعداد والنطاق: الأسطح والمقاسات والثيمات والحالات، القرارات المحمية، التجاوزات، هامش الضوضاء، قاعدة الهدف، الـ blockers المستبعدة |

## عقد البيانات

`index.html` بيحمّل `<script src="./report-data.js">` اللي بيعرّف:

```js
window.__OUMARA_REPORT__ = { /* buildReport() data from scripts/council.mjs */ }
```

- `public/report-data.js` نسخة demo محلية للتطوير والمعاينة (`npm run dev`).
- `node ../scripts/council.mjs report <councilDir>` بينسخ `dist/` لـ `<councilDir>/report/`، **بيكتب `report-data.js` الحقيقي فوق نسخة الـ demo**، بيكتب `report-data.json` للقراءة، و بينسخ الصور في `report/assets/rounds/...` (مش بينسخ مجلد demo اسمه `assets` من `dist`). الـ CSS بيتحقن جوه الـ JS bundle (مفيش ملف CSS خارجي)، والخطوط في `report/app/*.woff2`.
- الشكل: نفس حقول `buildReport()` في `scripts/council.mjs` (`meta`, `criteria`, `seats`, `rounds`, `gallery`, `changelog`, `scope`, `protected`, `overrides`, `noise`, `dismissedBlockers`, `generatedAt` …) + حقول v4 الاختيارية: `issues`، `calibration`، `budget`، `localPatterns`، و`rounds[]` بقى فيها `coverage`، `visualDiff`، `verify`، `patternProposals`، `issues`. كلها optional والواجهة تتعامل مع غيابها بهدوء مع التقارير القديمة.
- **مراجعة المالك → CLI:** صفحة `#/review` بتصدّر `oumara-review-<slug>.json` (`schema: "oumara-ui-rating/review@1"` بحقول `patternDecisions[]` و`issueNotes[]`)؛ استوردها بـ `council.mjs patterns <dir> --import-review <file>` و`council.mjs issues <dir> --import-review <file>`. التصدير بيشمل فقط الـ issues اللي المالك عدّلها (عشان الاستيراد ميجمدش الحالات التلقائية).

## ملاحظات i18n و RTL

- كل النصوص الثابتة في `src/lib/i18n.ts` (قواميس `ar` و `en`)؛ عناوين المؤشرات من `criteria[].ar` / `criteria[].short` مع أسماء عربية مختصرة للرسومات.
- **كلام الحكام وملاحظاتهم بيفضل بلغته الأصلية** (`dir="auto"`)، مش بيُترجم.
- `setLocale` بيحدّث `<html lang dir>` ويحفظ في `localStorage` (`oumara-report-lang`)؛ والثيم في `oumara-report-theme`.
- الحركة شغالة دايمًا حسب تفضيل المالك (مفيش تعطيل لـ `prefers-reduced-motion`).

## الثيم وإعادة التلوين (forced-dark)

- كل ثيم بيعرّف `color-scheme: only dark` أو `only light` في `src/style.css` و`theme.ts` بيكتب القيمة على `<html>` — `only` بتمنع Chrome/WebView/forced dark من إعادة تلوين الثيم.
- `index.html` فيه ميتا `color-scheme` و`supported-color-schemes` و`nightmode=disable` و`darkreader-lock`، وسكريبت صغير (قبل `report-data.js`) يشتغل في Samsung Internet بس: بيرسم SVG أبيض على canvas ويقرأ البكسل؛ لو رجع رمادي (< 240) يبقى «Dark sites» شغال فيحط `data-forced-dark` على `<html>` ويحفظ في `localStorage` (`oumara_report_forced_dark`) ويفحص كل 1.5 ثانية + `pageshow`.
- كتلة `:root[data-forced-dark]` في `src/style.css` فيها ألوان مضبوطة مسبقًا محسوبة بمعادلات القياس (fill light ÷ 0.1212، text light (255 − L) ÷ 0.706) تطلع بعد إعادة الطلاء مطابقة للثيم الداكن الحقيقي، مع `img { filter: brightness(1.43) }` وفلتر SVG `#oumara-primary` (`restoreMatrix` في `src/lib/forced-dark.ts`) لاسترجاع أزرار البرتقالي.
- المرجع الكامل والقياسات: `C:\Users\DELL\.agents\references\samsung-forced-dark\README.md`.
