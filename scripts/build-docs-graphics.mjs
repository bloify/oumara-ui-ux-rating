#!/usr/bin/env node
// Zero-dependency generator for the README SVG infographics.
// Run: node scripts/build-docs-graphics.mjs
// Outputs: docs/assets/hero.svg, rubric-model.svg, round-loop.svg, report-wireframe.svg
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(HERE, '..', 'docs', 'assets')
fs.mkdirSync(OUT, { recursive: true })

const C = {
  bg: '#070d18', panel: '#0c1524', panel2: '#101c2e', panel3: '#0a1322',
  line: '#1c2a40', lineSoft: '#162337', text: '#f1f5f9', soft: '#d6e0ee', muted: '#8ea0b6', faint: '#65768d',
  accent: '#ff7a1a', accentSoft: '#ffb27a', good: '#34d399', goodSoft: '#86efac', bad: '#f87171', badSoft: '#fca5a5', blue: '#38bdf8',
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
// Positional anchors: anchor 'end' always means "right edge at x", 'start' means "left edge at x".
// Arabic/mixed strings get direction="rtl" (and swapped SVG anchors) so bidi order is deterministic.
const T = (x, y, text, { size = 14, fill = C.text, weight = 400, anchor = 'start', cls = 'ar', ls = 0, opacity = 1, dir = null } = {}) => {
  const s = String(text)
  const hasAr = /[\u0600-\u06FF]/.test(s)
  const rtl = dir ? dir === 'rtl' : hasAr
  const svgAnchor = rtl ? (anchor === 'end' ? 'start' : anchor === 'start' ? 'end' : 'middle') : anchor
  return `<text x="${x}" y="${y}" class="${cls}" font-size="${size}" fill="${fill}" font-weight="${weight}" text-anchor="${svgAnchor}" direction="${rtl ? 'rtl' : 'ltr'}"${ls ? ` letter-spacing="${ls}"` : ''}${opacity !== 1 ? ` opacity="${opacity}"` : ''}>${esc(s)}</text>`
}
const R = (x, y, w, h, { rx = 14, fill = C.panel, stroke = C.line, sw = 1.2, opacity = 1, dash = '' } = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ''}${opacity !== 1 ? ` opacity="${opacity}"` : ''}${dash ? ` stroke-dasharray="${dash}"` : ''}/>`
const L = (x1, y1, x2, y2, { stroke = C.line, sw = 1.2, marker = '', dash = '', opacity = 1 } = {}) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}"${marker ? ` marker-end="url(#${marker})"` : ''}${dash ? ` stroke-dasharray="${dash}"` : ''}${opacity !== 1 ? ` opacity="${opacity}"` : ''}/>`
const P = (d, { fill = 'none', stroke = C.line, sw = 1.2, marker = '', dash = '', opacity = 1 } = {}) =>
  `<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ''}${marker ? ` marker-end="url(#${marker})"` : ''}${dash ? ` stroke-dasharray="${dash}"` : ''}${opacity !== 1 ? ` opacity="${opacity}"` : ''} stroke-linecap="round" stroke-linejoin="round"/>`
const Ck = (x, y, color = C.good, s = 1) =>
  P(`M ${x} ${y + 5 * s} L ${x + 4 * s} ${y + 9 * s} L ${x + 11 * s} ${y}`, { stroke: color, sw: 2 * s })
const ArrowDefs = () => ['muted', 'accent', 'good', 'bad'].map((k) => {
  const col = { muted: '#5e7189', accent: C.accent, good: C.good, bad: C.bad }[k]
  return `<marker id="arrow-${k}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="${col}"/></marker>`
}).join('')
const style = `<style>
  .ar{font-family:"Cairo","Segoe UI",Tahoma,Arial,sans-serif}
  .en{font-family:"Segoe UI",Arial,Helvetica,sans-serif}
  .mono{font-family:"JetBrains Mono","Cascadia Mono",Consolas,monospace}
</style>`
const openSvg = (w, h, label, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label)}">
<defs>${ArrowDefs()}${style}</defs>
${body}
</svg>
`
const shell = (w, h, extraDefs = '') => `<defs>${extraDefs}</defs>${R(0, 0, w, h, { rx: 24, fill: C.bg, stroke: '', sw: 0 })}${`<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="23" fill="none" stroke="#223149" stroke-width="1"/>`}`

// ---------- shared target mark: 10 ticks, one double arc ----------
function targetMark(cx, cy, r = 16, color = C.accent) {
  let out = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C.line}" stroke-width="1.4"/>`
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2
    const r1 = i === 0 ? r - 1 : r - 5
    const r2 = r + 1
    const isBig = i === 0
    out += `<line x1="${(cx + Math.cos(a) * r1).toFixed(2)}" y1="${(cy + Math.sin(a) * r1).toFixed(2)}" x2="${(cx + Math.cos(a) * r2).toFixed(2)}" y2="${(cy + Math.sin(a) * r2).toFixed(2)}" stroke="${isBig ? color : C.faint}" stroke-width="${isBig ? 2.4 : 1.3}" stroke-linecap="round"/>`
  }
  out += `<circle cx="${cx}" cy="${cy}" r="${Math.max(2.2, r * 0.16)}" fill="${color}"/>`
  return out
}
// weighted 10-indicator bar (overall_look = 2 units orange + 9 segments)
function weightBar(x, y, w, h, { labelBig = true } = {}) {
  const unit = w / 11
  const ow = unit * 2
  const rest = unit
  let out = `<clipPath id="wbar-${x}-${y}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(12, h / 2)}"/></clipPath><g clip-path="url(#wbar-${x}-${y})">`
  out += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.panel2}"/>`
  out += `<rect x="${x}" y="${y}" width="${ow}" height="${h}" fill="${C.accent}"/>`
  for (let i = 1; i <= 9; i++) {
    const sx = x + ow + i * rest
    if (i < 9) out += `<line x1="${(sx).toFixed(1)}" y1="${y}" x2="${(sx).toFixed(1)}" y2="${y + h}" stroke="${C.bg}" stroke-width="1.6"/>`
  }
  out += `</g>`
  if (labelBig) {
    out += T(x + ow / 2, y + h * 0.44, 'overall_look', { cls: 'mono', size: Math.min(12, h * 0.19), fill: '#1b0e04', weight: 700, anchor: 'middle' })
    out += T(x + ow / 2, y + h * 0.8, '×2', { cls: 'en', size: Math.min(20, h * 0.32), fill: '#1b0e04', weight: 800, anchor: 'middle' })
  }
  return out
}

