#!/usr/bin/env node
// Regenerates references/ui-pattern-library.md and references/ui-patterns-top.md from
// references/ui-pattern-library.json. Zero dependencies. Run after editing the JSON library:
//   node scripts/pattern-library-doc.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REFS = path.join(HERE, '..', 'references')
const jsonPath = path.join(REFS, 'ui-pattern-library.json')
const lib = JSON.parse(fs.readFileSync(jsonPath, 'utf8').replace(/^\uFEFF/, ''))

const catMap = Object.fromEntries(lib.categories.map((c) => [c.id, c]))
const critAr = { must: 'إلزامي/حرج', standard: 'قياسي', optional: 'اختياري/تحسيني' }
const byCat = {}
for (const p of lib.patterns) (byCat[p.category] = byCat[p.category] || []).push(p)

const head = [
  '# مكتبة أنماط واجهات المستخدم — UI Pattern Library',
  '',
  `> مولّدة آليًا من \`references/ui-pattern-library.json\` (إصدار ${lib.version} — ${lib.patterns.length} نمط في ${lib.categories.length} تصنيف). **ممنوع تعديل الملف ده يدويًا**؛ عدّل الـ JSON ثم شغّل \`node scripts/pattern-library-doc.mjs\`.`,
  '',
  '## الاستخدام في المهارة',
  '- **حكام الشكل العام (impeccable فقط):** يراجعون الصور الكاملة والكود ويقارنون كل صفحة/عنصر مشترك بالمكتبة، ويرصدون النواقص/سوء المكان/السلوك الغلط في `patternGaps` + `blockers` للحالات الحرجة.',
  '- **الأوركسترا:** بعد `ingest` تشغّل `council.mjs patterns <dir> <round>`، وتسأل المستخدم **بجولات Grilling سؤالًا وراء الآخر** عن كل مقترح مع ترشيح واضح وسبب الأثر على الاستخدام والمؤشرات، ثم تسجّل الموافقات بـ `patterns ... --approve ...`، والـ `fixbrief` يضم المعتمد فقط في الجولة التنفيذية التالية.',
  '- **المؤشرات:** الأماكن المتعارف عليها والسلوكيات القياسية جزء من `affordance` و`consistency` و`overall_look` (وغيرها حسب التصنيف).',
  '',
  '## كيفية التطوير',
  lib.howToExtend,
  '',
  '## المصادر المرجعية',
  ...lib.sources.map((s) => `- [${s.title}](${s.url})`),
  '',
  '## التصنيفات',
  '| التصنيف | الاسم | العدد | المؤشرات الافتراضية |',
  '|---|---|---:|---|',
  ...lib.categories.map((c) => `| \`${c.id}\` | ${c.nameAr} | ${(byCat[c.id] || []).length} | ${(c.defaultIndicators || []).join(', ')} |`),
  '',
  '## الفهرس الكامل',
]

const full = []
for (const c of lib.categories) {
  full.push('', `### ${c.nameAr} — \`${c.id}\` (${(byCat[c.id] || []).length})`, '', c.description, '')
  for (const p of byCat[c.id] || []) {
    full.push(`#### ${p.nameAr} — \`${p.id}\` (${p.nameEn})`)
    full.push(`- **التصنيف/الأهمية:** ${critAr[p.criticality] || p.criticality} · **المؤشرات:** ${p.indicators.join(', ')}`)
    full.push(`- **الاستخدام:** ${p.usage}`)
    full.push(`- **المكان المتعارف عليه:** ${p.expectedPlacement}`)
    full.push(`- **السلوك المتوقع:** ${p.expectedBehavior}`)
    if (p.commonMistakes?.length) full.push(`- **أخطاء شائعة:** ${p.commonMistakes.join(' · ')}`)
    full.push('')
  }
}
fs.writeFileSync(path.join(REFS, 'ui-pattern-library.md'), [...head, ...full].join('\n') + '\n', 'utf8')

// Compact top checklist: all 'must' patterns grouped by category + path to full JSON for lookups.
const must = lib.patterns.filter((p) => p.criticality === 'must')
const top = [
  '# أهم الأنماط الإلزامية — UI Patterns Top Checklist',
  '',
  `> مختصر من مكتبة الأنماط (${must.length} نمط حرج من إجمالي ${lib.patterns.length}). المكتبة الكاملة في \`references/ui-pattern-library.json\` — ارجع لها لأي نمط مش في القائمة دي.`,
  '',
  '**في مراجعة أي صور/صفحات، لازم تتأكد من البنود دي (لو نمط منطبق على المنتج):**',
]
for (const c of lib.categories) {
  const items = must.filter((p) => p.category === c.id)
  if (!items.length) continue
  top.push('', `## ${c.nameAr} (\`${c.id}\`)`)
  for (const p of items) top.push(`- **${p.nameAr}** (\`${p.id}\`): المكان: ${p.expectedPlacement} — السلوك: ${p.expectedBehavior}`)
}
fs.writeFileSync(path.join(REFS, 'ui-patterns-top.md'), top.join('\n') + '\n', 'utf8')
console.log(JSON.stringify({ ok: true, patterns: lib.patterns.length, categories: lib.categories.length, must: must.length }, null, 2))
