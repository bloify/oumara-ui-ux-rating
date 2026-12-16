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
| `#/` | نظرة عامة: الهيرو، KPIs (UISet stat)، الدرجة في كل جولة (خط + شريط مدى + tooltip + فلتر لجنة)، dumbbell للمؤشرات، كروت الحكام، الهدف والشروط، ملخص سريع، مصفوفة الحكام × المؤشرات (UISet heatmap) |
| `#/gallery` | قبل / في النص / بعد: سلايدر مقارنة (`< >`) بالسحب والكيبورد، فلتر Select للعنصر/الحالة، صور الجولات الوسيطة، وتايملاين الـ changelog |
| `#/judges` | الحكام والملاحظات: تابات للجولات + فلتر لجنة؛ verdict، ملاحظة/مقترح/دليل/ثقة لكل مؤشر، topFixes، blockers، gaps، والمقارنة العمياء |
| `#/evidence` | الأدلة والفحوصات: Behavior pass + الأدلة المقاسة الآلية (a11y/behavior) بالجداول والـ JSON الخام |
| `#/setup` | الإعداد والنطاق: الأسطح والمقاسات والثيمات والحالات، القرارات المحمية، التجاوزات، هامش الضوضاء، قاعدة الهدف، الـ blockers المستبعدة |

## عقد البيانات

`index.html` بيحمّل `<script src="./report-data.js">` اللي بيعرّف:

```js
window.__OUMARA_REPORT__ = { /* buildReport() data from scripts/council.mjs */ }
```

- `public/report-data.js` نسخة demo محلية للتطوير والمعاينة (`npm run dev`).
- `node ../scripts/council.mjs report <councilDir>` بينسخ `dist/` لـ `<councilDir>/report/`، **بيكتب `report-data.js` الحقيقي فوق نسخة الـ demo**، بيكتب `report-data.json` للقراءة، و بينسخ الصور في `report/assets/rounds/...` (مش بينسخ مجلد demo اسمه `assets` من `dist`). الـ CSS بيتحقن جوه الـ JS bundle (مفيش ملف CSS خارجي)، والخطوط في `report/app/*.woff2`.
- الشكل: نفس حقول `buildReport()` في `scripts/council.mjs` (`meta`, `criteria`, `seats`, `rounds`, `gallery`, `changelog`, `scope`, `protected`, `overrides`, `noise`, `dismissedBlockers`, `generatedAt` …).

## ملاحظات i18n و RTL

- كل النصوص الثابتة في `src/lib/i18n.ts` (قواميس `ar` و `en`)؛ عناوين المؤشرات من `criteria[].ar` / `criteria[].short` مع أسماء عربية مختصرة للرسومات.
- **كلام الحكام وملاحظاتهم بيفضل بلغته الأصلية** (`dir="auto"`)، مش بيُترجم.
- `setLocale` بيحدّث `<html lang dir>` ويحفظ في `localStorage` (`oumara-report-lang`)؛ والثيم في `oumara-report-theme`.
- الحركة شغالة دايمًا حسب تفضيل المالك (مفيش تعطيل لـ `prefers-reduced-motion`).