// =====================================================================
// 1) HERO
// =====================================================================
function buildHero() {
  const w = 1280, h = 440
  const body = []
  body.push(shell(w, h))
  // left panel
  const px = 40, py = 34, pw = 728, ph = 372
  body.push(R(px, py, pw, ph, { rx: 20, fill: C.panel, stroke: C.line }))
  body.push(T(px + 28, py + 36, 'SCORE MODEL', { cls: 'mono', size: 11, fill: C.faint, ls: 1.5 }))
  body.push(T(px + pw - 28, py + 37, 'نموذج الدرجة — Rubric 3.0', { size: 16, weight: 700, anchor: 'end' }))
  // weight bar
  body.push(weightBar(px + 28, py + 56, pw - 56, 64))
  // legend left/right
  body.push(`<rect x="${px + 28}" y="${py + 140}" width="10" height="10" rx="2.5" fill="${C.accent}"/>`)
  body.push(T(px + 46, py + 150, 'overall_look ×2', { cls: 'en', size: 13, weight: 700, fill: '#ffd0b0' }))
  body.push(T(px + pw - 28, py + 150, 'الشكل العام — حكام مستقلون بـ impeccable فقط', { size: 13, anchor: 'end', fill: C.soft }))
  body.push(`<rect x="${px + 28}" y="${py + 162}" width="10" height="10" rx="2.5" fill="#3a4d67"/>`)
  body.push(T(px + 46, py + 172, '9 panel indicators', { cls: 'en', size: 13, weight: 700, fill: C.soft }))
  body.push(T(px + pw - 28, py + 172, 'تخطيط · خطوط · ألوان · اتساق · سلوك · إفوردنس · RTL · وصول · تجاوب', { size: 12.3, anchor: 'end', fill: C.muted }))
  body.push(L(px + 28, py + 194, px + pw - 28, py + 194, { stroke: C.line }))
  // formula row
  body.push(T(px + 28, py + 234, '(2 × overall_look + Σ 9) ÷ 11', { cls: 'mono', size: 21, weight: 700, fill: C.text }))
  body.push(T(px + pw - 28, py + 230, 'المتوسط الموزون', { size: 15, weight: 700, anchor: 'end', fill: C.text }))
  body.push(T(px + pw - 28, py + 252, '10 مؤشرات ثابتة · كل مؤشر لا يقل عن الأرضية', { size: 12.5, anchor: 'end', fill: C.muted }))
  // mini pipeline
  const steps = [
    { t: 'تصوير كامل', s: 'مقاسات · ثيمات · حالات · سلوك' },
    { t: '9 حكام اللجنة', s: 'مهارات + صور أو Super Quick' },
    { t: 'الشكل العام ×2', s: 'impeccable فقط · بعد اللجنة' },
    { t: 'قرار الجولة', s: 'Keep / Revert بالقاعدة' },
  ]
  const startX = px + 28, totalW = pw - 56, gap = 24
  const nw = (totalW - gap * (steps.length - 1)) / steps.length
  for (let i = 0; i < steps.length; i++) {
    // RTL: index 0 at right
    const x = startX + totalW - nw - i * (nw + gap)
    body.push(R(x, py + 280, nw, 66, { rx: 12, fill: C.panel2, stroke: C.line }))
    body.push(T(x + nw / 2, py + 308, steps[i].t, { size: 14, weight: 700, anchor: 'middle' }))
    body.push(T(x + nw / 2, py + 331, steps[i].s, { size: 10.8, anchor: 'middle', fill: C.muted }))
    if (i < steps.length - 1) body.push(L(x - 4, py + 313, x - gap + 4, py + 313, { stroke: '#5e7189', sw: 1.4, marker: 'arrow-muted' }))
  }
  // right block
  const rx = 1238
  body.push(T(rx, 72, 'AGENT SKILL  ·  RUBRIC 3.0  ·  v4.0.0', { cls: 'mono', size: 11.5, fill: C.accentSoft, anchor: 'end', ls: 1.2 }))
  body.push(T(rx + 6, 172, 'OUMARA', { cls: 'en', size: 96, weight: 800, fill: C.accent, anchor: 'end', ls: -1.5 }))
  body.push(T(rx, 212, 'UI & UX RATING', { cls: 'en', size: 27, weight: 700, fill: C.text, anchor: 'end', ls: 6.2 }))
  body.push(L(rx - 250, 234, rx, 234, { stroke: '#2a3c56', sw: 1.4 }))
  body.push(T(rx, 270, 'تقييم وتحسين واجهات المستخدم', { size: 23, weight: 800, anchor: 'end', fill: C.soft }))
  body.push(T(rx, 302, 'بجولات عمياء موثوقة — حكام جداد كل جولة', { size: 18, weight: 600, anchor: 'end', fill: C.soft }))
  body.push(T(rx, 336, 'بوابة جودة إلزامية · قرار Keep / Revert بالقاعدة والضوضاء', { size: 13.5, anchor: 'end', fill: C.muted }))
  body.push(T(rx, 360, 'تقرير تفاعلي عربي RTL / إنجليزي LTR — أوفلاين', { size: 13.5, anchor: 'end', fill: C.muted }))
  body.push(T(rx, 396, '518 نمطًا · 31 تصنيفًا · 61 مصدرًا', { size: 12.8, weight: 700, anchor: 'end', fill: C.accentSoft }))
  body.push(T(792, 396, 'Node 18+ · zero dependencies', { cls: 'mono', size: 11, fill: C.faint }))
  // brand mark top right? maybe avoid clutter; place tiny mark near bottom left of right block? no
  return openSvg(w, h, 'OUMARA UI & UX Rating — Rubric 3.0 scoring model and blind round pipeline', body.join('\n'))
}

// =====================================================================
// 2) RUBRIC MODEL
// =====================================================================
function buildRubricModel() {
  const w = 1280, h = 820
  const b = [shell(w, h)]
  b.push(targetMark(84, 74, 16))
  b.push(T(116, 70, 'SCORING MODEL  ·  v4.0.0', { cls: 'mono', size: 11, fill: C.faint, ls: 1.2 }))
  b.push(T(1232, 62, 'نموذج التقييم — Rubric 3.0', { size: 28, weight: 800, anchor: 'end' }))
  b.push(T(1232, 92, '10 مؤشرات ثابتة · overall_look بوزن ×2 يُقيَّم بعد اللجنة بـ impeccable فقط · هدف مركّب', { size: 14, anchor: 'end', fill: C.muted }))

  // Row A: inputs -> panel judges -> overall judges (RTL right to left)
  const rowY = 122, rowH = 188
  // card 1: evidence (right)
  const c1x = 884, c1w = 348
  b.push(R(c1x, rowY, c1w, rowH, { rx: 16, fill: C.panel }))
  b.push(T(c1x + c1w - 22, rowY + 32, 'أدلة الجولة', { size: 16, weight: 700, anchor: 'end' }))
  b.push(T(c1x + c1w - 22, rowY + 53, 'نفس المصفوفة لكل الجولات — حزم محايدة', { size: 11.5, anchor: 'end', fill: C.muted }))
  const ev = ['صور كاملة: موبايل / تابلت / ويب', 'ثيمات نهاري/ليلي + حالات كاملة', 'شرائط سلوك + قياسات a11y/behavior', 'كود المشروع + بوابة impeccable']
  ev.forEach((s, i) => {
    b.push(`<circle cx="${c1x + c1w - 28}" cy="${rowY + 80 + i * 24}" r="2.6" fill="${C.accent}"/>`)
    b.push(T(c1x + c1w - 40, rowY + 85 + i * 24, s, { size: 12.5, anchor: 'end', fill: C.soft }))
  })
  // arrow c1 -> c2
  b.push(L(c1x - 10, rowY + 90, 858, rowY + 90, { stroke: '#5e7189', sw: 1.8, marker: 'arrow-muted' }))

  // card 2: panel judges (middle)
  const c2x = 478, c2w = 376
  b.push(R(c2x, rowY, c2w, rowH, { rx: 16, fill: C.panel }))
  b.push(T(c2x + c2w - 22, rowY + 32, 'لجنة المؤشرات الـ9', { size: 16, weight: 700, anchor: 'end' }))
  b.push(T(c2x + c2w - 22, rowY + 53, 'كراسي مهارات + حكام صور · أو Super Quick شامل', { size: 11.5, anchor: 'end', fill: C.muted }))
  const chips = ['layout', 'typography', 'color_theme', 'consistency', 'behavior', 'affordance', 'copy_rtl', 'a11y', 'responsive']
  const chipW = 106, chipH = 27, chipGap = 8
  chips.forEach((c, i) => {
    const col = i % 3, row = Math.floor(i / 3)
    const x = c2x + c2w - 22 - chipW - col * (chipW + chipGap)
    const y = rowY + 64 + row * (chipH + 6)
    b.push(R(x, y, chipW, chipH, { rx: 7, fill: C.panel2, stroke: C.line, sw: 1 }))
    b.push(T(x + chipW / 2, y + 18, c, { cls: 'mono', size: 10.5, anchor: 'middle', fill: C.soft }))
  })
  b.push(T(c2x + c2w - 22, rowY + 172, 'يقيسون المؤشرات الـ9 فقط (بدون overall_look)', { size: 11, anchor: 'end', fill: C.faint }))
  // arrow c2 -> c3 (panel judges feed the overall judges)
  b.push(L(c2x - 10, rowY + 90, 458, rowY + 90, { stroke: C.accent, sw: 1.8, marker: 'arrow-accent' }))

  // card 3: overall judges (left) accent border
  const c3x = 64, c3w = 390
  b.push(R(c3x, rowY, c3w, rowH, { rx: 16, fill: C.panel, stroke: '#5a3a22', sw: 1.4 }))
  b.push(T(c3x + c3w - 22, rowY + 32, 'حكام الشكل العام — overall_look ×2', { size: 15.5, weight: 700, anchor: 'end', fill: C.accentSoft }))
  b.push(T(c3x + c3w - 22, rowY + 53, 'impeccable فقط · 1–3 حكام fresh · read-only', { cls: 'en', size: 11.5, anchor: 'end', fill: C.muted }))
  const ov = ['بعد اللجنة: يشوفون أرقام وملاحظات الـ9 في نفس الجولة', 'صور الصفحات الكاملة + دراسة كود عميقة + لقطات إضافية', 'مكتبة 518 نمطًا لرصد النواقص والأماكن المتعارف عليها', 'يخرجون overall_look + patternGaps + blockers']
  ov.forEach((s, i) => {
    b.push(`<circle cx="${c3x + c3w - 28}" cy="${rowY + 80 + i * 24}" r="2.6" fill="${C.accent}"/>`)
    b.push(T(c3x + c3w - 40, rowY + 85 + i * 24, s, { size: 12.2, anchor: 'end', fill: C.soft }))
  })

  // Row B: gate strip
  const gy = 330, gh = 86
  b.push(R(64, gy, 1168, gh, { rx: 14, fill: C.panel3, stroke: C.line }))
  b.push(T(1210, gy + 30, 'بوابة الجودة الإلزامية — impeccable', { size: 15.5, weight: 700, anchor: 'end' }))
  b.push(T(1210, gy + 54, 'كل جولة: detect + audit /20 + critique /40 (تقييمين مستقلين A/B) — و00b ينسخ بوابة 00', { size: 12, anchor: 'end', fill: C.muted }))
  b.push(T(1210, gy + 74, 'P0 / P1 مفتوحة = gate blocker يمنع الهدف لحد الحل أو dismiss موثّق', { size: 12, anchor: 'end', fill: C.badSoft }))
  b.push(T(84, gy + 30, 'الترتيب عند التعارض', { size: 12.5, weight: 700, fill: C.soft }))
  b.push(T(84, gy + 52, 'brief + protected + overrides', { cls: 'mono', size: 10.5, fill: C.soft }))
  b.push(T(84, gy + 68, '> impeccable > skills', { cls: 'mono', size: 10.5, fill: C.muted }))

  // Row C: score card + target checklist
  const sy = 436, sh = 224
  // score card (right? Let's place formula at right for RTL reading? Flow: after judges, score left or right; place score card left x=64 w=576, target right x=664 w=568)
  const scx = 64, scw = 576
  b.push(R(scx, sy, scw, sh, { rx: 16, fill: C.panel }))
  b.push(T(scx + scw - 24, sy + 32, 'المتوسط الموزون', { size: 16, weight: 700, anchor: 'end' }))
  b.push(T(scx + 24, sy + 32, 'WEIGHTED HEADLINE', { cls: 'mono', size: 10.5, fill: C.faint, ls: 1.2 }))
  b.push(weightBar(scx + 24, sy + 50, scw - 48, 54))
  b.push(T(scx + 24, sy + 132, '×(2)', { cls: 'mono', size: 10.5, fill: C.accentSoft }))
  b.push(T(scx + scw - 24, sy + 132, 'overall_look ×2 + 9 مؤشرات = 11 وحدة', { size: 11.5, anchor: 'end', fill: C.muted }))
  b.push(T(scx + 24, sy + 170, '(2 × overall_look + Σ 9) ÷ 11', { cls: 'mono', size: 22, weight: 700, fill: C.text }))
  b.push(R(scx + 24, sy + 186, scw - 48, 26, { rx: 8, fill: '#2a1608', stroke: '#5a3a22', sw: 1 }))
  b.push(T(scx + scw - 36, sy + 204, 'في الوضع المزدوج (dual): overall_look نفسه لا يقل عن الهدف', { size: 11.8, weight: 700, anchor: 'end', fill: C.accentSoft }))

  const tcx = 664, tcw = 568
  b.push(R(tcx, sy, tcw, sh, { rx: 16, fill: C.panel }))
  b.push(T(tcx + tcw - 24, sy + 32, 'شروط تحقيق الهدف', { size: 16, weight: 700, anchor: 'end' }))
  b.push(T(tcx + 24, sy + 32, 'TARGET GATE', { cls: 'mono', size: 10.5, fill: C.faint, ls: 1.2 }))
  const checks = [
    'المتوسط الموزون يبلغ الهدف أو يزيد',
    'كل مؤشر من العشرة لا يقل عن (الهدف − الأرضية)',
    'في الوضع المزدوج: overall_look لا يقل عن الهدف',
    'مفيش blockers نشطة ولا gaps',
    'Behavior pass = pass + بوابة P0/P1 نظيفة',
  ]
  checks.forEach((s, i) => {
    const yy = sy + 60 + i * 30
    // RTL check icon on right
    b.push(P(`M ${tcx + tcw - 30} ${yy + 4} L ${tcx + tcw - 25} ${yy + 9} L ${tcx + tcw - 16} ${yy - 2}`, { stroke: C.good, sw: 2 }))
    b.push(T(tcx + tcw - 46, yy + 7, s, { size: 13, anchor: 'end', fill: i === 2 ? C.accentSoft : C.soft, weight: i === 2 ? 700 : 500 }))
  })

  // Row D: repair loop
  const ry = 682, rh = 92
  b.push(R(64, ry, 1168, rh, { rx: 14, fill: C.panel, stroke: C.line }))
  b.push(T(1210, ry + 28, 'حلقة الإصلاح بين الجولات — لا تُنفَّذ اقتراحات لم توافق عليها', { size: 14, weight: 700, anchor: 'end' }))
  const loopSteps = ['patternGaps', 'patterns command', 'Grilling — سؤال ورا التاني', 'fixbrief + Overall Lead', 'إعادة تصوير وتحكيم']
  const lw = 198, lgap = 24, lxStart = 88, ly = ry + 44
  for (let i = 0; i < loopSteps.length; i++) {
    const x = lxStart + (loopSteps.length - 1 - i) * (lw + lgap)
    b.push(R(x, ly, lw, 32, { rx: 9, fill: C.panel2, stroke: C.line, sw: 1 }))
    b.push(T(x + lw / 2, ly + 21, loopSteps[i], { cls: /[\u0600-\u06FF]/.test(loopSteps[i]) ? 'ar' : 'en', size: 11.2, weight: 600, anchor: 'middle', fill: C.soft }))
    if (i < loopSteps.length - 1) b.push(L(x - 4, ly + 16, x - lgap + 4, ly + 16, { stroke: '#5e7189', sw: 1.4, marker: 'arrow-muted' }))
  }
  return openSvg(w, h, 'Rubric 3.0 scoring model: evidence, 9 panel indicators, overall_look ×2 judges, Impeccable gate, weighted headline, target conditions, pattern-gap repair loop', b.join('\n'))
}

// =====================================================================
// 3) ROUND LOOP
// =====================================================================
function buildRoundLoop() {
  const w = 1280, h = 610
  const b = [shell(w, h)]
  b.push(targetMark(84, 72, 16))
  b.push(T(116, 68, 'ROUND LOOP  ·  v4.0.0', { cls: 'mono', size: 11, fill: C.faint, ls: 1.2 }))
  b.push(T(1232, 62, 'دورة التحسين — جولة واحدة', { size: 28, weight: 800, anchor: 'end' }))
  b.push(T(1232, 92, 'بدون baseline مزدوج مفيش قرار: 00 و00b على نفس الأدلة، والضوضاء = أكبر فرق بينهم', { size: 14, anchor: 'end', fill: C.muted }))

  // baseline pill strip
  b.push(R(64, 112, 588, 42, { rx: 12, fill: C.panel3, stroke: C.line }))
  b.push(T(86, 138, 'Baseline: 00 + 00b', { cls: 'mono', size: 11.5, fill: C.accentSoft, weight: 700 }))
  b.push(T(636, 138, 'هامش الضوضاء = أكبر فرق بين التقييمين · بحد أدنى noiseFloor', { size: 12, anchor: 'end', fill: C.soft }))

  // Row 1: 4 nodes right -> left
  const ny = 188, nh = 104
  const nodes1 = [
    { x: 936, w: 296, n: '1', t: 'تصوير الأدلة', s: 'صور كاملة + شرائط سلوك + قياسات' },
    { x: 654, w: 256, n: '2', t: 'تحكيم أعمى', s: 'لجنة 9 + حكام الشكل العام ×2' },
    { x: 380, w: 248, n: '3', t: 'البوابة + ingest', s: 'أدلة مقاسة + impeccable gate' },
    { x: 64, w: 290, n: '4', t: 'قرار الجولة', s: 'Keep / Revert — قرار بالقاعدة' },
  ]
  for (const n of nodes1) {
    b.push(R(n.x, ny, n.w, nh, { rx: 14, fill: C.panel, stroke: n.n === '4' ? '#5a3a22' : C.line, sw: 1.3 }))
    b.push(T(n.x + n.w - 18, ny + 26, n.n, { cls: 'mono', size: 11, fill: C.accent, weight: 700 }))
    b.push(T(n.x + n.w - 36, ny + 27, n.t, { size: 15.5, weight: 700, anchor: 'end' }))
    b.push(T(n.x + n.w - 18, ny + 58, n.s, { size: 11.8, anchor: 'end', fill: C.muted }))
  }
  // second sub-line on the decision node: majority above noise without regression
  b.push(T(64 + 290 - 18, ny + 77, 'أغلبية بلا تراجع فوق هامش الضوضاء', { size: 11.2, anchor: 'end', fill: C.muted }))
  for (let i = 0; i < nodes1.length - 1; i++) {
    b.push(L(nodes1[i].x - 8, ny + nh / 2, nodes1[i + 1].x + nodes1[i + 1].w + 8, ny + nh / 2, { stroke: '#5e7189', sw: 1.8, marker: 'arrow-muted' }))
  }

  // Row 2: keep branch -> behavior -> target -> result (serpentine: flows left -> right)
  const ky = 344, kh = 100
  b.push(P(`M 209 ${ny + nh} L 209 ${ky - 8}`, { stroke: C.good, sw: 1.8, marker: 'arrow-good' }))
  b.push(T(222, ny + nh + 26, 'Keep', { cls: 'en', size: 12, weight: 700, fill: C.good }))
  b.push(R(64, ky, 342, kh, { rx: 14, fill: C.panel, stroke: '#1f4b3e', sw: 1.4 }))
  b.push(T(388, ky + 30, '5 · Behavior pass', { size: 15.5, weight: 700, anchor: 'end' }))
  b.push(T(388, ky + 56, 'كيبورد · فوكس · Escape · ريسبونسيف', { size: 11.8, anchor: 'end', fill: C.muted }))
  b.push(T(388, ky + 74, 'فشل شبكة · Undo · فحص حقيقي مش صورة', { size: 11.8, anchor: 'end', fill: C.muted }))
  // target card
  b.push(R(434, ky, 388, kh, { rx: 14, fill: C.panel, stroke: C.line }))
  b.push(T(804, ky + 30, '6 · فحص الهدف', { size: 15.5, weight: 700, anchor: 'end' }))
  b.push(T(804, ky + 54, 'وزن موزون + أرضية لكل مؤشر', { size: 11.6, anchor: 'end', fill: C.muted }))
  b.push(T(804, ky + 71, 'في الـ dual: overall_look لا يقل عن الهدف', { size: 11.6, anchor: 'end', fill: C.muted }))
  b.push(T(804, ky + 88, 'blockers / gaps / behavior / بوابة نظيفة', { size: 11.6, anchor: 'end', fill: C.muted }))
  b.push(L(412, ky + 50, 428, ky + 50, { stroke: '#5e7189', sw: 1.6, marker: 'arrow-muted' }))
  // result card (leftmost -> right side of row 2) achieved
  b.push(R(846, ky, 370, kh, { rx: 14, fill: '#0c2018', stroke: '#1f4b3e', sw: 1.4 }))
  b.push(T(1198, ky + 30, 'الهدف اتحقق؟ · التقرير التفاعلي', { size: 15.5, weight: 700, anchor: 'end', fill: C.goodSoft }))
  b.push(T(1198, ky + 56, 'عربي RTL وإنجليزي LTR · ثيمات داكن/فاتح', { size: 11.8, anchor: 'end', fill: C.muted }))
  b.push(T(1198, ky + 74, 'قبل/بعد · حكام · أدلة · فحص جودة · أوفلاين', { size: 11.8, anchor: 'end', fill: C.muted }))
  b.push(L(830, ky + 50, 842, ky + 50, { stroke: C.good, sw: 1.6, marker: 'arrow-good' }))
  b.push(T(1198, ky - 10, 'لو الهدف اتحقق', { size: 11.5, anchor: 'end', fill: C.goodSoft }))

  // Row 3: still-not-achieved loop: pattern gaps -> patterns/Grilling -> approval -> fixbrief -> recapture
  const ly = 482, lh = 86
  b.push(R(64, ly, 1168, lh, { rx: 14, fill: C.panel3, stroke: C.line }))
  b.push(T(1210, ly + 28, 'لو الهدف لسه — قبل الجولة الجاية', { size: 14, weight: 700, anchor: 'end' }))
  const loop = [
    'patternGaps',
    'patterns + Grilling (سؤال ورا التاني)',
    'موافقتك: approve / reject',
    'fixbrief workers + Overall Lead',
    'تصوير وتحكيم جولة جديدة',
  ]
  const bw = 202, bgap = 22, bstart = 88
  loop.forEach((t, i) => {
    const x = bstart + (loop.length - 1 - i) * (bw + bgap)
    b.push(R(x, ly + 42, bw, 30, { rx: 8, fill: C.panel2, stroke: C.line, sw: 1 }))
    b.push(T(x + bw / 2, ly + 61, t, { cls: /[\u0600-\u06FF]/.test(t) ? 'ar' : 'en', size: 11.2, weight: 600, anchor: 'middle', fill: C.soft }))
    if (i < loop.length - 1) b.push(L(x - 4, ly + 57, x - bgap + 4, ly + 57, { stroke: '#5e7189', sw: 1.3, marker: 'arrow-muted' }))
  })
  // connector from target (below) into loop strip
  b.push(P(`M 628 ${ky + kh} L 628 ${ly - 8}`, { stroke: C.accent, sw: 1.8, marker: 'arrow-accent' }))
  b.push(T(648, ky + kh + 20, 'لسه', { size: 11.5, fill: C.accentSoft, weight: 700 }))

  // Revert branch: outer-left rail from decision card down to the rollback note
  b.push(P(`M 64 ${ny + 52} H 30 V 455 H 56`, { stroke: C.bad, sw: 1.8, marker: 'arrow-bad' }))
  b.push(T(68, 466, 'Revert: رجوع commits الخاسرة — وممنوع الترقيع فوق الخسارة', { size: 12, fill: C.badSoft }))
  return openSvg(w, h, 'One climb round: capture, blind panel + overall judges, Impeccable gate + ingest, Keep/Revert decision, behavior pass, target check, pattern-gap Grilling loop, next round', b.join('\n'))
}

// =====================================================================
// 4) REPORT WIREFRAME / MAP
// =====================================================================
function buildReportWireframe() {
  const w = 1280, h = 790
  const b = [shell(w, h)]
  b.push(targetMark(84, 72, 16))
  b.push(T(116, 68, 'REPORT APP  ·  v4.0.0', { cls: 'mono', size: 11, fill: C.faint, ls: 1.2 }))
  b.push(T(1232, 62, 'خريطة التقرير التفاعلي', { size: 28, weight: 800, anchor: 'end' }))
  b.push(T(1232, 92, 'ست صفحات · وضع مختصر افتراضي + زرار للوضع الكامل · عربي RTL / إنجليزي LTR · داكن/فاتح · يفتح أوفلاين من report/index.html', { size: 13.5, anchor: 'end', fill: C.muted }))

  // app frame
  const fx = 64, fy = 118, fw = 1152, fh = 590
  b.push(R(fx, fy, fw, fh, { rx: 18, fill: '#0a1220', stroke: C.line }))
  // sidebar (right)
  const sw = 224, sx = fx + fw - sw
  b.push(R(sx, fy, sw, fh, { rx: 18, fill: '#0c1626', stroke: C.line }))
  b.push(`<rect x="${sx}" y="${fy + 20}" width="${sw - 1}" height="${fh - 40}" fill="#0c1626"/>`)
  b.push(L(sx, fy + 16, sx, fy + fh - 16, { stroke: C.line }))
  b.push(targetMark(sx + sw - 34, fy + 42, 16))
  b.push(T(sx + sw - 62, fy + 40, 'OUMARA', { cls: 'en', size: 14, weight: 800, anchor: 'end', fill: C.text }))
  b.push(T(sx + sw - 62, fy + 58, 'تقرير تقييم الواجهة', { size: 11, anchor: 'end', fill: C.muted }))
  const nav = ['نظرة عامة', 'قبل / في النص / بعد', 'الحكام والملاحظات', 'الأدلة والفحوصات', 'المراجعة والقرارات', 'الإعداد والنطاق']
  nav.forEach((n, i) => {
    const yy = fy + 88 + i * 40
    const active = i === 0
    if (active) b.push(R(sx + 16, yy - 18, sw - 32, 32, { rx: 9, fill: '#2a1608', stroke: '#5a3a22', sw: 1 }))
    // tiny line icon
    b.push(R(sx + sw - 38, yy - 8, 12, 12, { rx: 3, fill: 'none', stroke: active ? C.accent : C.faint, sw: 1.4 }))
    b.push(T(sx + sw - 50, yy + 3, n, { size: 12.5, weight: active ? 700 : 500, anchor: 'end', fill: active ? C.accentSoft : C.soft }))
  })
  b.push(R(sx + 16, fy + fh - 96, sw - 32, 74, { rx: 12, fill: C.panel2, stroke: C.line, sw: 1 }))
  b.push(T(sx + sw - 30, fy + fh - 68, 'الدرجة الحالية', { size: 11, anchor: 'end', fill: C.muted }))
  b.push(T(sx + sw - 30, fy + fh - 40, '8.50', { cls: 'mono', size: 25, weight: 800, anchor: 'end', fill: C.accent }))
  b.push(T(sx + 36, fy + fh - 40, '/ 10', { cls: 'en', size: 11, fill: C.muted }))

  // main area
  const mx = fx + 24, mw = sx - fx - 48
  // top header
  b.push(T(mx + mw - 4, fy + 42, 'نظرة عامة', { size: 18, weight: 800, anchor: 'end' }))
  b.push(T(mx + mw - 4, fy + 62, 'ملخص الدرجات والمؤشرات والهدف في شاشة واحدة', { size: 11, anchor: 'end', fill: C.muted }))
  // compact toggle at left
  b.push(R(mx, fy + 26, 138, 34, { rx: 10, fill: C.panel2, stroke: '#5a3a22', sw: 1.2 }))
  b.push(R(mx + 14, fy + 32, 24, 22, { rx: 6, fill: C.accent }))
  b.push(T(mx + 124, fy + 48, 'مختصر', { size: 12, weight: 700, anchor: 'end', fill: C.accentSoft }))
  b.push(R(mx + 144, fy + 26, 86, 34, { rx: 10, fill: C.panel2, stroke: C.line, sw: 1 }))
  b.push(T(mx + 215, fy + 48, 'AR · داكن', { size: 11, anchor: 'end', fill: C.muted }))
  // hero score card
  const hy = fy + 88
  b.push(R(mx, hy, mw, 112, { rx: 14, fill: C.panel, stroke: C.line }))
  b.push(T(mx + mw - 20, hy + 34, 'تقييم شاشة إتمام الطلب — لمّة (بيانات تجريبية)', { size: 16, weight: 800, anchor: 'end' }))
  b.push(T(mx + mw - 20, hy + 56, 'جولة 2 · Super Quick · لجنة المهارات · Rubric 3.0', { size: 11, anchor: 'end', fill: C.muted }))
  b.push(R(mx + 18, hy + 28, 168, 28, { rx: 14, fill: '#0d2a20', stroke: '#1f4b3e', sw: 1 }))
  b.push(P(`M ${mx + 32} ${hy + 42} L ${mx + 37} ${hy + 47} L ${mx + 47} ${hy + 37}`, { stroke: C.good, sw: 2 }))
  b.push(T(mx + 170, hy + 47, 'الهدف اتحقق', { size: 11.5, weight: 700, anchor: 'end', fill: C.goodSoft }))
  b.push(T(mx + mw - 20, hy + 92, '8.50', { cls: 'mono', size: 34, weight: 800, anchor: 'end', fill: C.accent }))
  b.push(T(mx + mw - 116, hy + 92, '/ 10', { cls: 'en', size: 13, fill: C.muted }))
  // KPI row
  const ky = hy + 126, kw = (mw - 3 * 12) / 4
  const kpis = [
    { l: 'الدرجة الحالية', v: '8.50', s: '+1.80 من الأساس' },
    { l: 'الهدف / الأرضية', v: '8.50 / 7.00', s: 'متوسط موزون' },
    { l: 'هامش الضوضاء', v: '±1.00', s: 'فرق 00 و00b' },
    { l: 'جولات مقضية', v: '2 / 4', s: '4 جولات مسموحة' },
  ]
  kpis.forEach((k, i) => {
    const x = mx + (3 - i) * (kw + 12)
    b.push(R(x, ky, kw, 72, { rx: 12, fill: C.panel, stroke: C.line, sw: 1 }))
    b.push(T(x + kw - 14, ky + 22, k.l, { size: 10.5, anchor: 'end', fill: C.muted }))
    b.push(T(x + kw - 14, ky + 46, k.v, { cls: 'mono', size: 16, weight: 800, anchor: 'end', fill: C.text }))
    b.push(T(x + kw - 14, ky + 62, k.s, { size: 9.5, anchor: 'end', fill: C.faint }))
  })
  // chart + indicators
  const cy = ky + 88
  const chartW = mw - 300
  b.push(R(mx, cy, chartW, 176, { rx: 14, fill: C.panel, stroke: C.line, sw: 1 }))
  b.push(T(mx + chartW - 18, cy + 28, 'الدرجة في كل جولة', { size: 13.5, weight: 700, anchor: 'end' }))
  b.push(T(mx + 18, cy + 28, 'قيم توضيحية', { size: 9.5, fill: C.faint }))
  // grid
  for (let i = 0; i < 4; i++) b.push(L(mx + 44, cy + 54 + i * 30, mx + chartW - 22, cy + 54 + i * 30, { stroke: C.lineSoft, sw: 1 }))
  ;['10', '8', '6', '4'].forEach((v, i) => b.push(T(mx + 34, cy + 58 + i * 30, v, { cls: 'mono', size: 9, anchor: 'end', fill: C.faint })))
  // points (x right to left: 00 right, 01 middle, 02 left); y mapped to the 10..4 grid (15px per point)
  const chartY = (v) => cy + 54 + (10 - v) * 15
  const pts = [[mx + chartW - 64, chartY(6.72), '6.72'], [mx + chartW * 0.52, chartY(8.00), '8.00'], [mx + 108, chartY(8.50), '8.50']]
  b.push(P(`M ${pts[0][0]} ${pts[0][1]} L ${pts[1][0]} ${pts[1][1]} L ${pts[2][0]} ${pts[2][1]}`, { stroke: C.accent, sw: 2.4 }))
  pts.forEach((p, i) => {
    b.push(`<circle cx="${p[0]}" cy="${p[1]}" r="4.2" fill="${i === 2 ? C.accent : C.panel}" stroke="${C.accent}" stroke-width="2"/>`)
    b.push(T(p[0], p[1] - 12, p[2], { cls: 'mono', size: 9.5, anchor: 'middle', fill: C.accentSoft }))
    b.push(T(p[0], cy + 158, i === 0 ? '00' : i === 1 ? '01' : '02', { cls: 'mono', size: 9.5, anchor: 'middle', fill: C.muted }))
  })
  // indicators panel
  const ix = mx + chartW + 12, iw = 288
  b.push(R(ix, cy, iw, 176, { rx: 14, fill: C.panel, stroke: C.line, sw: 1 }))
  b.push(T(ix + iw - 16, cy + 28, 'المؤشرات — أول وآخر جولة', { size: 12.5, weight: 700, anchor: 'end' }))
  const rows = [
    ['overall_look ×2', 0.65, 0.85, true],
    ['layout', 0.65, 0.85, false],
    ['typography', 0.65, 0.85, false],
    ['behavior', 0.70, 0.80, false],
    ['affordance', 0.60, 0.85, false],
    ['copy_rtl', 0.75, 0.90, false],
  ]
  rows.forEach((r, i) => {
    const yy = cy + 50 + i * 20
    b.push(T(ix + iw - 16, yy + 4, r[0], { cls: r[3] ? 'en' : 'mono', size: 9.7, anchor: 'end', fill: r[3] ? C.accentSoft : C.soft, weight: r[3] ? 700 : 400 }))
    const tx = ix + 20, tw = 98
    b.push(L(tx, yy, tx + tw, yy, { stroke: C.lineSoft, sw: 2 }))
    const x1 = tx + tw * r[1], x2 = tx + tw * r[2]
    b.push(L(x1, yy, x2, yy, { stroke: '#3a4d67', sw: 2.4 }))
    b.push(`<circle cx="${x1.toFixed(1)}" cy="${yy}" r="2.8" fill="#3a4d67"/>`)
    b.push(`<circle cx="${x2.toFixed(1)}" cy="${yy}" r="3.8" fill="${r[3] ? C.accent : C.good}"/>`)
  })
  // bottom checklist strip inside frame
  const by = cy + 190
  b.push(R(mx, by, mw, 74, { rx: 14, fill: C.panel, stroke: C.line, sw: 1 }))
  b.push(T(mx + mw - 18, by + 28, 'شروط الهدف', { size: 12.5, weight: 700, anchor: 'end' }))
  const conds = ['متوسط موزون 8.5 أو أكثر', 'كل مؤشر 7.0 أو أكثر', 'مفيش blockers / gaps', 'Behavior pass', 'بوابة P0/P1 نظيفة']
  conds.forEach((c, i) => {
    const rightEdge = mx + mw - 32 - i * 168
    b.push(Ck(rightEdge + 8, by + 42, C.good, 0.85))
    b.push(T(rightEdge, by + 51, c, { size: 10.6, anchor: 'end', fill: C.soft }))
  })

  // pages strip below app frame
  const py = fy + fh + 18
  const pages = [
    ['نظرة عامة', 'KPIs · صحة الأنظمة · منحنى · شروط الهدف'],
    ['قبل / في النص / بعد', 'سلايدر قبل/بعد · فلاتر · سلوك'],
    ['الحكام والملاحظات', 'درجات · ملاحظات · معايرة · overall ×2'],
    ['الأدلة والفحوصات', 'فحص · Behavior · تغطية · فرق بصري'],
    ['المراجعة والقرارات', 'قضايا · أنماط · تصدير review JSON'],
    ['الإعداد والنطاق', 'الأسطح · الثيمات · المحمي · التجاوزات'],
  ]
  const pw = (fw - 5 * 12) / 6
  pages.forEach((p, i) => {
    const x = fx + (5 - i) * (pw + 12)
    b.push(R(x, py, pw, 46, { rx: 10, fill: C.panel2, stroke: C.line, sw: 1 }))
    b.push(T(x + pw - 11, py + 20, p[0], { size: 11.2, weight: 700, anchor: 'end', fill: C.soft }))
    b.push(T(x + pw - 11, py + 37, p[1], { size: 8.2, anchor: 'end', fill: C.muted }))
  })
  return openSvg(w, h, 'Map of the interactive report app: overview with health strip, gallery before/after, judges with calibration, evidence with coverage/visual diff/verify, review & decisions with review JSON export, setup, compact/full mode, bilingual RTL/LTR, offline', b.join('\n'))
}

// =====================================================================
// 5) SYSTEMS V4 (Council OS)
// =====================================================================
function buildSystemsV4() {
  const w = 1280, h = 690
  const b = [shell(w, h)]
  b.push(targetMark(84, 72, 16))
  b.push(T(116, 68, 'COUNCIL OS  ·  v4.0.0', { cls: 'mono', size: 11, fill: C.faint, ls: 1.2 }))
  b.push(T(1232, 62, 'أنظمة v4.0 — طبقة تشغيل فوق Rubric 3.0', { size: 28, weight: 800, anchor: 'end' }))
  b.push(T(1232, 92, 'كل الأنظمة اختيارية (additive) ومتوافقة مع المجالس القديمة · Zero dependencies · Rubric 3.0 ثابت', { size: 13.5, anchor: 'end', fill: C.muted }))
  const cards = [
    { k: '01', t: 'Task Runner', cmd: 'tasks · submit', lines: ['طابور مهام موحّد لكل الحكام:', 'تحقق schema فوري + كتابة الناتج', 'وإعادة المحاولة بنفس الحاكم.'] },
    { k: '02', t: 'Budget & Usage', cmd: 'budget · usage.jsonl', lines: ['سجل نداءات وتوكنز وتكلفة', 'من pricesPerMTok مع تحذير', 'ومَنع submit بعد الحد.'] },
    { k: '03', t: 'Issue Lifecycle', cmd: 'issues · issues.json', lines: ['open ثم resolved ثم regressed', 'مع حالات المالك: in_fix،', 'accepted-debt، dismissed', 'وترتبط بـ fixbrief.'] },
    { k: '04', t: 'Coverage & Visual Diff', cmd: 'coverage · shot-diff', lines: ['تغطية سطح × مقاس × ثيم × حالة', 'وشرائط السلوك في coverage.json', 'وفرق PNG بدون dependencies', 'بـ heatmap 12×8.'] },
    { k: '05', t: 'Judge Calibration', cmd: 'calibration', lines: ['انحياز الحاكم عن وسيط اللجنة،', 'التشتت، الثقة، واتفاق', 'المقارنة العمياء — للعرض فقط.'] },
    { k: '06', t: 'Fix Transactions', cmd: 'worktrees · verify', lines: ['عزل كل worker في worktree', 'وbranch مستقل + أوامر تحقق', 'فعلية؛ فشل verify يمنع target.'] },
    { k: '07', t: 'Project Memory', cmd: 'memory · compare', lines: ['ذاكرة المشروع: ملاحظات', 'متكررة، أنماط معتمدة/مرفوضة،', 'ومقارنة مجلسين أو إصدارين.'] },
    { k: '08', t: 'Patterns & Review', cmd: 'patterns.local · review@1', lines: ['أنماط محلية وoverrides', 'للمكتبة + صفحة مراجعة تصدّر', 'قرارات المالك بصيغة review@1.'] },
  ]
  const cols = 4, gapX = 16, gapY = 16, cw = (w - 128 - gapX * (cols - 1)) / cols, ch = 200
  cards.forEach((c, i) => {
    const col = i % cols, row = Math.floor(i / cols)
    const x = w - 64 - cw - col * (cw + gapX)
    const y = 120 + row * (ch + gapY)
    b.push(R(x, y, cw, ch, { rx: 16, fill: C.panel, stroke: i === 0 ? '#5a3a22' : C.line, sw: i === 0 ? 1.5 : 1.2 }))
    b.push(T(x + cw - 18, y + 30, c.k, { cls: 'mono', size: 11, weight: 700, fill: C.accent }))
    b.push(T(x + cw - 44, y + 31, c.t, { cls: 'en', size: 15, weight: 800, anchor: 'end', fill: C.text }))
    b.push(R(x + cw - 18 - 178, y + 44, 178, 24, { rx: 7, fill: C.panel2, stroke: C.line, sw: 1 }))
    b.push(T(x + cw - 28, y + 60, c.cmd, { cls: 'mono', size: 9.6, anchor: 'end', fill: C.accentSoft }))
    c.lines.forEach((ln, li) => b.push(T(x + cw - 18, y + 94 + li * 21, ln, { size: 11.9, anchor: 'end', fill: C.soft })))
  })
  const fy = 120 + 2 * ch + gapY + 20
  b.push(R(64, fy, w - 128, 62, { rx: 14, fill: C.panel3, stroke: C.line }))
  b.push(T(w - 84, fy + 23, 'التسلسل الموصى به:', { size: 12.5, weight: 700, anchor: 'end', fill: C.text }))
  b.push(T(w - 250, fy + 23, 'prepare → tasks → submit → overall → ingest → decide / verify → fixbrief → report', { cls: 'mono', size: 10.6, anchor: 'end', fill: C.accentSoft }))
  b.push(T(w - 84, fy + 44, 'ملفات v4 وضمانات:', { size: 11.8, weight: 700, anchor: 'end', fill: C.soft }))
  b.push(T(w - 260, fy + 44, 'usage.jsonl · issues.json · calibration.json · worktrees.json · memory.json · review@1 — atomic + .council.lock + integrity', { cls: 'mono', size: 9.5, anchor: 'end', fill: C.muted }))
  return openSvg(w, h, 'Systems v4 Council OS: task runner, budget/usage ledger, issue lifecycle, coverage and visual diff, judge calibration, fix worktrees and verify, project memory and compare, local patterns and review export', b.join('\n'))
}

function wrapAr(text, maxChars) {
  const words = String(text).split(/\s+/)
  const lines = []
  let cur = ''
  for (const w of words) {
    if (!cur) cur = w
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w
    else { lines.push(cur); cur = w }
  }
  if (cur) lines.push(cur)
  return lines
}

// The report screenshot wireframe follows the app's warm monochrome minimalist-ui palette
// while the rest of the README infographics keep the navy brand backdrop.
const wireframeWarm = {
  '#070d18': '#000000', '#0a1220': '#050505', '#0a1322': '#0d0d0d', '#0c1524': '#0a0a0a', '#0c1626': '#0a0a0a',
  '#101c2e': '#0f0f0f', '#162337': '#161616', '#1c2a40': '#222222', '#223149': '#1a1a1a',
  '#0d2a20': '#0f1f14', '#1f4b3e': '#1f3a2a', '#2a1608': '#2a1a0f', '#5a3a22': '#5a3820',
  '#34d399': '#8fd3a3', '#86efac': '#a6d9b4', '#f87171': '#f2a19e', '#fca5a5': '#f2b3b0',
  '#3a4d67': '#525252', '#5e7189': '#8a8a8a', '#65768d': '#8a8a8a', '#8ea0b6': '#a3a3a3',
  '#d6e0ee': '#d6d6d6', '#f1f5f9': '#f0f0f0', '#ff7a1a': '#ff8a3d', '#ffb27a': '#ffb27a',
}
const warmReportWireframe = buildReportWireframe().replace(/#[0-9a-fA-F]{6}/g, (m) => wireframeWarm[m.toLowerCase()] ?? m)

const outputs = {
  'hero.svg': buildHero(),
  'rubric-model.svg': buildRubricModel(),
  'round-loop.svg': buildRoundLoop(),
  'report-wireframe.svg': warmReportWireframe,
  'systems-v4.svg': buildSystemsV4(),
}
for (const [name, svg] of Object.entries(outputs)) {
  fs.writeFileSync(path.join(OUT, name), svg, 'utf8')
  console.log(name, svg.length)
}
