#!/usr/bin/env node
// Zero-dependency end-to-end self-test for the oumara-ui-ux-rating CLI.
// Node 18+ ESM. Runs entirely inside a fresh OS temp dir; never touches the skill folder or user files.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { computeCalibration, checkBudgetForAddition, summarizeBudget, acquireCouncilLock, buildVisualDiff } from './lib/systems.mjs';
import { diffPngBuffers } from './lib/png.mjs';

// ---------- paths (relative to this script) ----------
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, 'council.mjs');
const INV = path.join(HERE, 'inventory.mjs');

// ---------- tiny state ----------
let tmp = null;
let checks = 0;
const ok = (label) => { checks++; console.log('✔ ' + label); };
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const write = (p, o) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(o, null, 2) + '\n', 'utf8'); };
const pj = (...a) => path.join(...a);

// ---------- process runner ----------
function runScript(script, args, expectFail = false) {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (expectFail) {
    if (r.status === 0) throw new Error('expected non-zero exit but got 0: ' + args.join(' '));
    return { err: String(r.stderr || '') + String(r.stdout || '') };
  }
  if (r.status !== 0) {
    throw new Error('command failed: ' + path.basename(script) + ' ' + args.join(' ') + '\nSTDOUT:\n' + r.stdout + '\nSTDERR:\n' + r.stderr);
  }
  try { return JSON.parse(r.stdout); }
  catch { throw new Error('non-JSON stdout from ' + path.basename(script) + ' ' + args.join(' ') + ':\n' + r.stdout); }
}
function gateFixture(round, findings = []) {
  return {
    schema: 'oumara-ui-rating/gate@1',
    commands: ['context', 'detect', 'audit', 'critique'],
    contextUsed: true,
    overridesApplied: ['مفيش خصم على prefers-reduced-motion', 'الأداء خارج النطاق إلا لو أثّر على الاستخدام'],
    detect: { summary: { errors: 0, warnings: 0, advisories: 0, total: 0 }, findings: [], raw: { tool: 'selftest', round } },
    audit: {
      score: 18, maxScore: 20,
      dimensions: [
        { key: 'accessibility', name: 'Accessibility', score: 4, keyFinding: 'ok' },
        { key: 'performance', name: 'Performance', score: 4, keyFinding: 'n/a per override' },
        { key: 'theming', name: 'Theming', score: 4, keyFinding: 'ok' },
        { key: 'responsive', name: 'Responsive Design', score: 3, keyFinding: 'ok' },
        { key: 'implementation_integrity', name: 'Implementation Integrity', score: 3, keyFinding: 'ok' },
      ],
      implementationIntegrity: { verdict: 'pass', summary: 'coherent' },
      findings: findings.filter((f) => f.source === 'audit').map(({ source, ...f }) => f),
    },
    critique: {
      assessmentA: true, assessmentB: true, score: 34, maxScore: 40,
      heuristics: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ n, name: `H${n}`, score: 3, keyIssue: '' })),
      findings: findings.filter((f) => f.source === 'critique').map(({ source, ...f }) => f),
      summary: 'critique ok',
    },
  };
}
let gateSeq = 0;
function attachGate(dir, round, findings = []) {
  const gp = pj(tmp, 'gates', `gate-${round}-${++gateSeq}.json`);
  write(gp, gateFixture(round, findings));
  return runScript(CLI, ['gate', dir, round, '--file', gp]);
}
const QUICK_IMPECCABLE = {
  skill: 'impeccable', version: '4.13.16',
  commands: ['layout', 'distill', 'critique', 'polish', 'adapt', 'audit', 'typeset', 'harden', 'extract', 'document', 'colorize', 'detect', 'animate', 'onboard', 'optimize', 'clarify'],
  findings: [], gateReviewed: true,
};
const cli = (args, expectFail = false) => {
  const res = runScript(CLI, args, expectFail);
  if (!expectFail && args[0] === 'prepare' && res && res.ok) {
    const round = args[2] || res.round;
    if (round !== '00b') attachGate(args[1], round, []);
  }
  return res;
};

// ---------- PNG generator (zlib + CRC32) ----------
const crcTable = (() => {
  const t = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function makePng(w, h, r, g, b, stripe = false) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (w * 4 + 1) + 1 + x * 4;
      const on = stripe && ((x + y) % 32 < 16);
      raw[o] = on ? 240 : r; raw[o + 1] = on ? 180 : g; raw[o + 2] = on ? 80 : b; raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// Every item uses its own files — no reused files anywhere in a manifest.
function makeEvidence(name, palettes) {
  const dir = pj(tmp, 'captures', name);
  fs.mkdirSync(dir, { recursive: true });
  const items = [
    { id: 'home-mobile-light', kind: 'screen', surface: 'home', label: 'الرئيسية — موبايل', viewport: 'mobile', theme: 'light', state: 'default', files: ['a01.png'], description: 'الشاشة الرئيسية.' },
    { id: 'cart-web-light', kind: 'screen', surface: 'cart', label: 'السلة — ويب', viewport: 'web', theme: 'light', state: 'default', files: ['a02.png'], description: 'صفحة السلة.' },
    { id: 'cart-delete-behavior', kind: 'behavior', surface: 'cart', label: 'حذف عنصر', viewport: 'mobile', theme: 'light', state: 'delete-flow', files: ['b01.png', 'b02.png', 'b03.png'], description: 'حذف → حوار → توست.', trigger: 'اضغط حذف ثم أكّد' },
  ];
  let k = 0;
  for (const it of items) {
    it.files.forEach((f, i) => {
      const [r, g, b] = palettes[(k + i) % palettes.length];
      fs.writeFileSync(pj(dir, f), makePng(96 + i * 8, 64, r, g, b, i % 2 === 0));
    });
    k++;
  }
  write(pj(dir, 'manifest.json'), { schema: 'oumara-ui-rating/manifest@1', items, coverage: { surfaces: ['home', 'cart'], missing: [] } });
  return dir;
}

// ---------- fixture project (inventory) ----------
function makeProject(name = 'shop') {
  const proj = pj(tmp, name);
  const w = (rel, txt) => { const p = pj(proj, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, txt, 'utf8'); };
  w('package.json', JSON.stringify({
    name: 'selftest-shop',
    scripts: { dev: 'next dev', build: 'next build', test: 'vitest run' },
    dependencies: { next: '15.0.0', react: '19.0.0', 'react-dom': '19.0.0', tailwindcss: '4.0.0' },
    devDependencies: { typescript: '5.6.0', '@playwright/test': '1.49.0', vitest: '2.0.0' },
  }, null, 2));
  w('tsconfig.json', '{}');
  w('tailwind.config.ts', 'export default {}');
  w('app/page.tsx', 'export default function Page(){return null}');
  w('app/cart/page.tsx', 'export default function Cart(){return null}');
  w('src/components/DeleteDialog.tsx', 'export function DeleteDialog(){return null}');
  w('src/components/Toast.tsx', 'export function Toast(){return null}');
  w('src/styles/tokens.css', ':root{--brand:#ff7a1a}');
  return proj;
}

// ---------- fake judge outputs ----------
function scoreFor(seat, base, adj = {}, blockers = []) {
  const scores = {};
  for (const k of seat.owns) {
    const v = Math.max(0, Math.min(10, Math.round((base + (adj[k] || 0)) * 2) / 2));
    scores[k] = {
      score: v,
      note: `ملاحظة ${seat.id} على ${k}`,
      suggestion: `اقتراح ${seat.id} لـ ${k}`,
      evidence: [seat.kind === 'image' ? 'f01.png' : 'src/components/Toast.tsx:1'],
      confidence: 'high',
    };
  }
  return {
    schema: 'oumara-ui-rating/judge-score@1', seat: seat.id, scores,
    verdict: `حكم ${seat.label}`, topFixes: ['إصلاح أول', 'إصلاح تاني'], blockers, gaps: [],
    ...(seat.kind === 'skill' ? { impeccable: { ...QUICK_IMPECCABLE, findings: [] } } : {}),
  };
}
function fillScores(prep, seats, fn) {
  for (const seat of seats) {
    const t = prep.scoreTasks.find((x) => x.seat === seat.id);
    assert(t, 'no scoreTask for seat ' + seat.id);
    write(t.output, fn(seat));
  }
}
// Rubric 3.0: 10 indicators = overall_look (weight x2, Impeccable-only judge) + 9 panel indicators.
const CRITERIA_PANEL = ['layout', 'typography', 'color_theme', 'consistency', 'behavior', 'affordance', 'copy_rtl', 'a11y', 'responsive'];
const CRITERIA_ALL = ['overall_look', ...CRITERIA_PANEL];
function overallResult(seatId, score, extra = {}) {
  return {
    schema: 'oumara-ui-rating/judge-score@1', seat: seatId,
    scores: { overall_look: { score, note: 'ملاحظة الشكل العام', suggestion: 'اقتراح الشكل العام', evidence: ['f01.png'], confidence: 'high' } },
    verdict: 'حكم الشكل العام', topFixes: ['إصلاح عام'], blockers: [], gaps: [], patternGaps: [],
    impeccable: { ...QUICK_IMPECCABLE, findings: [] }, ...extra,
  };
}
function fillOverall(dir, round, score = 7.5, extra = {}) {
  const res = cli(['overall', dir, round]);
  for (const t of res.overallTasks) write(t.output, overallResult(t.seat, typeof score === 'function' ? score(t) : score, extra));
  return res;
}
function fillCompare(dir, round, prep, pick) {
  // Each image seat has its OWN random A/B key stored privately in round.json → compareTasks[].key.
  for (const t of prep.compareTasks) {
    const key = t.key || { A: 'kept', B: 'candidate' };
    const letter = pick === 'candidate'
      ? (key.A === 'candidate' ? 'A' : 'B')
      : (key.A === 'kept' ? 'A' : 'B');
    write(t.output, {
      schema: 'oumara-ui-rating/judge-compare@1', seat: t.seat, pick: letter,
      confidence: 'high', reason: 'اختيار المقارنة العمياء',
      perCriterion: { hierarchy: { winner: letter, why: 'أوضح' } },
    });
  }
}
const behaviorChecks = () => ({
  by: 'agent', summary: 'فلو الحذف والكيبورد',
  checks: [
    { area: 'keyboard', item: 'Tab/Focus/Escape', result: 'pass', evidence: 'Playwright' },
    { area: 'async', item: 'Undo يرجع العنصر', result: 'pass', evidence: 'Playwright' },
  ],
});

// ===========================================================================
// Scenario 1 — dual climb: baseline noise, keep, revert, survivor, blockers
// ===========================================================================
function scenarioDualClimb() {
  const proj = makeProject();
  const ev00 = makeEvidence('r00', [[20, 30, 60], [40, 60, 90]]);
  const ev01 = makeEvidence('r01', [[30, 80, 120], [50, 120, 150]]);
  const ev02 = makeEvidence('r02', [[90, 30, 30], [120, 40, 40]]);
  const ev02r = makeEvidence('r02r', [[30, 130, 90], [40, 160, 110]]);

  const cfg = {
    schema: 'oumara-ui-rating/config@1', slug: 'selftest-dual', title: 'تقييم تجريبي مزدوج',
    runType: 'climb', panel: 'dual', language: 'ar-EG', productBrief: 'متجر تجريبي.',
    project: { root: proj.replace(/\\/g, '/'), baseUrl: 'http://localhost:3000', runCommand: 'npm run dev' },
    scope: {
      surfaces: [{ id: 'home', name: 'الرئيسية' }, { id: 'cart', name: 'السلة' }],
      viewports: ['mobile', 'web'], themes: ['light'], states: ['default', 'empty', 'delete-flow'], locales: ['ar'], includeBehavior: true,
    },
    target: 8.5, floorOffset: 1.0, maxRounds: 4, pauseAfterLosses: 2, noiseFloor: 1.0,
    targetRule: 'both-panels', requireBehaviorPass: true,
    protected: ['اللون الأساسي برتقالي'], overrides: ['أداء الصفحة خارج النطاق'],
    seats: [
      { id: 'img-a', kind: 'image', label: 'Astra', model: 'x/y', compare: true },
      { id: 'img-b', kind: 'image', label: 'Kimi', model: 'z/w', compare: true },
      { id: 'skill-craft', kind: 'skill', label: 'Craft', skills: ['ui-polish'], owns: ['layout', 'typography', 'color_theme', 'consistency'] },
      { id: 'skill-beh', kind: 'skill', label: 'Behavior', skills: ['ux-check'], owns: ['behavior', 'affordance', 'copy_rtl', 'a11y', 'responsive'] },
    ],
  };
  const cfgPath = pj(tmp, 'cfg-dual.json'); write(cfgPath, cfg);
  const dir = pj(tmp, 'council-dual');

  const init = cli(['init', dir, '--config', cfgPath]);
  assert(init.activeSeats.length === 5 && init.activeSeats.filter((s) => s.kind === 'overall').length === 1, 'init should activate 4 configured seats + 1 automatic overall_look judge');
  const cfgAll = read(pj(dir, 'config.json'));
  const seats = cfgAll.seats.filter((s) => s.active);
  assert(cfgAll.checkpoint === 'ask', 'checkpoint should default to ask');

  // inventory
  const inv = cli(['inventory', dir]);
  const invFile = read(pj(dir, 'inventory.json'));
  assert(invFile.stack.framework.includes('next'), 'inventory: next not detected');
  assert(invFile.components.modals.some((x) => /DeleteDialog/.test(x)), 'inventory: DeleteDialog not classified as modal');
  const invStandalone = runScript(INV, [proj, '--json']);
  assert(invStandalone.schema === 'oumara-ui-rating/inventory@1', 'standalone inventory.mjs failed');
  ok('init + inventory (next, DeleteDialog modal, standalone CLI)');

  // baseline 00
  let prep = cli(['prepare', dir, '00', '--evidence', ev00]);
  let meta = read(pj(dir, 'rounds', 'round-00', 'round.json'));
  const pkgSkill = meta.packages['skill-craft'].dir;
  const pkgImg = meta.packages['img-a'].dir;
  assert(fs.existsSync(pj(pkgSkill, 'project-inventory.json')), 'project-inventory.json missing in skill seat package');
  assert(fs.existsSync(pj(pkgSkill, 'measured')) && !fs.existsSync(pj(pkgImg, 'measured')), 'measured dir isolation wrong');
  assert(!fs.existsSync(pj(pkgImg, 'project-inventory.json')), 'inventory must not exist in image seat package');
  assert(!fs.existsSync(pj(pkgImg, 'compare')), 'baseline image package should have no compare dir');
  assert(!fs.existsSync(pj(meta.tokenDir, 'task-img-a.md')) && !fs.existsSync(pj(meta.tokenDir, 'out')), 'token root must not expose shared task/out');
  const skillTask = fs.readFileSync(pj(pkgSkill, 'task.md'), 'utf8');
  const imgTask = fs.readFileSync(pj(pkgImg, 'task.md'), 'utf8');
  assert(!/\{\{[A-Z_]+\}\}/.test(skillTask) && skillTask.includes('measured'), 'skill task has placeholders or no measured section');
  assert(skillTask.includes('استثناء العزل') && skillTask.includes('SKILL.md'), 'skill task must allow reading the judge own installed skill files without breaking blindness');
  assert(!/\{\{[A-Z_]+\}\}/.test(imgTask) && !imgTask.includes('MEASURED_DIR'), 'image task has leftover placeholders');
  ok('prepare 00 (isolated per-seat packages + inventory/measured only for skill seats)');

  // measured evidence (explicit source+summary, and auto-derived summary)
  write(pj(tmp, 'a11y-00.json'), {
    source: 'allyward.check', summary: 'فحص وصول أولي',
    checks: [
      { area: 'contrast', item: 'تباين النص', result: 'fail', severity: 'major', evidence: '.muted 2.9:1' },
      { area: 'focus', item: 'focus ring', result: 'pass', evidence: '.btn:focus-visible' },
    ],
    measurements: [{ name: 'contrast', value: 2.9, unit: 'ratio', pass: false }],
  });
  write(pj(tmp, 'beh-00.json'), {
    checks: [
      { area: 'hover', item: 'حالة hover', result: 'pass', evidence: 'hover-census.json' },
      { area: 'async', item: 'Undo بعد الحذف', result: 'fail', evidence: 'verify_flow' },
    ],
  });
  const m1 = cli(['measure', dir, '00', '--kind', 'a11y', '--file', pj(tmp, 'a11y-00.json'), '--source', 'allyward.check', '--summary', 'فحص وصول أولي']);
  const m2 = cli(['measure', dir, '00', '--kind', 'behavior', '--file', pj(tmp, 'beh-00.json')]);
  for (const sid of ['skill-craft', 'skill-beh', 'ov-1']) {
    assert(fs.existsSync(pj(meta.packages[sid].dir, 'measured', 'a11y.json')) && fs.existsSync(pj(meta.packages[sid].dir, 'measured', 'behavior.json')), `measured files not copied to skill/overall seat ${sid}`);
  }
  assert(!fs.existsSync(pj(meta.packages['img-a'].dir, 'measured')), 'measured leaked into image seat package');
  assert(m1.inJudgePackages.length === 3, 'measure should report the 2 skill packages + the overall judge package');
  assert(m2.summary && /فحوصات/.test(m2.summary), 'auto-derived summary missing');
  ok('measure 00 (explicit + derived summaries, copied to skill seats only)');

  const prog0 = cli(['progress', dir, '00']);
  assert(prog0.scores.done === 0 && prog0.complete === false, 'progress should show 0 done before outputs');
  fillScores(prep, seats, (s) => scoreFor(s, 7));
  const prog1 = cli(['progress', dir, '00']);
  assert(prog1.scores.done === 4 && prog1.complete === false && prog1.scores.pending.some((p) => p.seat === 'ov-1' && /overall/.test(p.reason)), 'progress should wait for the overall judge after regular judges');
  fillOverall(dir, '00', 7);
  assert(cli(['progress', dir, '00']).complete === true, 'progress should be complete after the overall judge writes its result');
  let ing = cli(['ingest', dir, '00']);
  assert(ing.complete, '00 ingest incomplete');
  const sum00 = read(pj(dir, 'rounds', 'round-00', 'summary.json'));
  assert(sum00.measured && sum00.measured.a11y && sum00.measured.behavior, 'summary.measured missing a11y/behavior');
  ok('ingest 00 (complete + measured indexed)');

  // baseline 00b — identical evidence (images + measured), tiny score variation
  prep = cli(['prepare', dir, '00b']);
  const meta00b = read(pj(dir, 'rounds', 'round-00b', 'round.json'));
  assert(fs.existsSync(pj(meta00b.packages['skill-craft'].dir, 'measured', 'a11y.json')) && fs.existsSync(pj(meta00b.packages['skill-craft'].dir, 'measured', 'behavior.json')), '00b did not inherit measured evidence');
  assert(!fs.existsSync(pj(meta00b.packages['img-a'].dir, 'measured')), '00b leaked measured into image package');
  const m00bRefused = cli(['measure', dir, '00b', '--kind', 'a11y', '--file', pj(tmp, 'a11y-00.json')], true);
  assert(/00b/.test(m00bRefused.err), 'measure on 00b must be refused');
  fillScores(prep, seats, (s) => scoreFor(s, 7, { layout: 0.5 }));
  fillOverall(dir, '00b', 7);
  ing = cli(['ingest', dir, '00b']);
  assert(ing.complete, '00b ingest incomplete');
  const noise = cli(['noise', dir]);
  assert(noise.noise === 1.0, 'expected noise 1.0, got ' + noise.noise);
  const h = (r) => read(pj(dir, 'rounds', `round-${r}`, 'round.json')).evidenceHashes.map((x) => x.sha256).join(',');
  assert(h('00') === h('00b'), '00/00b evidence hashes differ');
  ok('00/00b noise = 1.0 (identical hashes)');

  // 01 — better, keep, but below target
  prep = cli(['prepare', dir, '01', '--evidence', ev01]);
  fillScores(prep, seats, (s) => scoreFor(s, 8));
  fillCompare(dir, '01', prep, 'candidate');
  fillOverall(dir, '01', 8);
  write(pj(tmp, 'a11y-01.json'), { checks: [{ area: 'contrast', item: 'تباين', result: 'pass', evidence: '5.1:1' }] });
  cli(['measure', dir, '01', '--kind', 'a11y', '--file', pj(tmp, 'a11y-01.json'), '--source', 'allyward-browser-audit']);
  ing = cli(['ingest', dir, '01']);
  assert(ing.complete && ing.compare && ing.compare.majorityCandidate, '01 compare should elect candidate');
  const dec01 = cli(['decide', dir, '01', '--changes', 'تحسين التسلسل', '--note', 'جولة أولى']);
  assert(dec01.outcome === 'keep', '01 should be kept');
  const checksFile = pj(tmp, 'checks.json'); write(checksFile, behaviorChecks());
  cli(['behavior', dir, '01', '--file', checksFile]);
  const t01 = cli(['target', dir]);
  assert(!t01.achieved && t01.failures.length, '01 target should fail (8.0 < 8.5)');
  ok('01 keep (blind compare) + target not achieved (8.0 < 8.5)');

  // 02 — worse, revert, kept stays 01
  prep = cli(['prepare', dir, '02', '--evidence', ev02]);
  fillScores(prep, seats, (s) => scoreFor(s, s.id === 'img-a' ? 7 : s.id === 'img-b' ? 6.5 : s.id === 'skill-craft' ? 7.5 : 7));
  fillCompare(dir, '02', prep, 'kept');
  fillOverall(dir, '02', 7);
  ing = cli(['ingest', dir, '02']);
  assert(ing.complete, '02 ingest incomplete');
  const dec02 = cli(['decide', dir, '02', '--changes', 'محاولة سيئة']);
  assert(dec02.outcome === 'revert' && dec02.keptRound === '01', '02 should revert, kept must stay 01');
  ok('02 revert (keptRound stays 01)');

  // 02r — survivor: better scores + a blocker with diacritics
  prep = cli(['prepare', dir, '02r', '--evidence', ev02r]);
  const adj = { layout: 0.5, typography: 0.5, behavior: 0.5, copy_rtl: 0.5 };
  fillScores(prep, seats, (s) => scoreFor(s, 8.5, adj));
  const blockerPath = prep.scoreTasks.find((t) => t.seat === 'skill-beh').output;
  const blockerJudge = read(blockerPath);
  blockerJudge.blockers.push({ criterion: 'copy_rtl', title: 'مَقالٌ إضافي مَقصوص', where: 'src/components/Toast.tsx:1', why: 'النص مش كامل' });
  write(blockerPath, blockerJudge);
  fillCompare(dir, '02r', prep, 'candidate');
  fillOverall(dir, '02r', 8.5);
  ing = cli(['ingest', dir, '02r']);
  assert(ing.complete && ing.blockers === 1, '02r should have exactly one blocker');
  const dec02r = cli(['decide', dir, '02r', '--changes', 'إنقاذ Parts']);
  assert(dec02r.outcome === 'keep' && dec02r.keptRound === '02r', '02r should be kept');
  cli(['behavior', dir, '02r', '--file', checksFile]);
  const t02r = cli(['target', dir]);
  assert(!t02r.achieved && t02r.failures.some((f) => /blocker/.test(f)), 'target 02r should fail due to blocker');
  ok('02r survivor keep + target blocked by active blocker');

  // dismiss with no diacritics and a different alef form (إ → ا)
  cli(['dismiss', dir, '--round', '02r', '--seat', 'skill-beh', '--criterion', 'copy_rtl', '--title', 'مقال اضافي مقصوص', '--reason', 'العنوان مش مقصوص في الصور']);
  const tDone = cli(['target', dir]);
  assert(tDone.achieved === true, 'target should be achieved after dismissal: ' + JSON.stringify(tDone.failures));
  ok('dismiss (diacritics + alef normalized) → target achieved');

  // report (Vue 3 + shadcn-vue + UISet + UI SDK static build in report-app/dist)
  const rep = cli(['report', dir]);
  assert(rep.engine === 'vue', 'report engine should be vue, got: ' + rep.engine);
  const html = fs.readFileSync(rep.report, 'utf8');
  assert(html.includes('<div id="app">') && html.includes('report-data.js') && html.includes('./app/'), 'report HTML should load the built Vue app + report-data.js');
  assert(!html.includes('__OUMARA_REPORT_DATA__') && !html.includes('__TITLE__'), 'placeholders left in report HTML');
  assert(!/type="module"/.test(html) && /<script defer src="\.\/app\/index-[^"]+\.js"><\/script>/.test(html), 'report should use a classic deferred script so file:// works');
  const appDir = pj(dir, 'report', 'app');
  const appJs = fs.existsSync(appDir) ? fs.readdirSync(appDir).find((f) => /^index-.*\.js$/.test(f)) : null;
  assert(appJs && fs.statSync(pj(appDir, appJs)).size > 500000, 'report app bundle missing or too small');
  assert(fs.readdirSync(appDir).some((f) => /\.woff2$/.test(f)), 'report app fonts should be bundled locally');
  assert(fs.existsSync(pj(dir, 'report', 'favicon.svg')), 'report favicon missing');
  const dataJs = fs.readFileSync(pj(dir, 'report', 'report-data.js'), 'utf8');
  const dm = dataJs.match(/^window\.__OUMARA_REPORT__ = ([\s\S]*);\s*$/);
  assert(dm, 'report-data.js should assign window.__OUMARA_REPORT__');
  const data = JSON.parse(dm[1]);
  assert(JSON.stringify(JSON.parse(fs.readFileSync(pj(dir, 'report', 'report-data.json'), 'utf8'))) === JSON.stringify(data), 'report-data.json should match report-data.js');
  const rounds = data.rounds.map((r) => r.round);
  assert(['00', '01', '02', '02r'].every((r) => rounds.includes(r)), 'report rounds missing: ' + rounds.join(','));
  const r00 = data.rounds.find((r) => r.round === '00');
  const r02r = data.rounds.find((r) => r.round === '02r');
  assert(r00.measured && r00.measured.a11y && r00.measured.a11y.data.checks.length === 2, 'report round 00 measured.a11y missing');
  assert(r02r.behavior && r02r.behavior.checks.length === 2, 'report round 02r behavior checks missing');
  assert(rep.copiedFiles > 0 && fs.existsSync(pj(dir, 'report', 'assets', 'rounds')), 'report gallery assets missing');
  const doc = cli(['doctor']);
  assert(doc.reportDistOk === true, 'doctor should report reportDistOk=true');
  ok('report (Vue dist, report-data.js/json, rounds 00/01/02/02r, measured, behavior, doctor dist check)');

  // cleanup-info / cleanup (temp only, with explicit --yes; report assets stay)
  const cinfo = cli(['cleanup-info', dir]);
  assert(cinfo.categories.temp.files > 0 && cinfo.categories.reportAssets.files > 0 && cinfo.reclaimable.bytes > 0, 'cleanup-info should report temp & report assets');
  const crefuse = cli(['cleanup', dir, '--scope', 'temp'], true);
  assert(/--yes/.test(crefuse.err || crefuse), 'cleanup without --yes must be refused');
  const cdel = cli(['cleanup', dir, '--scope', 'temp', '--yes']);
  assert(cdel.removed.files > 0 && !fs.existsSync(pj(dir, 'judging')) && fs.existsSync(pj(dir, 'report', 'assets')), 'cleanup temp should remove judging but keep report assets');
  ok('cleanup-info (size/count) + cleanup temp (confirm required, report assets kept)');
}

// ===========================================================================
// Scenario 2 — review mode + pending, and identical-evidence refusal
// ===========================================================================
function scenarioReviewAndEdge() {
  // --- review mode ---
  const baseScope = { surfaces: [{ id: 'home', name: 'الرئيسية' }, { id: 'cart', name: 'السلة' }], viewports: ['mobile'], themes: ['light'], states: ['default', 'save'], locales: ['ar'] };
  const cfgReview = {
    slug: 'selftest-review', title: 'مراجعة تجريبية', runType: 'review', panel: 'image',
    productBrief: 'منتج تجريبي', scope: baseScope, project: { baseUrl: 'http://127.0.0.1:1/' },
    target: 7, floorOffset: 1.5, maxRounds: 6,
    seats: [{ id: 'img-r', kind: 'image', label: 'R', model: 'x/y' }],
  };
  const cfgRP = pj(tmp, 'cfg-review.json'); write(cfgRP, cfgReview);
  const dirR = pj(tmp, 'council-review');
  cli(['init', dirR, '--config', cfgRP]);
  const evR = makeEvidence('review', [[100, 100, 40], [120, 60, 90]]);
  const prepR = cli(['prepare', dirR, '00', '--evidence', evR]);
  let ing = cli(['ingest', dirR, '00']);
  assert(!ing.complete && ing.pending.some((p) => p.seat === 'img-r'), 'review ingest should be pending before judge output');
  ok('review prepare + pending before judge output');
  write(prepR.scoreTasks[0].output, scoreFor({ id: 'img-r', owns: CRITERIA_PANEL, kind: 'image', label: 'R' }, 8));
  fillOverall(dirR, '00', 8);
  ing = cli(['ingest', dirR, '00']);
  assert(ing.complete, 'review ingest should complete');
  const stR = cli(['status', dirR]);
  assert(/report/.test(stR.next), 'review status should advance to report after complete ingest, got: ' + stR.next);
  const tR0 = cli(['target', dirR, '--round', '00']);
  assert(tR0.achieved === true && tR0.behaviorPass === 'missing', 'review default should not require Behavior pass: ' + JSON.stringify(tR0.failures));
  ok('review default: behavior optional + status advances + target achieved');
  const checksR = pj(tmp, 'checks-review.json'); write(checksR, behaviorChecks());
  cli(['behavior', dirR, '00', '--file', checksR]);
  const tR = cli(['target', dirR, '--round', '00']);
  assert(tR.achieved === true, 'review target should stay achieved after behavior pass: ' + JSON.stringify(tR.failures));
  ok('review behavior pass recorded + target still achieved');
  const repR = cli(['report', dirR]);
  const dataJsR = fs.readFileSync(pj(dirR, 'report', 'report-data.js'), 'utf8');
  const dR = JSON.parse(dataJsR.match(/^window\.__OUMARA_REPORT__ = ([\s\S]*);\s*$/)[1]);
  assert(dR.rounds.length === 1 && dR.meta.achieved === true, 'review report should have 1 achieved round');
  assert(fs.existsSync(repR.report) && fs.existsSync(pj(dirR, 'report', 'app')), 'review report files missing');
  ok('review report works with a single round');

  // --- climb edge: identical evidence before decide must be refused ---
  const cfgC = {
    slug: 'selftest-climb-edge', title: 'كلايمب تجريبي', runType: 'climb', panel: 'image',
    productBrief: 'منتج تجريبي', scope: baseScope, project: { baseUrl: 'http://127.0.0.1:1/' },
    target: 8, floorOffset: 1.5, maxRounds: 3,
    seats: [{ id: 'img-e', kind: 'image', label: 'E', model: 'x/y', compare: true }],
  };
  const cfgCP = pj(tmp, 'cfg-climb.json'); write(cfgCP, cfgC);
  const dirC = pj(tmp, 'council-climb');
  cli(['init', dirC, '--config', cfgCP]);
  const evC = makeEvidence('climb-0', [[140, 140, 40], [160, 80, 100]]);
  const owns = CRITERIA_PANEL;
  const seatC = { id: 'img-e', kind: 'image', label: 'E', owns };
  let prep = cli(['prepare', dirC, '00', '--evidence', evC]);
  write(prep.scoreTasks[0].output, scoreFor(seatC, 7));
  fillOverall(dirC, '00', 7);
  cli(['ingest', dirC, '00']);
  prep = cli(['prepare', dirC, '00b']);
  write(prep.scoreTasks[0].output, scoreFor(seatC, 7.5));
  fillOverall(dirC, '00b', 7.5);
  cli(['ingest', dirC, '00b']);
  const nC = cli(['noise', dirC]);
  assert(nC.noise === 1.0, 'edge baseline noise should be 1.0');
  ok('climb baseline 00/00b + noise = 1.0');

  prep = cli(['prepare', dirC, '01', '--evidence', evC]); // SAME evidence as kept round 00
  write(prep.scoreTasks[0].output, scoreFor(seatC, 9));
  fillCompare(dirC, '01', prep, 'candidate');
  fillOverall(dirC, '01', 9);
  cli(['ingest', dirC, '01']);
  const err = cli(['decide', dirC, '01'], true);
  assert(/مطابقة/.test(err.err), 'expected identical-evidence rejection mentioning مطابقة, got: ' + err.err);
  ok('decide refuses identical evidence (stderr mentions مطابقة)');

  // --- dual panel: overall_look must reach the target itself (stricter than the floor)
  const projD = makeProject('dual-overall');
  const cfgDual = {
    slug: 'selftest-dual-overall', title: 'دوال تجريبي', runType: 'review', panel: 'dual',
    productBrief: 'منتج تجريبي', scope: baseScope, project: { root: projD.replace(/\\/g, '/') },
    target: 8, floorOffset: 1.5, maxRounds: 2,
    seats: [
      { id: 'img-d', kind: 'image', label: 'ImgD', model: 'x/y', compare: false },
      { id: 'sk-d', kind: 'skill', label: 'SkillD', skills: ['ui-polish'], owns: CRITERIA_PANEL },
    ],
  };
  const cfgDualP = pj(tmp, 'cfg-dual-overall.json'); write(cfgDualP, cfgDual);
  const dirD = pj(tmp, 'council-dual-overall');
  cli(['init', dirD, '--config', cfgDualP]);
  const prepD = cli(['prepare', dirD, '00', '--evidence', evC]);
  write(prepD.scoreTasks.find((t) => t.seat === 'img-d').output, scoreFor({ id: 'img-d', kind: 'image', label: 'ImgD', owns: CRITERIA_PANEL }, 8.5));
  write(prepD.scoreTasks.find((t) => t.seat === 'sk-d').output, scoreFor({ id: 'sk-d', kind: 'skill', label: 'SkillD', owns: CRITERIA_PANEL }, 8.5));
  attachGate(dirD, '00', []);
  fillOverall(dirD, '00', 7.5);
  const ingD = cli(['ingest', dirD, '00']);
  assert(ingD.complete === true, 'dual review ingest complete');
  const tDlow = cli(['target', dirD, '--round', '00']);
  assert(tDlow.achieved === false && tDlow.failures.some((f) => /الشكل العام/.test(f)), 'dual should require overall_look >= target itself, got: ' + JSON.stringify(tDlow.failures));
  const roundD = read(pj(dirD, 'rounds', 'round-00', 'round.json'));
  write(roundD.packages['ov-1'].output, overallResult('ov-1', 8.5));
  cli(['ingest', dirD, '00']);
  const tDok = cli(['target', dirD, '--round', '00']);
  assert(tDok.achieved === true && tDok.overallLook.mean === 8.5 && tDok.overallLook.requiredForDual === 8, 'dual target passes once overall_look reaches the target itself (weighted mean included)');
  ok('rubric 3.0 dual rule: overall_look must be >= target itself (weight ×2 in headline)');
}

// ===========================================================================
// Scenario 3 — resume from exact step + existing councils (continue / reset / new copy)
// ===========================================================================
function scenarioResumeAndExisting() {
  const proj = pj(tmp, 'resume-proj');
  const councilsRoot = pj(proj, '.oumara', 'ui-rating');
  const dir = pj(councilsRoot, 'resume-demo');
  const scope = { surfaces: [{ id: 'home', name: 'الرئيسية' }, { id: 'cart', name: 'السلة' }], viewports: ['mobile'], themes: ['light'], states: ['default'], locales: ['ar'] };
  const cfg = {
    slug: 'resume-demo', title: 'استكمال تجريبي', runType: 'climb', panel: 'image',
    productBrief: 'منتج تجريبي لاختبار الاستكمال.', project: { baseUrl: 'http://127.0.0.1:1/' }, scope,
    target: 8, floorOffset: 1.5, maxRounds: 4, pauseAfterLosses: 2, noiseFloor: 1,
    seats: [{ id: 'img-r', kind: 'image', label: 'R', model: 'x/y', compare: true }],
  };
  const cfgPath = pj(tmp, 'cfg-resume.json'); write(cfgPath, cfg);
  const first = cli(['init', dir, '--config', cfgPath]);
  assert(first.newCopy === false, 'first init should not be a copy');
  const seatR = { id: 'img-r', kind: 'image', label: 'R', owns: CRITERIA_PANEL };
  const seats = [seatR];

  // 1) resume baseline 00 judging (partial) → ingest → 00b → noise
  let st = cli(['status', dir]);
  assert(st.stage === 'baseline-00-not-started', 'fresh status stage: ' + st.stage);
  const evR0 = makeEvidence('resume-r00', [[15, 40, 90]]);
  let prep = cli(['prepare', dir, '00', '--evidence', evR0]);
  st = cli(['status', dir]);
  assert(st.stage === 'baseline-00-judging' && st.inProgress && st.inProgress.round === '00' && st.inProgress.scores.pending.length === 2, 'status should resume baseline 00 judging (regular + overall seats): ' + JSON.stringify({ stage: st.stage, inProgress: st.inProgress }));
  assert(/ingest 00/.test(st.next) && /R/.test(st.next), 'baseline 00 judging next should mention pending seat + ingest: ' + st.next);
  const prog00 = cli(['progress', dir, '00']);
  assert(prog00.ok && prog00.scores.pending.length === 2 && prog00.complete === false, 'progress should still work after refactor');

  fillScores(prep, seats, (s) => scoreFor(s, 7));
  st = cli(['status', dir]);
  assert(st.stage === 'baseline-00-judging' && st.inProgress.scores.pending.length === 1 && /overall/.test(st.next), 'status after regular outputs should point at the overall command: ' + JSON.stringify({ stage: st.stage, next: st.next }));
  fillOverall(dir, '00', 7);
  st = cli(['status', dir]);
  assert(st.stage === 'baseline-00-judging' && st.inProgress.scores.pending.length === 0 && /ingest 00/.test(st.next), 'status after all 00 outputs should point at ingest 00: ' + JSON.stringify({ stage: st.stage, next: st.next }));
  cli(['ingest', dir, '00']);
  st = cli(['status', dir]);
  assert(st.stage === 'baseline-00b-not-started' && /00b/.test(st.next) && /noise/.test(st.next), 'status after ingest 00 should point at 00b: ' + JSON.stringify({ stage: st.stage, next: st.next }));

  prep = cli(['prepare', dir, '00b']);
  fillScores(prep, seats, (s) => scoreFor(s, 7.5));
  fillOverall(dir, '00b', 7.5);
  st = cli(['status', dir]);
  assert(st.stage === 'baseline-00b-judging' && st.inProgress.round === '00b' && st.inProgress.scores.pending.length === 0 && /ingest 00b/.test(st.next), 'status 00b after outputs should point at ingest 00b: ' + JSON.stringify({ stage: st.stage, next: st.next }));
  cli(['ingest', dir, '00b']);
  st = cli(['status', dir]);
  assert(st.stage === 'noise-pending' && /noise/.test(st.next), 'status before noise should point at noise: ' + JSON.stringify({ stage: st.stage, next: st.next }));
  cli(['noise', dir]);
  st = cli(['status', dir]);
  assert(st.stage === 'next-round' && /01/.test(st.next) && st.achieved === false, 'status after noise should point at round 01: ' + JSON.stringify({ stage: st.stage, next: st.next }));

  // 2) resume candidate round: partial scores → partial compare → ingest → decide → behavior → achieved
  const evR1 = makeEvidence('resume-r01', [[40, 90, 140]]);
  prep = cli(['prepare', dir, '01', '--evidence', evR1]);
  st = cli(['status', dir]);
  assert(st.stage === 'candidate-judging' && st.inProgress.round === '01' && st.inProgress.scores.pending.length === 2 && st.inProgress.compare.pending.length === 1, 'status should resume candidate 01 before judge outputs: ' + JSON.stringify({ stage: st.stage, inProgress: st.inProgress }));
  assert(/ingest 01/.test(st.next) && /مقارنة عمياء/.test(st.next), 'candidate 01 next should mention compare + ingest: ' + st.next);
  fillScores(prep, seats, (s) => scoreFor(s, 8.5)); // regular scores only; overall + compare still pending
  st = cli(['status', dir]);
  assert(st.stage === 'candidate-judging' && st.inProgress.scores.pending.length === 1 && st.inProgress.compare.pending.length === 1 && /مقارنة عمياء/.test(st.next) && /overall/.test(st.next), 'status should flag pending overall + blind compare: ' + JSON.stringify({ stage: st.stage, next: st.next }));
  fillOverall(dir, '01', 8.5);
  st = cli(['status', dir]);
  assert(st.stage === 'candidate-judging' && st.inProgress.scores.pending.length === 0 && st.inProgress.compare.pending.length === 1 && /مقارنة عمياء/.test(st.next), 'status should flag pending blind compare only: ' + JSON.stringify({ stage: st.stage, next: st.next }));
  fillCompare(dir, '01', prep, 'candidate');
  st = cli(['status', dir]);
  assert(st.stage === 'candidate-ingest' && /ingest 01/.test(st.next) && /decide 01/.test(st.next), 'status after outputs should point at ingest then decide: ' + JSON.stringify({ stage: st.stage, next: st.next }));
  cli(['ingest', dir, '01']);
  st = cli(['status', dir]);
  assert(st.stage === 'candidate-decide' && /decide 01/.test(st.next), 'status after ingest should point at decide 01: ' + JSON.stringify({ stage: st.stage, next: st.next }));
  cli(['decide', dir, '01', '--changes', 'تحسين تجريبي']);
  st = cli(['status', dir]);
  assert(st.stage === 'behavior-pending' && /behavior/.test(st.next) && /01/.test(st.next), 'status after keep should point at behavior pass: ' + JSON.stringify({ stage: st.stage, next: st.next }));
  const chk = pj(tmp, 'checks-resume.json'); write(chk, behaviorChecks());
  cli(['behavior', dir, '01', '--file', chk]);
  st = cli(['status', dir]);
  assert(st.stage === 'achieved' && st.achieved === true && /report/.test(st.next), 'status after behavior should mark achieved + report: ' + JSON.stringify({ stage: st.stage, achieved: st.achieved, next: st.next }));
  ok('status resumes from exact step (baseline 00/00b, noise, judging/compare, ingest, decide, behavior, achieved)');

  // 3) existing councils discovery + guard
  const list1 = cli(['councils', proj]);
  assert(list1.count === 1 && list1.councils[0].slug === 'resume-demo' && list1.councils[0].stage === 'achieved' && list1.councils[0].keptRound === '01' && list1.councils[0].hasReport === false, 'councils discovery mismatch: ' + JSON.stringify(list1.councils));
  assert(typeof list1.question === 'string' && /تكمّل/.test(list1.question) && /new-copy/.test(list1.question), 'councils should include the 3-way user question');
  const listByDir = cli(['councils', dir]);
  assert(listByDir.count >= 1 && listByDir.councils[0].dir === dir, 'councils should also accept a council dir path');
  const guard = cli(['init', dir, '--config', cfgPath], true);
  assert(/state\.json/.test(guard.err) && /--new-copy/.test(guard.err) && /reset/.test(guard.err), 're-init on existing council must explain continue/reset/new-copy: ' + guard.err);
  const conflict = cli(['init', dir, '--config', cfgPath, '--force', '--new-copy'], true);
  assert(/--force/.test(conflict.err) && /--new-copy/.test(conflict.err), '--force + --new-copy must be refused');
  const oldStateBefore = read(pj(dir, 'state.json'));
  ok('councils discovery (count/stage/next/question) + init guard on existing council');

  // 4) new copy keeps the old council untouched and picks <dir>-2 with a fresh slug
  const cp = cli(['init', dir, '--config', cfgPath, '--new-copy']);
  const dir2 = dir + '-2';
  assert(cp.newCopy === true && cp.dir === dir2 && cp.keptExisting === dir && cp.copySuffix === 2, 'new-copy output mismatch: ' + JSON.stringify({ dir: cp.dir, newCopy: cp.newCopy, keptExisting: cp.keptExisting, copySuffix: cp.copySuffix }));
  assert(read(pj(dir2, 'config.json')).slug === 'resume-demo-2', 'new copy slug should match its suffix');
  assert(read(pj(dir2, 'state.json')).rounds.length === 0 && read(pj(dir2, 'state.json')).keptRound === null, 'new copy should start with a fresh state');
  assert(read(pj(dir, 'state.json')).keptRound === '01' && read(pj(dir, 'state.json')).rounds.length === oldStateBefore.rounds.length, 'old council state must stay untouched after new-copy');
  assert(cli(['status', dir2]).stage === 'baseline-00-not-started', 'new copy should start at baseline 00');
  assert(cli(['councils', proj]).count === 2, 'councils should list old + new copy');
  ok('init --new-copy keeps old untouched and creates <dir>-2 with fresh state + slug');

  // 5) reset requires --yes; init --force wipes council dirs only
  const resetRefused = cli(['reset', dir2], true);
  assert(/--yes/.test(resetRefused.err) && fs.existsSync(dir2), 'reset without --yes must refuse and keep files');
  const resetOk = cli(['reset', dir2, '--yes']);
  assert(resetOk.ok && !fs.existsSync(dir2) && fs.existsSync(dir), 'reset --yes should remove only the target council');
  const notCouncil = pj(tmp, 'random-folder');
  write(pj(notCouncil, 'hello.txt'), { hi: true });
  const resetBad = cli(['reset', notCouncil, '--yes'], true);
  assert(/مش مجلس/.test(resetBad.err) && fs.existsSync(pj(notCouncil, 'hello.txt')), 'reset must refuse non-council folders');
  const forceBad = cli(['init', notCouncil, '--config', cfgPath, '--force'], true);
  assert(/مش مجلس/.test(forceBad.err) && fs.existsSync(pj(notCouncil, 'hello.txt')), 'init --force must refuse folders that are not councils');
  write(pj(dir, 'marker.txt'), { stale: true });
  const forced = cli(['init', dir, '--config', cfgPath, '--force']);
  assert(forced.reset && forced.reset.files > 0 && !fs.existsSync(pj(dir, 'marker.txt')), 'init --force should wipe old council contents first');
  assert(read(pj(dir, 'state.json')).rounds.length === 0 && cli(['status', dir]).stage === 'baseline-00-not-started', 'init --force should leave a clean fresh council');
  ok('reset guard (--yes, council only) + init --force wipes only old council dirs');
}

// ===========================================================================
// Scenario 4 — quick mode: one judge per indicator, skill choice once per round,
// isolated per-skill requests, decimal mean, merged suggestions, quick report
// ===========================================================================
function quickConfig(proj, overrides = {}) {
  return {
    schema: 'oumara-ui-rating/config@1', slug: 'quick-skill', title: 'تقييم الوضع السريع',
    runType: 'climb', panel: 'skill', mode: 'quick',
    productBrief: 'متجر تجريبي لتقييم الوضع السريع.',
    project: { root: proj, baseUrl: 'http://127.0.0.1:1/', runCommand: 'noop' },
    scope: {
      surfaces: [{ id: 'home', name: 'الرئيسية' }, { id: 'cart', name: 'السلة' }],
      viewports: ['mobile', 'web'], themes: ['light'], states: ['default'], locales: ['ar'], includeBehavior: true,
    },
    target: 8.5, floorOffset: 1.5, maxRounds: 3, pauseAfterLosses: 2, noiseFloor: 1.0,
    requireBehaviorPass: true, checkpoint: 'auto',
    judgeModel: { provider: 'opencode-go', model: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash 1214 (paid)' },
    workerModels: ['opencode-go/hy4-flash', 'opencode-go/subq-savant-1.4-free'],
    captureModels: ['opencode/hy4-flash-free', 'opencode/flint-v1.1-free'],
    protected: [], overrides: ['مفيش خصم على prefers-reduced-motion'],
    seats: [
      { id: 'craft', kind: 'skill', label: 'Craft', connector: 'subagent', skills: ['ui-polish', 'design-tokens', 'ui-ux-pro-max'], owns: ['layout', 'typography', 'color_theme', 'consistency'] },
      { id: 'beh', kind: 'skill', label: 'Behavior', connector: 'subagent', skills: ['ux-check', 'motion'], owns: ['behavior', 'affordance'] },
      { id: 'ar', kind: 'skill', label: 'Arabic', connector: 'subagent', skills: ['arabic-ui', 'rtl-ui', 'ux-writing'], owns: ['copy_rtl'] },
      { id: 'acc', kind: 'skill', label: 'Access', connector: 'subagent', skills: ['mobile-native', 'allyward'], owns: ['a11y', 'responsive'] },
    ],
    ...overrides,
  };
}
function groupPoolFor(pools, keys) {
  const out = [];
  for (const k of keys) for (const s of pools[k] || []) if (!out.includes(s)) out.push(s);
  return out;
}
function writeQuickChoices(prep, pools, { singleGroups = [], twoPerCrit = true } = {}) {
  for (const t of prep.choiceTasks) {
    const pool = groupPoolFor(pools, t.criteria);
    const skills = singleGroups.includes(t.group) || !twoPerCrit || pool.length < 2 ? [pool[0]] : [pool[0], pool[1]];
    write(t.output, { schema: 'oumara-ui-rating/skill-choice@1', criteria: t.criteria, skills, reason: 'اختيار تجربة' });
  }
}
function writeQuickSkillResults(tasks, { high = 8.5, low = 8, singleScore = 7.5, suggestionFor = null } = {}) {
  const perGroup = {};
  for (const t of tasks) (perGroup[t.group] ||= []).push(t);
  for (const arr of Object.values(perGroup)) {
    arr.forEach((t, i) => {
      const score = arr.length === 1 ? singleScore : i === 0 ? high : low;
      const scores = {};
      for (const crit of t.criteria) {
        const suggestion = suggestionFor ? suggestionFor(crit, t.skill, i, arr.length) : `اقتراح ${t.skill} لـ ${crit}`;
        scores[crit] = {
          score, note: `ملاحظة ${t.skill} على ${crit}`, suggestion, evidence: ['src/App.tsx:1'], confidence: 'high',
        };
      }
      write(t.output, {
        schema: 'oumara-ui-rating/skill-score@1', criteria: t.criteria, skill: t.skill, scores,
        blockers: [], gaps: [], impeccable: { ...QUICK_IMPECCABLE, findings: [] },
      });
    });
  }
}
function scenarioQuickMode() {
  const proj = makeProject('shop-quick');
  const ev00 = makeEvidence('q-r00', [[25, 35, 70], [45, 65, 95]]);
  const ev01 = makeEvidence('q-r01', [[35, 85, 125], [55, 125, 155]]);
  const dir = pj(tmp, 'councils', 'quick-skill');
  const cfgPath = pj(tmp, 'configs', 'quick-skill.json');
  write(cfgPath, quickConfig(proj));
  const init = cli(['init', dir, '--config', cfgPath]);
  assert(init.mode === 'quick' && init.quickPools.layout.length === 3 && !('overall_look' in init.quickPools), 'init should expose quick mode + pools for the 9 panel indicators only');
  assert(init.judgeModel && init.judgeModel.label === 'DeepSeek V4.1 Flash 1214 (paid)', 'init should expose the configured judgeModel');
  assert(JSON.stringify((init.workerModels || []).map((m) => m.ref)) === JSON.stringify(['opencode-go/hy4-flash', 'opencode-go/subq-savant-1.4-free']), 'init should expose workerModels with provider/model refs');
  assert(JSON.stringify((init.captureModels || []).map((m) => m.ref)) === JSON.stringify(['opencode/hy4-flash-free', 'opencode/flint-v1.1-free']), 'init should expose captureModels with provider/model refs');
  assert(init.indicatorsPerJudge === 2, 'quick mode default indicatorsPerJudge must be 2');
  assert(init.quickGroups.length === 5, '9 panel indicators with 2 per judge must produce 5 groups (4 pairs + 1 single)');
  assert(JSON.stringify(init.quickGroups.map((g) => g.criteria)) === JSON.stringify([['layout', 'responsive'], ['typography', 'copy_rtl'], ['color_theme', 'consistency'], ['behavior', 'affordance'], ['a11y']]), 'default groups must follow affinity + leave a11y as the single group: ' + JSON.stringify(init.quickGroups.map((g) => g.criteria)));
  assert(init.overallSeats && init.overallSeats.length === 1 && init.overallSeats[0].id === 'ov-1', 'quick init should expose the automatic overall_look judge');
  ok('quick init: indicatorsPerJudge=2 default, 5 groups over the 9 panel indicators, judgeModel + overall judge exposed');

  // --- baseline 00: prepare -> choice judges -> expand -> independent skill requests -> ingest
  const prep00 = cli(['prepare', dir, '00', '--evidence', ev00]);
  assert(prep00.mode === 'quick' && prep00.choiceTasks.length === 5, 'quick prepare should create 5 choice tasks for 5 indicator groups');
  assert(prep00.choiceTasks.every((t) => Array.isArray(t.criteria) && t.criteria.length >= 1 && t.criteria.length <= 2), 'each choice task must carry its group criteria (1–2)');
  assert(prep00.overallPending === true && prep00.overallSeats.length === 1 && prep00.overallSeats[0].seat === 'ov-1', 'quick prepare should list the pending overall_look judge package');
  assert(prep00.choiceTasks.every((t) => t.model === 'opencode-go/deepseek-v4.1-flash'), 'quick choice tasks must carry config.judgeModel as provider/model');
  assert(prep00.scoreTasks.length === 0, 'skill-only quick prepare has no image score tasks');
  assert(fs.existsSync(pj(prep00.choiceTasks[0].packageDir, 'impeccable', 'gate.json')), 'shared quality gate must be copied into every quick choice package');
  assert(cli(['status', dir]).inProgress.phase === 'choice', 'status should show choice phase');
  const beforeChoices = cli(['ingest', dir, '00']);
  assert(beforeChoices.complete === false && beforeChoices.pending.filter((p) => String(p.seat).startsWith('q-skill-')).length === 5 && beforeChoices.pending.some((p) => p.seat === 'ov-1'), 'ingest before choices should be pending for all 5 groups + overall judge');

  // measure BEFORE expand: measured must flow into later skill packages
  const a11yFile = pj(tmp, 'quick-a11y.json');
  write(a11yFile, { source: 'selftest', summary: 'a11y', checks: [{ area: 'contrast', item: 'نص', result: 'pass', evidence: '.x' }] });
  cli(['measure', dir, '00', '--kind', 'a11y', '--file', a11yFile, '--source', 'selftest']);

  // every group judge answers the once-per-round question; the a11y+responsive group picks ONE skill only
  writeQuickChoices(prep00, init.quickPools, { singleGroups: ['a11y'] });
  const progExpand = cli(['progress', dir, '00']);
  assert(progExpand.mode === 'quick' && progExpand.phase === 'expand', 'progress should ask for expand after all choices are in');
  assert(cli(['status', dir]).inProgress.phase === 'expand', 'status should point to expand phase');

  const exp00 = cli(['expand', dir, '00']);
  const expectedTasks = 4 * 2 + 1;
  assert(exp00.skillTasks.length === expectedTasks && exp00.generated === expectedTasks, `expand should create ${expectedTasks} independent skill tasks (got ${exp00.skillTasks.length})`);
  assert(exp00.skillTasks.every((t) => t.model === 'opencode-go/deepseek-v4.1-flash'), 'quick skill tasks must carry config.judgeModel');
  assert(exp00.skillTasks.every((t) => t.criteria.length >= 1 && t.criteria.length <= 2), 'each independent skill task must cover its group of 1–2 indicators');
  const expAgain = cli(['expand', dir, '00']);
  assert(expAgain.generated === 0 && expAgain.skillTasks.length === expectedTasks, 'expand should be idempotent');
  const firstTask = exp00.skillTasks[0];
  const firstPkg = firstTask.packageDir;
  assert(fs.existsSync(pj(firstPkg, 'measured', 'a11y.json')), 'measured attached before expand must be in every skill package');
  const taskMd = fs.readFileSync(firstTask.task, 'utf8');
  assert(taskMd.includes(firstTask.skill) && taskMd.includes('"layout"') && taskMd.includes('"responsive"') && taskMd.includes('مستقل'), 'skill task must be isolated + single-skill + both group criteria');
  assert(taskMd.includes('استثناء العزل الوحيد') && taskMd.includes('SKILL.md') && !/\{\{SKILL_PATH\}\}/.test(taskMd), 'quick skill task must include the own-skill read exception + resolved skill path');
  assert(cli(['status', dir]).inProgress.phase === 'skills', 'status should show skills phase after expand');

  // measure AFTER expand: must also be copied into already-generated skill packages
  const behFile = pj(tmp, 'quick-behavior.json');
  write(behFile, { source: 'selftest', summary: 'behavior', checks: [{ area: 'keyboard', item: 'Tab', result: 'pass', evidence: 'kbd' }] });
  const measAfter = cli(['measure', dir, '00', '--kind', 'behavior', '--file', behFile, '--source', 'selftest']);
  assert(measAfter.inJudgePackages.length === expectedTasks + 1 && fs.existsSync(pj(firstPkg, 'measured', 'behavior.json')) && fs.existsSync(pj(read(pj(dir, 'rounds', 'round-00', 'round.json')).packages['ov-1'].dir, 'measured', 'behavior.json')), 'measure after expand must copy into all expanded skill packages + the overall judge package');

  // partial skill results -> pending lists the missing group only
  writeQuickSkillResults(exp00.skillTasks.slice(1), {
    high: 8, low: 8, singleScore: 8, suggestionFor: (crit, skill) => `اقتراح ${skill} لـ ${crit}`,
  });
  const partial = cli(['ingest', dir, '00']);
  assert(partial.complete === false && partial.pending.filter((p) => String(p.seat).startsWith('q-skill-')).length === 1 && partial.pending.some((p) => p.seat === 'ov-1'), 'quick ingest should wait for the missing group skill result + overall judge');
  // a complete-looking result missing the mandatory impeccable block must be rejected
  writeQuickSkillResults([exp00.skillTasks[0]], { high: 8, low: 8, singleScore: 8, suggestionFor: (crit, skill) => `اقتراح ${skill} لـ ${crit}` });
  const noImp = read(exp00.skillTasks[0].output);
  delete noImp.impeccable;
  write(exp00.skillTasks[0].output, noImp);
  const rejected = cli(['ingest', dir, '00']);
  assert(rejected.complete === false && rejected.pending.some((p) => String(p.seat).startsWith('q-skill-') && /impeccable/.test(p.reason)), 'ingest must reject a skill result missing the mandatory impeccable block: ' + JSON.stringify(rejected.pending));
  // finish all skill results with tailored scores/suggestions:
  // groups with 2 skills: each criterion = (8.5 + 8.0) / 2 = 8.25; the single-skill group (a11y) = 7.5
  // layout: both skills give the SAME suggestion (merge to 1 with 2 sources); responsive: distinct suggestions stay 2
  writeQuickSkillResults(exp00.skillTasks, {
    high: 8.5, low: 8, singleScore: 7.5,
    suggestionFor: (crit, skill, i) => crit === 'layout' ? 'وحّد أحجام العناوين في سلم واضح'
      : crit === 'responsive' ? `إصلاح ${i === 0 ? 'المسافات الرأسية' : 'محاذاة الشبكة'} (${skill})`
      : `اقتراح ${skill} لـ ${crit}`,
  });
  const overallPending00 = cli(['ingest', dir, '00']);
  assert(overallPending00.complete === false && overallPending00.pending.some((p) => p.seat === 'ov-1'), 'quick ingest should stay pending until overall_look result arrives');
  fillOverall(dir, '00', 8.5);
  const ing00 = cli(['ingest', dir, '00']);
  assert(ing00.complete === true && ing00.mode === 'quick', 'quick ingest 00 should complete');
  // weighted headline = (2×8.5 + 8×8.25 + 7.5)/11 = 8.23
  assert(ing00.headline === 8.23, `quick weighted mean expected 8.23 ((2×8.5+8×8.25+7.5)/11), got ${ing00.headline}`);
  const sum00 = read(pj(dir, 'rounds', 'round-00', 'summary.json'));
  assert(sum00.indicators.layout.mean === 8.25 && sum00.indicators.a11y.mean === 7.5 && sum00.indicators.overall_look.mean === 8.5, 'indicator means must be decimal averages (overall_look weighted ×2 in headline)');
  assert(sum00.seats.length === 6 && sum00.seats.filter((s) => s.kind === 'skill').length === 5 && sum00.seats.filter((s) => s.kind === 'overall').length === 1, 'quick summary should have 5 skill group units + 1 overall judge unit');
  const detH = read(pj(dir, 'rounds', 'round-00', 'judges', 'q-skill-layout-responsive.json'));
  const lScore = detH.scores.layout, rScore = detH.scores.responsive;
  assert(lScore.score === 8.25 && rScore.score === 8.25 && lScore.bySkill.length === 2 && rScore.bySkill.length === 2, 'group judge detail must keep both criteria and both skill results');
  assert(lScore.mergedSuggestions.length === 1 && lScore.mergedSuggestions[0].sources.length === 2, 'duplicate suggestions must be merged with both sources');
  assert(rScore.mergedSuggestions.length === 2, 'distinct suggestions must stay separate');
  assert(read(pj(dir, 'rounds', 'round-00', 'judges', 'q-skill-a11y.json')).scores.a11y.bySkill.length === 1, 'single-skill group choice should remain one skill result per criterion');
  ok('quick prepare/choice/expand/measure/ingest (grouped 1–2 panel indicators per judge, decimal mean, per-skill results, merged advice, overall_look weight ×2)');

  // --- baseline 00b repeats the same quick pipeline; noise uses decimal deltas
  const prepB = cli(['prepare', dir, '00b']);
  assert(prepB.choiceTasks.length === 5 && prepB.scoreTasks.length === 0, 'quick 00b prepare should recreate 5 group choice tasks');
  writeQuickChoices(prepB, init.quickPools, { singleGroups: ['a11y'] });
  const expB = cli(['expand', dir, '00b']);
  assert(fs.existsSync(pj(expB.skillTasks[0].packageDir, 'measured', 'a11y.json')), '00b must inherit measured evidence from 00');
  assert(fs.existsSync(pj(read(pj(dir, 'rounds', 'round-00b', 'round.json')).packages['ov-1'].dir, 'measured', 'a11y.json')), '00b overall_look package must inherit measured evidence from 00');
  writeQuickSkillResults(expB.skillTasks, {
    high: 8.5, low: 8, singleScore: 7.5,
    suggestionFor: (crit, skill, i) => crit === 'layout' ? 'وحّد أحجام العناوين في سلم واضح'
      : crit === 'responsive' ? `إصلاح ${i === 0 ? 'المسافات الرأسية' : 'محاذاة الشبكة'} (${skill})`
      : `اقتراح ${skill} لـ ${crit}`,
  });
  fillOverall(dir, '00b', 8.5);
  const ingB = cli(['ingest', dir, '00b']);
  assert(ingB.complete === true && ingB.headline === 8.23, 'quick 00b headline should match 00 (8.23)');
  const nz = cli(['noise', dir]);
  assert(nz.noise === 1 && nz.maxDelta === 0 && read(pj(dir, 'state.json')).keptRound === '00', 'quick noise should use floor 1.0 with identical scores');
  ok('quick 00b recheck + noise (decimal precision, weighted overall_look, kept round 00)');

  // --- candidate 01: all 5 groups use 2 skills → every indicator 8.75 → keep → gate P1 blocks target until dismissed
  const prep01 = cli(['prepare', dir, '01', '--evidence', ev01]);
  attachGate(dir, '01', [{ id: 'A1', severity: 'P1', source: 'audit', where: 'src/App.vue:1', what: 'مشكلة تجربة P1 اختبارية', fix: 'إصلاحها' }]);
  assert(fs.existsSync(pj(exp00.skillTasks[0].packageDir, 'impeccable', 'gate.json')), 'gate must be copied into already-expanded skill packages');
  writeQuickChoices(prep01, init.quickPools, { singleGroups: [] });
  const exp01 = cli(['expand', dir, '01']);
  assert(exp01.skillTasks.length === 10, 'candidate quick round should create 10 independent skill tasks (5 groups × 2 skills)');
  writeQuickSkillResults(exp01.skillTasks, { high: 9, low: 8.5, singleScore: 8.5, suggestionFor: (crit, skill) => `تحسين ${skill} لمؤشر ${crit}` });
  fillOverall(dir, '01', 9);
  const ing01 = cli(['ingest', dir, '01']);
  // all 9 panel indicators 8.75 + overall_look 9 → weighted (2×9 + 9×8.75)/11 = 8.795 → 8.8
  assert(ing01.complete === true && ing01.headline === 8.8, `candidate quick headline expected 8.8, got ${ing01.headline}`);
  const dec01 = cli(['decide', dir, '01', '--changes', 'إصلاحات الوضع السريع']);
  assert(dec01.outcome === 'keep' && dec01.computedOutcome === 'keep', 'quick candidate with all indicators improved should be kept');
  const diff01 = read(pj(dir, 'rounds', 'round-01', 'decision.json')).diff;
  assert(diff01.seatDeltas.length === 6 && diff01.regressions.length === 0 && diff01.improvements.length === 10, 'quick diff should compare the 5 group units + overall judge / 10 criteria');
  const qb = pj(tmp, 'quick-bp.json');
  write(qb, behaviorChecks());
  cli(['behavior', dir, '01', '--file', qb]);
  const targetBlocked = cli(['target', dir, '01']);
  assert(targetBlocked.achieved === false && targetBlocked.gateBlockers.length === 1 && targetBlocked.gateBlockers[0].id === 'A1', 'P1 gate finding must block target until dismissed');
  assert(targetBlocked.failures.some((f) => /فحص الجودة|P0\/P1/.test(f)), 'target failures should explain the open gate finding');
  const dismissedGate = cli(['dismiss', dir, '--round', '01', '--gate', 'A1', '--reason', 'مقبولة تجريبيًا بسبب موثّق']);
  assert(dismissedGate.ok && dismissedGate.dismissedGate.id === 'A1', 'dismiss --gate must record the documented dismissal');
  const target = cli(['target', dir, '01']);
  assert(target.achieved === true && target.headline === 8.8 && target.gateBlockers.length === 0 && target.overallLook.mean === 9, 'quick target should be achieved after resolving/dismissing gate P1 finding');
  ok('quick candidate round: diff/decide/behavior/target + P0/P1 gate blocker + dismiss --gate (weighted 8.8 achieved)');

  // --- quick report: meta.mode, 5 grouped judge units, per-skill detail + merged suggestions + auto-open tracking
  const rep = cli(['report', dir]);
  assert(rep.ok === true, 'quick report generation failed');
  const rdata = read(pj(dir, 'report', 'report-data.json'));
  assert(rdata.meta.mode === 'quick' && rdata.seats.length === 6 && rdata.seats.filter((s) => s.id.startsWith('q-skill-')).length === 5 && rdata.seats.filter((s) => s.kind === 'overall').length === 1, 'quick report should list 5 grouped indicator judges + 1 overall judge');
  const rH = rdata.rounds.find((r) => r.round === '00').details['q-skill-layout-responsive'].scores.layout;
  assert(rH.bySkill.length === 2 && rH.mergedSuggestions.length === 1 && rH.mergedSuggestions[0].sources.length === 2, 'quick report detail must include all skill results + merged advice');
  assert(rdata.meta.achieved === true && fs.existsSync(pj(dir, 'report', 'index.html')), 'quick report should be achieved and static-output ready');
  assert(rdata.meta.rubricVersion === '3.0' && rdata.rounds.every((r) => r.gate && r.gate.audit.score === 18 && r.gate.critique.score === 34), 'quick report must embed the shared quality gate per round + rubric 3.0');
  assert(rdata.rounds.find((r) => r.round === '01').gate.critique.findings.length === 0 && rdata.rounds.find((r) => r.round === '00').gate.critique.findings.length === 0, 'gate structure must be present on all rounds');
  assert(rep.autoOpen === false && rep.shouldReopen === false, 'plain report should not auto-open when it was never opened');
  const repOpen = cli(['report', dir, '--open']);
  assert(repOpen.autoOpen === true && repOpen.shouldReopen === true && read(pj(dir, 'state.json')).report.autoOpen === true, 'report --open must mark report.autoOpen');
  const repRefresh = cli(['report', dir]);
  assert(repRefresh.autoOpen === true && repRefresh.shouldReopen === true, 'later report refreshes must keep autoOpen=true (to reopen after every round)');
  const repOff = cli(['report', dir, '--no-auto-open']);
  assert(repOff.autoOpen === false && read(pj(dir, 'state.json')).report.autoOpen === false, 'report --no-auto-open must clear autoOpen');
  ok('quick report data (mode, 5 grouped judges, bySkill, merged suggestions) + auto-open tracking');

  // --- image-only quick mode: 5 independent image judges, each scores its group of 2 indicators
  const edir = pj(tmp, 'councils', 'quick-image');
  const ekPath = pj(tmp, 'configs', 'quick-image.json');
  write(ekPath, quickConfig(proj, {
    slug: 'quick-image', panel: 'image', imageJudgeModel: 'provider-img/vision-model-x',
    seats: [{ id: 'img', kind: 'image', label: 'Image Judge', connector: 'subagent', compare: false }],
  }));
  const einit = cli(['init', edir, '--config', ekPath]);
  assert(einit.mode === 'quick' && einit.activeSeats.length === 2 && einit.activeSeats.some((s) => s.kind === 'image') && einit.activeSeats.some((s) => s.kind === 'overall'), 'image quick init ok (image panel + overall judge)');
  const eprep = cli(['prepare', edir, '00', '--evidence', ev00]);
  assert(eprep.choiceTasks.length === 0 && eprep.scoreTasks.length === 5, 'image quick prepare should create 5 direct image judge tasks (1–2 indicators each)');
  assert(eprep.scoreTasks.every((t) => t.criteria.length >= 1 && t.criteria.length <= 2 && t.model === 'provider-img/vision-model-x'), 'quick image tasks must carry 1–2 criteria and config.imageJudgeModel');
  assert(cli(['progress', edir, '00']).phase === 'skills' && cli(['progress', edir, '00']).image.pending.length === 5, 'image quick progress should list 5 pending image judges');
  for (const t of eprep.scoreTasks) {
    const scores = {};
    for (const crit of t.criteria) scores[crit] = { score: 8.5, note: 'ملاحظة صورة', suggestion: 'اقتراح صورة', evidence: ['f01.png'], confidence: 'high' };
    write(t.output, {
      schema: 'oumara-ui-rating/judge-score@1', seat: t.seat, scores,
      verdict: 'حكم صورة', topFixes: ['إصلاح'], blockers: [], gaps: [],
    });
  }
  fillOverall(edir, '00', 8.5);
  const eing = cli(['ingest', edir, '00']);
  assert(eing.complete === true && eing.headline === 8.5, 'image quick ingest should complete with 5 grouped image judges + overall judge');
  const esum = read(pj(edir, 'rounds', 'round-00', 'summary.json'));
  assert(esum.seats.length === 6 && esum.seats.filter((s) => s.kind === 'image').length === 5 && esum.seats.some((s) => s.kind === 'overall'), 'image quick summary should have 5 image judge units + 1 overall unit');
  ok('quick image panel: 5 independent image judges (1–2 indicators each) + overall_look judge');

  // --- dual quick: grouped skill choice + independent skills + grouped image judges on the same 10 indicators
  const ddir = pj(tmp, 'councils', 'quick-dual');
  const dkPath = pj(tmp, 'configs', 'quick-dual.json');
  write(dkPath, quickConfig(proj, {
    slug: 'quick-dual', panel: 'dual',
    seats: [{ id: 'img', kind: 'image', label: 'Image Judge', connector: 'subagent', compare: false }, ...quickConfig(proj).seats],
  }));
  const dinit = cli(['init', ddir, '--config', dkPath]);
  const dprep = cli(['prepare', ddir, '00', '--evidence', ev00]);
  assert(dprep.choiceTasks.length === 5 && dprep.scoreTasks.length === 5, 'dual quick prepare should create 5 group choice + 5 grouped image tasks');
  writeQuickChoices(dprep, dinit.quickPools, { twoPerCrit: false });
  const dexp = cli(['expand', ddir, '00']);
  assert(dexp.skillTasks.length === 5, 'dual quick expand should create 5 single-skill group tasks');
  writeQuickSkillResults(dexp.skillTasks, { high: 8.5, low: 8, singleScore: 8.5, suggestionFor: (crit, skill) => `اقتراح ${skill} لـ ${crit}` });
  for (const t of dprep.scoreTasks) {
    const scores = {};
    for (const crit of t.criteria) scores[crit] = { score: 9, note: 'ملاحظة صورة', suggestion: 'اقتراح صورة', evidence: ['f01.png'], confidence: 'high' };
    write(t.output, {
      schema: 'oumara-ui-rating/judge-score@1', seat: t.seat, scores,
      verdict: 'حكم صورة', topFixes: ['إصلاح'], blockers: [], gaps: [],
    });
  }
  fillOverall(ddir, '00', 9);
  const ding = cli(['ingest', ddir, '00']);
  const dsum = read(pj(ddir, 'rounds', 'round-00', 'summary.json'));
  assert(ding.complete === true && dsum.seats.length === 11, 'dual quick summary should contain 5 skill + 5 image judge units + 1 overall judge');
  // overall_look 9 weighted ×2 with 9 panel criteria at 8.75 → (18 + 78.75)/11 = 8.795 → 8.8
  assert(ding.headline === 8.8 && Math.abs(dsum.indicators.layout.mean - 8.75) < 1e-9, 'dual quick indicator mean should average skill 8.5 and image 9.0 → 8.75 (weighted headline 8.8)');
  assert(dsum.panels.skill.mean === 8.5 && dsum.panels.image.mean === 9, 'dual quick panels should report separate decimal means');
  ok('quick dual panel: grouped skills + grouped images on the 9 panel indicators + overall_look (weighted)');

  // --- configurable grouping count: 3 per judge -> 4 groups (3,3,2,2); invalid 6 refused
  const k3dir = pj(tmp, 'councils', 'quick-k3');
  const k3cfg = pj(tmp, 'configs', 'quick-k3.json');
  write(k3cfg, quickConfig(proj, { slug: 'quick-k3', indicatorsPerJudge: 3 }));
  const k3init = cli(['init', k3dir, '--config', k3cfg]);
  const k3keys = k3init.quickGroups.flatMap((g) => g.criteria).sort();
  assert(k3init.indicatorsPerJudge === 3 && k3init.quickGroups.length === 3, '9 panel indicators with k=3 should produce 3 groups');
  assert(k3init.quickGroups.map((g) => g.criteria.length).sort().join(',') === '3,3,3', '3 per judge should balance groups as 3,3,3');
  assert(JSON.stringify(k3keys) === JSON.stringify([...CRITERIA_PANEL].sort()), 'k=3 groups must cover all 9 panel criteria exactly once (overall_look is separate)');
  assert(k3init.quickGroups[0].criteria.join(',') === 'layout,responsive,a11y', 'k=3 should group layout+responsive+a11y together: ' + k3init.quickGroups[0].criteria.join(','));
  const badDir = pj(tmp, 'councils', 'quick-bad-k');
  const badCfg = pj(tmp, 'configs', 'quick-bad-k.json');
  write(badCfg, quickConfig(proj, { slug: 'quick-bad-k', indicatorsPerJudge: 6 }));
  const bad = cli(['init', badDir, '--config', badCfg], true);
  assert(/indicatorsPerJudge/.test(bad.err) && !fs.existsSync(badDir), 'indicatorsPerJudge=6 must be refused');
  ok('quick grouping count: configurable 2–5, balanced 3 per judge keeps natural pairs, invalid value refused');

  // --- Impeccable hard requirement: doctor reports it; init refuses skill panel if missing/old; image-only still allowed
  const doc = cli(['doctor']);
  assert(doc.requiredSkills && doc.requiredSkills.impeccable.ok === true && doc.requiredSkills.impeccable.minVersion === '4.13.16', 'doctor must expose requiredSkills.impeccable (ok + minVersion)');
  const savedImp = process.env.OUMARA_IMPECCABLE_ROOT;
  const oldImp = pj(tmp, 'old-impeccable');
  fs.mkdirSync(pj(oldImp, 'scripts'), { recursive: true });
  fs.writeFileSync(pj(oldImp, 'SKILL.md'), '---\nname: impeccable\nmetadata:\n  version: 4.13.8\n---\n', 'utf8');
  fs.writeFileSync(pj(oldImp, 'scripts', 'VERSION'), '0.1.42\n', 'utf8');
  process.env.OUMARA_IMPECCABLE_ROOT = oldImp;
  const oldDir2 = pj(tmp, 'councils', 'quick-old-imp');
  const oldErr = cli(['init', oldDir2, '--config', cfgPath], true);
  assert(/impeccable/.test(oldErr.err) && /4\.13\.16/.test(oldErr.err) && !fs.existsSync(oldDir2), 'init must refuse skill panel when impeccable is older than min version');
  assert(cli(['doctor']).requiredSkills.impeccable.ok === false, 'doctor must report requiredSkills.impeccable.ok=false for old impeccable');
  process.env.OUMARA_IMPECCABLE_ROOT = savedImp;
  ok('mandatory impeccable: doctor requiredSkills + init refuses skill panel when missing/old (image-only stays allowed)');
}

// ===========================================================================
// Scenario 5 — Super Quick (quick + quickVariant "super"): one comprehensive judge
// per panel call, fixed skill bundle, embedded blind A/B compare for images
// ===========================================================================
function superSkillResult(seatId, base) {
  const scores = {};
  for (const k of CRITERIA_ALL_SELFTEST) {
    scores[k] = { score: base, note: `ملاحظة ${seatId} على ${k}`, suggestion: `اقتراح ${seatId} لـ ${k}`, evidence: ['src/App.tsx:1'], confidence: 'high' };
  }
  return {
    schema: 'oumara-ui-rating/judge-score@1', seat: seatId, scores,
    verdict: `حكم Super Quick ${seatId}`, topFixes: ['إصلاح أول', 'إصلاح تاني'], blockers: [], gaps: [],
    impeccable: { ...QUICK_IMPECCABLE, findings: [] },
  };
}
function superImageResult(seatId, base, compare = null) {
  const scores = {};
  for (const k of CRITERIA_ALL_SELFTEST) {
    scores[k] = { score: base, note: `ملاحظة صورة ${k}`, suggestion: `اقتراح صورة ${k}`, evidence: ['f01.png'], confidence: 'high' };
  }
  return {
    schema: 'oumara-ui-rating/judge-score@1', seat: seatId, scores,
    verdict: `حكم صورة ${seatId}`, topFixes: ['إصلاح'], blockers: [], gaps: [],
    ...(compare ? { compare } : {}),
  };
}
const CRITERIA_ALL_SELFTEST = CRITERIA_PANEL;

function scenarioSuperQuick() {
  const proj = makeProject('shop-super');
  const ev00 = makeEvidence('sq-r00', [[20, 40, 70], [50, 70, 100]]);
  const ev01 = makeEvidence('sq-r01', [[40, 90, 130], [60, 130, 160]]);

  // --- config validation: bad variant / deep+super / judges out of range are refused
  const bad1 = pj(tmp, 'configs', 'super-bad1.json');
  write(bad1, quickConfig(proj, { slug: 'super-bad1', quickVariant: 'turbo' }));
  const e1 = cli(['init', pj(tmp, 'councils', 'super-bad1'), '--config', bad1], true);
  assert(/quickVariant/.test(e1.err), 'invalid quickVariant must be refused');
  const bad2 = pj(tmp, 'configs', 'super-bad2.json');
  write(bad2, quickConfig(proj, { slug: 'super-bad2', mode: 'deep', quickVariant: 'super' }));
  const e2 = cli(['init', pj(tmp, 'councils', 'super-bad2'), '--config', bad2], true);
  assert(/quickVariant/.test(e2.err), 'quickVariant with mode deep must be refused');
  const bad3 = pj(tmp, 'configs', 'super-bad3.json');
  write(bad3, quickConfig(proj, { slug: 'super-bad3', quickVariant: 'super', superQuickJudges: 4 }));
  const e3 = cli(['init', pj(tmp, 'councils', 'super-bad3'), '--config', bad3], true);
  assert(/superQuickJudges/.test(e3.err), 'superQuickJudges > 3 must be refused');

  // --- skill panel: 1 comprehensive call per evaluation, fixed bundle, baseline noise → candidate keep
  const dir = pj(tmp, 'councils', 'super-skill');
  const cfgPath = pj(tmp, 'configs', 'super-skill.json');
  write(cfgPath, quickConfig(proj, {
    slug: 'super-skill', quickVariant: 'super', superQuickJudges: 1,
    superQuickSkills: ['ui-polish', 'allyward'],
  }));
  const init = cli(['init', dir, '--config', cfgPath]);
  assert(init.mode === 'quick' && init.quickVariant === 'super' && init.superQuickJudges === 1, 'init should expose Super Quick variant + judges');
  assert(JSON.stringify(init.superQuickSkills) === JSON.stringify(['ui-polish', 'allyward']), 'init should expose the configured superQuickSkills bundle');
  const sqSkillSeat = init.activeSeats.find((s) => s.id === 'sq-skill-1');
  assert(init.activeSeats.length === 2 && sqSkillSeat && sqSkillSeat.owns.length === 9 && init.activeSeats.some((s) => s.kind === 'overall'), 'Super Quick skill panel should produce 1 comprehensive seat owning the 9 panel indicators + 1 overall_look judge');
  assert(!init.quickGroups && !!init.superQuickNote && init.overallSeats.length === 1, 'Super Quick init should not expose grouped quick tasks and should expose overall seats');

  const prep00 = cli(['prepare', dir, '00', '--evidence', ev00]);
  assert(prep00.mode === 'quick' && prep00.quickVariant === 'super', 'super prepare should report quickVariant super');
  assert(prep00.scoreTasks.length === 1 && !prep00.choiceTasks && prep00.compareTasks.length === 0, 'Super Quick prepare should generate 1 direct comprehensive score task and no choice/compare tasks');
  assert(prep00.scoreTasks[0].model === 'opencode-go/deepseek-v4.1-flash', 'super skill task must carry judgeModel');
  const sqPkg = prep00.scoreTasks[0].packageDir;
  const sqTask = fs.readFileSync(prep00.scoreTasks[0].task, 'utf8');
  assert(!/\{\{[A-Z_]+\}\}/.test(sqTask) && sqTask.includes('استثناء العزل') && sqTask.includes('ui-polish') && sqTask.includes('allyward') && sqTask.includes('impeccable'), 'super skill task must load the fixed bundle + impeccable with the isolation exception and no placeholders');
  assert(fs.existsSync(pj(sqPkg, 'impeccable', 'gate.json')), 'gate auto-attached/copied into super skill package');
  const prog0 = cli(['progress', dir, '00']);
  assert(prog0.quickVariant === 'super' && prog0.scores.pending.length === 2 && prog0.scores.pending.some((p) => p.kind === 'overall') && prog0.compare.total === 0, 'super progress should list the pending comprehensive judge + overall judge');
  const expErr = cli(['expand', dir, '00'], true);
  assert(/expand/.test(expErr.err), 'expand must be refused for Super Quick');

  write(prep00.scoreTasks[0].output, superSkillResult('sq-skill-1', 7.5));
  fillOverall(dir, '00', 7.5);
  assert(prep00.overallSeats.length === 1 && prep00.overallSeats[0].seat === 'ov-1' && prep00.overallPending === true, 'super prepare should list the pending overall_look judge package');
  const ing0 = cli(['ingest', dir, '00']);
  assert(ing0.complete === true && ing0.headline === 7.5 && ing0.quickVariant === 'super', 'super quick 00 ingest should complete with headline 7.5');
  const sum0 = read(pj(dir, 'rounds', 'round-00', 'summary.json'));
  assert(sum0.seats.length === 2 && sum0.seats.find((s) => s.id === 'sq-skill-1').owns.length === 9 && sum0.seats.find((s) => s.kind === 'overall').owns[0] === 'overall_look' && sum0.quickVariant === 'super', 'super summary should have 1 comprehensive seat (9 panel indicators) + 1 overall_look seat');

  const measFile = pj(tmp, 'super-a11y.json');
  write(measFile, { source: 'selftest', checks: [{ area: 'contrast', item: 'CTA', result: 'pass', evidence: '4.8:1' }] });
  cli(['measure', dir, '00', '--kind', 'a11y', '--file', measFile]);
  assert(fs.existsSync(pj(sqPkg, 'measured', 'a11y.json')), 'measured a11y must be copied into super skill package');

  const prep00b = cli(['prepare', dir, '00b']);
  assert(prep00b.scoreTasks.length === 1 && prep00b.scoreTasks[0].seat === 'sq-skill-1', '00b should create fresh super judge package');
  assert(fs.existsSync(pj(prep00b.scoreTasks[0].packageDir, 'measured', 'a11y.json')) && fs.existsSync(pj(prep00b.scoreTasks[0].packageDir, 'impeccable', 'gate.json')), '00b super package must inherit measured + gate from 00');
  assert(fs.existsSync(pj(read(pj(dir, 'rounds', 'round-00b', 'round.json')).packages['ov-1'].dir, 'measured', 'a11y.json')), '00b overall_look package must inherit measured evidence');
  write(prep00b.scoreTasks[0].output, superSkillResult('sq-skill-1', 7.5));
  fillOverall(dir, '00b', 7.5);
  const ingB = cli(['ingest', dir, '00b']);
  assert(ingB.complete === true && ingB.headline === 7.5, 'super quick 00b ingest should match 00');
  const nz = cli(['noise', dir]);
  assert(nz.mode === 'quick' && nz.quickVariant === 'super' && nz.noise === 1 && nz.maxDelta === 0, 'super noise should be computed per criterion (floor 1 when identical)');
  assert(read(pj(dir, 'state.json')).keptRound === '00', 'super baseline noise should keep round 00');

  const prep01 = cli(['prepare', dir, '01', '--evidence', ev01]);
  assert(prep01.scoreTasks.length === 1 && prep01.scoreTasks[0].seat === 'sq-skill-1', 'candidate super round should keep 1 comprehensive skill call');
  const st01 = cli(['status', dir]);
  assert(st01.stage === 'candidate-judging' && st01.inProgress.quickVariant === 'super', 'status should show super candidate judging with the pending comprehensive judge');
  write(prep01.scoreTasks[0].output, superSkillResult('sq-skill-1', 8.5));
  fillOverall(dir, '01', 8.5);
  const ing01 = cli(['ingest', dir, '01']);
  assert(ing01.complete === true && ing01.headline === 8.5, 'super candidate ingest should complete at 8.5');
  const dec01 = cli(['decide', dir, '01', '--changes', 'إصلاحات Super Quick']);
  assert(dec01.outcome === 'keep' && dec01.computedOutcome === 'keep', 'super candidate improvement should be kept');
  const sbp = pj(tmp, 'super-bp.json');
  write(sbp, behaviorChecks());
  cli(['behavior', dir, '01', '--file', sbp]);
  const tgt = cli(['target', dir, '01']);
  assert(tgt.achieved === true && tgt.headline === 8.5 && tgt.gateBlockers.length === 0, 'super quick target should be achieved at 8.5');

  const rep = cli(['report', dir]);
  assert(rep.ok === true, 'super quick report generation failed');
  const rdata = read(pj(dir, 'report', 'report-data.json'));
  assert(rdata.meta.mode === 'quick' && rdata.meta.quickVariant === 'super' && rdata.meta.superQuick.judges === 1 && rdata.meta.overallJudges === 1, 'super report meta should expose quickVariant super + judges');
  assert(rdata.seats.length === 2 && rdata.seats.find((s) => s.id === 'sq-skill-1').owns.length === 9 && rdata.seats.some((s) => s.kind === 'overall' && s.owns[0] === 'overall_look'), 'super report should list 1 comprehensive skill judge (9 panel indicators) + 1 overall judge');
  const d01 = rdata.rounds.find((r) => r.round === '01').details['sq-skill-1'];
  const dOv01 = rdata.rounds.find((r) => r.round === '01').details['ov-1'];
  assert(Object.keys(d01.scores).length === 9 && !d01.scores.layout.bySkill && dOv01.scores.overall_look.score === 8.5, 'super report detail should show plain per-criterion scores for the 9 panel indicators + overall_look detail');
  ok('super quick skill panel: 1 call/eval, fixed bundle, baseline double + noise, keep + target + report');

  // --- image panel: 1 image call embeds the blind A/B compare; missing compare is rejected until supplied
  const idir = pj(tmp, 'councils', 'super-image');
  const ikPath = pj(tmp, 'configs', 'super-image.json');
  write(ikPath, quickConfig(proj, {
    slug: 'super-image', panel: 'image', quickVariant: 'super', superQuickJudges: 1,
    imageJudgeModel: 'provider-img/vision-model-x',
    seats: [{ id: 'img', kind: 'image', label: 'Image Judge', connector: 'subagent', compare: true }],
  }));
  const iinit = cli(['init', idir, '--config', ikPath]);
  const iSeat = iinit.activeSeats.find((s) => s.id === 'sq-image-1');
  assert(iinit.activeSeats.length === 2 && iSeat && iSeat.compare === true && iinit.activeSeats.some((s) => s.kind === 'overall'), 'super image panel should produce 1 comprehensive image seat with compare + 1 overall judge');
  const iprep00 = cli(['prepare', idir, '00', '--evidence', ev00]);
  assert(iprep00.scoreTasks.length === 1 && iprep00.scoreTasks[0].model === 'provider-img/vision-model-x' && iprep00.compareEmbedded === false, 'super image baseline should create 1 image task with imageJudgeModel and no compare');
  const iTask00 = fs.readFileSync(iprep00.scoreTasks[0].task, 'utf8');
  assert(!/\{\{[A-Z_]+\}\}/.test(iTask00) && iTask00.includes('مش مطلوبة') && !iTask00.includes('"compare": {'), 'baseline image super task must say compare is not required and have no placeholders');
  write(iprep00.scoreTasks[0].output, superImageResult('sq-image-1', 8));
  fillOverall(idir, '00', 8);
  const iing0 = cli(['ingest', idir, '00']);
  assert(iing0.complete === true && iing0.headline === 8 && iing0.compare === null, 'super image baseline ingest should complete without compare');
  const iprep00b = cli(['prepare', idir, '00b']);
  write(iprep00b.scoreTasks[0].output, superImageResult('sq-image-1', 8));
  fillOverall(idir, '00b', 8);
  const iingB = cli(['ingest', idir, '00b']);
  assert(iingB.complete === true, 'super image 00b ingest ok');
  cli(['noise', idir]);

  const iprep01 = cli(['prepare', idir, '01', '--evidence', ev01]);
  assert(iprep01.scoreTasks.length === 1 && iprep01.compareEmbedded === true && iprep01.compareTasks.length === 0, 'super image candidate should embed compare in the same single call (no separate compare task)');
  const iTask01 = fs.readFileSync(iprep01.scoreTasks[0].task, 'utf8');
  assert(iTask01.includes('المقارنة العمياء A/B') && iTask01.includes('compare') && !/\{\{[A-Z_]+\}\}/.test(iTask01), 'candidate image super task must embed the blind A/B compare section');
  const iMeta01 = read(pj(idir, 'rounds', 'round-01', 'round.json'));
  const cmpKey = iMeta01.packages['sq-image-1'].compare.key;
  assert(cmpKey && ['candidate', 'kept'].includes(cmpKey.A) && ['candidate', 'kept'].includes(cmpKey.B), 'embedded compare must keep the secret random A/B key in round.json');
  assert(fs.existsSync(pj(iprep01.scoreTasks[0].packageDir, 'compare', 'A', 'shots', 'manifest.json')) && fs.existsSync(pj(iprep01.scoreTasks[0].packageDir, 'compare', 'B', 'shots', 'manifest.json')), 'embedded compare package must include A/B shots + manifests');

  // missing compare → ingest incomplete with pending reason
  write(iprep01.scoreTasks[0].output, superImageResult('sq-image-1', 8.5));
  const ingMissing = cli(['ingest', idir, '01']);
  assert(ingMissing.complete === false && /compare/.test(JSON.stringify(ingMissing.pending)), 'super image result without compare must stay pending');
  const iProg01 = cli(['progress', idir, '01']);
  assert(iProg01.compare.total === 1 && iProg01.compare.pending.length === 1 && iProg01.scores.pending.some((p) => p.kind === 'overall'), 'super image progress should track the embedded compare requirement + pending overall judge');
  // supply compare choosing the candidate letter
  const candLetter = cmpKey.A === 'candidate' ? 'A' : 'B';
  write(iprep01.scoreTasks[0].output, superImageResult('sq-image-1', 8.5, {
    pick: candLetter, confidence: 'high', reason: 'النسخة الجديدة أوضح',
    perCriterion: { layout: { winner: candLetter, why: 'أوضح' } },
  }));
  fillOverall(idir, '01', 8.5);
  const iing01 = cli(['ingest', idir, '01']);
  assert(iing01.complete === true && iing01.headline === 8.5 && iing01.compare && iing01.compare.majorityCandidate === true && iing01.compare.total === 1, 'super image embedded compare should resolve to candidate majority');
  const idec = cli(['decide', idir, '01', '--changes', 'إصلاحات صور']);
  assert(idec.outcome === 'keep', 'super image candidate with embedded compare preference should be kept');
  ok('super quick image panel: blind A/B compare embedded in the same judge call (missing compare rejected until supplied)');

  // --- dual panel with superQuickJudges=2: 2 calls per panel (4 total), all judges own all 10
  const ddir = pj(tmp, 'councils', 'super-dual');
  const dkPath = pj(tmp, 'configs', 'super-dual.json');
  write(dkPath, quickConfig(proj, {
    slug: 'super-dual', panel: 'dual', quickVariant: 'super', superQuickJudges: 2,
    imageJudgeModel: 'provider-img/vision-model-x',
    seats: [{ id: 'img', kind: 'image', label: 'Image Judge', connector: 'subagent', compare: false }, ...quickConfig(proj).seats],
  }));
  const dinit = cli(['init', ddir, '--config', dkPath]);
  assert(dinit.activeSeats.length === 5 && dinit.activeSeats.filter((s) => s.kind === 'skill').length === 2 && dinit.activeSeats.filter((s) => s.kind === 'image').length === 2 && dinit.activeSeats.filter((s) => s.kind === 'overall').length === 1, 'super dual with judges=2 should produce 2 skill + 2 image comprehensive seats + 1 overall judge');
  const dprep = cli(['prepare', ddir, '00', '--evidence', ev00]);
  assert(dprep.scoreTasks.length === 4 && dprep.callsPerEvaluation.skill === 2 && dprep.callsPerEvaluation.image === 2 && dprep.callsPerEvaluation.overall === 1 && dprep.callsPerEvaluation.total === 5, 'super dual should create 4 panel tasks + 1 overall judge task');
  assert(dprep.scoreTasks.filter((t) => t.kind === 'skill').every((t) => t.model === 'opencode-go/deepseek-v4.1-flash') && dprep.scoreTasks.filter((t) => t.kind === 'image').every((t) => t.model === 'provider-img/vision-model-x'), 'super dual tasks must use judgeModel for skills and imageJudgeModel for images');
  for (const t of dprep.scoreTasks) {
    if (t.kind === 'skill') write(t.output, superSkillResult(t.seat, 8));
    else write(t.output, superImageResult(t.seat, 9));
  }
  fillOverall(ddir, '00', 8.5);
  const ding = cli(['ingest', ddir, '00']);
  const dsum = read(pj(ddir, 'rounds', 'round-00', 'summary.json'));
  assert(ding.complete === true && dsum.seats.length === 5 && dsum.seats.filter((s) => s.kind !== 'overall').every((s) => s.owns.length === 9) && dsum.seats.some((s) => s.kind === 'overall'), 'super dual summary should contain 4 comprehensive seats (9 panel indicators each) + 1 overall judge');
  assert(dsum.panels.skill.mean === 8 && dsum.panels.image.mean === 9 && ding.headline === 8.5, 'super dual panels should average the 2 judges per panel independently (weighted overall 8.5)');
  ok('super quick dual panel: superQuickJudges=2 → 2 calls per panel + overall judge (5 total), each comprehensive judge scores the 9 panel indicators');

  // --- fixbrief: compile the complete worker prompt (all judge notes/suggestions/rubric/gate/measured/verification)
  attachGate(dir, '01', [{ id: 'GX1', severity: 'P1', source: 'critique', heuristic: 2, where: 'src/X.vue:1', what: 'مشكلة تجريبية في التباين', fix: 'ارفع التباين' }]);
  const behFail = pj(tmp, 'super-beh-fail.json');
  write(behFail, { source: 'selftest', checks: [{ area: 'slider', item: 'touch-action', result: 'fail', evidence: 'auto' }] });
  cli(['measure', dir, '01', '--kind', 'behavior', '--file', behFail]);
  const fbDefault = cli(['fixbrief', dir, '01', '--worker', 'W', '--no-commits']);
  assert(fbDefault.ok === true && fbDefault.role === 'worker' && fbDefault.criteria.length === 9 && !fbDefault.criteria.includes('overall_look'), 'default worker fixbrief should cover the 9 panel indicators (overall_look is handled by the Lead)');
  const fb = cli(['fixbrief', dir, '01', '--worker', 'A', '--criteria', 'layout,typography', '--no-commits']);
  assert(fb.ok === true && fb.round === '01' && fb.worker === 'A' && JSON.stringify(fb.criteria) === JSON.stringify(['layout', 'typography']), 'fixbrief should honor round/worker/criteria flags');
  assert(fb.counts.criteria === 2 && fb.counts.notes >= 2 && fb.counts.suggestions >= 2 && fb.counts.gateP0P1 === 1, 'fixbrief should report scope + collected notes/suggestions/gate blockers');
  assert(fs.existsSync(fb.promptFile) && fs.existsSync(fb.feedbackFile), 'fixbrief should write prompt + feedback files');
  const fbt = fs.readFileSync(fb.promptFile, 'utf8');
  assert(fbt.startsWith('# 🎯 Worker Execution Prompt') && fbt.includes('## 🎯 الهدف (Goal)') && fbt.includes('Checklist Done/Not done'), 'worker prompt must start with Goal + define completion checklist');
  assert(fbt.includes('`layout`') && fbt.includes('`typography`') && !fbt.includes('### 2.1 `a11y`') && !fbt.includes('### 2.1 `overall_look`'), 'worker prompt should include only the requested criteria');
  assert(fbt.includes('اقتراح sq-skill-1 لـ layout') && fbt.includes('ملاحظة sq-skill-1 على typography'), 'worker prompt must carry full judge notes/suggestions verbatim');
  assert(fbt.includes('Anchors') && fbt.includes('يسأل عن') && fbt.includes('دليل مطلوب'), 'worker prompt must embed the full rubric section for its criteria');
  assert(fbt.includes('GX1') && fbt.includes('مشكلة تجريبية في التباين') && fbt.includes('ارفع التباين'), 'worker prompt must embed open gate findings with fix + where');
  assert(fbt.includes('[fail] slider — touch-action'), 'worker prompt must embed failing measured evidence');
  assert(fbt.includes('ممنوع git commit') && fbt.includes('impeccable') && fbt.includes('craft-floor.md'), 'worker prompt must carry commit policy + mandatory impeccable/craft-floor');
  assert(fbt.includes('prefers-reduced-motion') && fbt.includes('الوضع الحالي'), 'worker prompt must expose overrides + current weak/strong context');
  const lead = cli(['fixbrief', dir, '01', '--role', 'overall-lead', '--no-commits']);
  assert(lead.ok === true && lead.role === 'overall-lead' && lead.criteria.length === 10 && lead.criteria[0] === 'overall_look', 'overall-lead fixbrief should cover all 10 criteria including overall_look first');
  const leadt = fs.readFileSync(lead.promptFile, 'utf8');
  assert(leadt.startsWith('# 🎯 Overall Look Lead') && leadt.includes('`overall_look`') && leadt.includes('(×2)') && leadt.includes('impeccable فقط') && leadt.includes('ممنوع تحميل مهارات تخصصية'), 'overall lead prompt must be tailored around overall_look + Impeccable-only rule');
  assert(leadt.includes('اقتراح الشكل العام') && leadt.includes('اقتراح sq-skill-1 لـ layout') && leadt.includes('بعد الـ workers العاديين'), 'overall lead prompt must contain all indicators notes + run after regular workers');
  ok('fixbrief: self-contained worker prompt (full notes + rubric + gate findings + measured failures + verification + rules) + Overall Look Lead prompt');
}

// ===========================================================================
// Scenario 6 — UI pattern library + patternGaps + Grilling approvals in fixbrief
// ===========================================================================
function scenarioPatternPatterns() {
  const refs = pj(HERE, '..', 'references');
  const lib = read(pj(refs, 'ui-pattern-library.json'));
  assert(lib.schema === 'oumara-ui-rating/ui-pattern-library@1' && /^1\./.test(lib.version), 'pattern library should expose schema + version');
  assert(lib.patterns.length >= 500 && lib.categories.length >= 30, `pattern library should have >=500 patterns in >=30 categories (got ${lib.patterns.length}/${lib.categories.length})`);
  const sdkCat = lib.categories.find((c) => c.id === 'vercel-ui-sdk');
  const sdkPatterns = lib.patterns.filter((p) => p.category === 'vercel-ui-sdk');
  assert(sdkCat && sdkPatterns.length >= 35 && sdkPatterns.some((p) => p.id === 'popup-dismiss-contract') && sdkPatterns.some((p) => p.id === 'agent-readable-snapshot'), 'Vercel UI SDK category should add >=35 behavior/agent patterns');
  const richCatExpect = { 'ai-agent-ui': 40, 'interaction-behaviors': 26, 'data-tables': 22, 'data-visualization': 24, 'forms-advanced': 19, 'advanced-elements': 17, 'onboarding-guidance': 8 };
  for (const [cid, min] of Object.entries(richCatExpect)) {
    const n = lib.patterns.filter((p) => p.category === cid).length;
    assert(lib.categories.some((c) => c.id === cid) && n >= min, `pattern library should include category ${cid} with >=${min} patterns (got ${n})`);
  }
  assert(lib.patterns.some((p) => p.id === 'ai-tool-approval') && lib.patterns.some((p) => p.id === 'ai-message-scroller') && lib.patterns.some((p) => p.id === 'agent-secret-redaction') && lib.patterns.some((p) => p.id === 'table-column-resize') && lib.patterns.some((p) => p.id === 'chart-table-fallback') && lib.patterns.some((p) => p.id === 'focus-visible-keyboard-only'), 'AI Elements / agent safety / table / chart / behavior patterns should be present');
  assert(lib.sources.length >= 55 && ['ui-sdk.dev', 'react-aria.adobe.com', 'ark-ui.com', 'base-ui.com', 'ariakit.org', 'reka-ui.com', 'bits-ui.com', 'webawesome.com', 'ui.shadcn.com'].every((host) => lib.sources.some((s) => String(s.url).includes(host))), 'pattern library sources should cite UI SDK + the rich-library references (React Aria, Ark UI, Base UI, Ariakit, Reka UI, Bits UI, Web Awesome, shadcn)');
  assert(fs.existsSync(pj(refs, 'ui-behaviors-libraries.md')) && fs.readFileSync(pj(refs, 'ui-behaviors-libraries.md'), 'utf8').includes('Sadu') && fs.readFileSync(pj(refs, 'ui-behaviors-libraries.md'), 'utf8').includes('AI Elements'), 'UI behaviors/libraries reference register should exist with license cautions and AI Elements');
  const catIds = new Set(lib.categories.map((c) => c.id));
  const ids = new Set();
  let mustCount = 0;
  for (const p of lib.patterns) {
    assert(p.id && !ids.has(p.id), `pattern id must be unique: ${p.id}`);
    ids.add(p.id);
    assert(p.nameAr && p.nameEn && catIds.has(p.category) && p.usage && p.expectedPlacement && p.expectedBehavior && p.verification, `pattern ${p.id} is missing required fields`);
    assert(['must', 'standard', 'optional'].includes(p.criticality), `pattern ${p.id} has invalid criticality`);
    assert(Array.isArray(p.indicators) && p.indicators.length > 0 && p.indicators.every((k) => CRITERIA_ALL.includes(k)), `pattern ${p.id} must map to rubric indicators`);
    if (p.criticality === 'must') mustCount++;
  }
  for (const c of lib.categories) assert(lib.patterns.some((p) => p.category === c.id), `category ${c.id} has no patterns`);
  const topMd = fs.readFileSync(pj(refs, 'ui-patterns-top.md'), 'utf8');
  const fullMd = fs.readFileSync(pj(refs, 'ui-pattern-library.md'), 'utf8');
  assert(topMd.includes(`(${mustCount} نمط حرج`) && fullMd.includes(lib.patterns[0].id) && fullMd.includes(lib.sources[0].url) && fullMd.includes('## ') && fullMd.includes(sdkPatterns[0].id), 'generated pattern docs must be in sync with the JSON library (run pattern-library-doc.mjs)');
  ok(`pattern library: ${lib.patterns.length} patterns / ${lib.categories.length} categories / ${mustCount} must — unique ids, required fields, rubric mapping, docs in sync`);

  // Flow: pattern library in skill + overall packages → patternGaps → ingest → patterns command → approvals → fixbrief
  const proj = makeProject('shop-patterns');
  const ev = makeEvidence('pat-00', [[20, 40, 70], [50, 70, 100]]);
  const dir = pj(tmp, 'councils', 'pat-skill');
  const cfgPath = pj(tmp, 'configs', 'pat-skill.json');
  write(cfgPath, quickConfig(proj, { slug: 'pat-skill', quickVariant: 'super', superQuickJudges: 1, superQuickSkills: ['ui-polish'] }));
  cli(['init', dir, '--config', cfgPath]);
  const prep = cli(['prepare', dir, '00', '--evidence', ev]);
  const pkg = prep.scoreTasks[0].packageDir;
  assert(fs.existsSync(pj(pkg, 'patterns', 'ui-patterns-top.md')) && fs.existsSync(pj(pkg, 'patterns', 'ui-pattern-library.json')), 'pattern library files must be copied into isolated skill judge packages');
  const skillTask = fs.readFileSync(prep.scoreTasks[0].task, 'utf8');
  assert(!/\{\{[A-Z_]+\}\}/.test(skillTask) && skillTask.includes('مكتبة أنماط الواجهات') && skillTask.includes('ui-patterns-top.md') && skillTask.includes('patternGaps'), 'skill judge task must require pattern-library review + patternGaps');

  const sres = superSkillResult('sq-skill-1', 7.5);
  sres.patternGaps = [
    { patternId: 'theme-toggle', title: 'مبدل الثيم وسط المحتوى', status: 'misplaced', where: 'f02.png · src/Theme.vue:10', why: 'المستخدم مش هيلاقيه', suggestion: 'انقله لهيدر كأيقونة', severity: 'P1', indicator: 'affordance' },
    { patternId: 'mobile-menu-toggle', title: 'قائمة الموبايل بدون زر إغلاق', status: 'wrong-behavior', where: 'f01.png', why: 'مش عارف يقفل القائمة', suggestion: 'ضيف زر إغلاق', severity: 'P1', indicator: 'affordance' },
    { patternId: 'footer-links', title: 'روابط الفوتر ناقصة', status: 'missing', where: 'f03.png', why: 'مفيش وصول للسياسات', suggestion: 'ضيف روابط الفوتر', severity: 'P2', indicator: 'layout' },
  ];
  write(prep.scoreTasks[0].output, sres);

  const ovMeta = read(pj(dir, 'rounds', 'round-00', 'round.json'));
  assert(fs.existsSync(pj(ovMeta.packages['ov-1'].dir, 'patterns', 'ui-patterns-top.md')), 'overall judge package must include the pattern library');
  const ov = cli(['overall', dir, '00']);
  const ovTask = fs.readFileSync(ov.overallTasks[0].task, 'utf8');
  assert(!/\{\{[A-Z_]+\}\}/.test(ovTask) && ovTask.includes('أرقام وملاحظات المؤشرات التانية في نفس الجولة (inline)') && ovTask.includes('اقتراح sq-skill-1 لـ affordance') && ovTask.includes('patternGaps'), 'overall judge task must inline the other-indicators feedback + require patternGaps');
  write(ov.overallTasks[0].output, overallResult('ov-1', 7.5, {
    patternGaps: [{ patternId: 'menu-button', title: 'مشكلة قائمة إضافية', status: 'missing', where: 'f04.png', why: 'مش واضح', suggestion: 'وضّح القائمة', severity: 'P2', indicator: 'overall_look' }],
  }));
  const ing = cli(['ingest', dir, '00']);
  assert(ing.complete === true, 'pattern scenario ingest should complete');
  const sum = read(pj(dir, 'rounds', 'round-00', 'summary.json'));
  assert(Array.isArray(sum.patternGaps) && sum.patternGaps.length === 4, `summary should aggregate patternGaps from skill + overall judges (got ${sum.patternGaps && sum.patternGaps.length})`);
  const detail = read(pj(dir, 'rounds', 'round-00', 'judges', 'sq-skill-1.json'));
  assert(detail.patternGaps.length === 3, 'judge detail should persist patternGaps');

  const pats = cli(['patterns', dir, '00']);
  assert(pats.ok === true && pats.counts.total === 4 && pats.counts.pending === 4, 'patterns command should merge patternGaps into proposals');
  const p1s = pats.proposals.filter((p) => p.severity === 'P1');
  const footerP = pats.proposals.find((p) => p.patternId === 'footer-links');
  const menuP = pats.proposals.find((p) => p.patternId === 'menu-button');
  assert(p1s.length === 2 && p1s.every((p) => p.recommended && p.decision === 'pending') && pats.proposals[0].severity === 'P1', 'patterns proposals should be ranked P1-first with recommendation + pending decision');
  const ap = cli(['patterns', dir, '00', '--approve', p1s.map((p) => p.id).join(','), '--reject', menuP.id, '--note', 'موافق على إصلاح الأدوات العامة']);
  assert(ap.counts.approved === 2 && ap.counts.rejected === 1 && ap.counts.pending === 1, 'patterns decisions should record approve/reject counts');
  const bad = cli(['patterns', dir, '00', '--approve', 'PG999'], true);
  assert(/غير موجود/.test(bad.err), 'patterns should reject unknown proposal ids');

  const fb = cli(['fixbrief', dir, '00', '--worker', 'W', '--criteria', 'affordance,layout', '--no-commits']);
  const fbt = fs.readFileSync(fb.promptFile, 'utf8');
  assert(fbt.includes('إصلاحات مكتبة الأنماط المعتمدة من المستخدم') && fbt.includes('مبدل الثيم وسط المحتوى') && fbt.includes('قائمة الموبايل بدون زر إغلاق'), 'fixbrief worker prompt must include user-approved patterns matching its criteria');
  assert(fbt.includes('مقترحات مكتبة أنماط لسه بانتظار موافقة المستخدم') && fbt.includes('روابط الفوتر ناقصة') && !fbt.includes('مشكلة قائمة إضافية'), 'fixbrief must keep pending patterns listed as waiting and exclude rejected ones');
  const lead = cli(['fixbrief', dir, '00', '--role', 'overall-lead', '--no-commits']);
  const leadt = fs.readFileSync(lead.promptFile, 'utf8');
  assert(leadt.includes('مبدل الثيم وسط المحتوى') && leadt.includes('قائمة الموبايل بدون زر إغلاق') && leadt.includes('بانتظار قرار المستخدم') && leadt.includes('روابط الفوتر ناقصة') && !leadt.includes('مشكلة قائمة إضافية'), 'overall lead prompt must include approved patterns across all indicators, list pending ones as waiting, and exclude rejected ones');
  ok('patternGaps flow: library in judge packages → inline overall feedback → summary aggregation → patterns approvals → fixbrief worker/Lead injection');
}

// ===========================================================================
// Scenario 7 — legacy Rubric 2.0 council upgraded in place (migrate + overall backfill)
// ===========================================================================
function makeLegacyCouncil(slug) {
  const proj = makeProject('shop-' + slug);
  const evSrc = makeEvidence('leg-' + slug, [[30, 90, 140], [70, 110, 150]]);
  const dir = pj(tmp, 'councils', slug);
  const oldKeys = ['hierarchy', 'layout', 'typography', 'color_theme', 'consistency', 'behavior', 'affordance', 'copy_rtl', 'a11y', 'responsive'];
  const seat = { id: 'craft', kind: 'skill', label: 'Craft', connector: 'subagent', skills: ['ui-polish'], owns: [...oldKeys] };
  const cfg = quickConfig(proj, { slug, title: 'مجلس قديم 2.0', runType: 'climb', panel: 'skill', mode: 'deep', seats: [seat] });
  delete cfg.indicatorsPerJudge; delete cfg.superQuickJudges; delete cfg.superQuickSkills;
  write(pj(dir, 'config.json'), cfg);
  write(pj(dir, 'state.json'), {
    schema: 'oumara-ui-rating/state@1', slug, rubricVersion: '2.0', createdAt: '2026-12-16T00:00:00.000Z', updatedAt: '2026-12-16T00:00:00.000Z',
    runType: 'climb', panel: 'skill', mode: 'deep', noise: 1, keptRound: '00',
    rounds: [
      { round: '00', role: 'baseline', decided: false, kept: true, complete: true, headline: 7.5, pending: [] },
      { round: '00b', role: 'baseline-check', decided: false, kept: false, complete: true, headline: 7.5, pending: [] },
    ],
    consecutiveLosses: 0, dismissedBlockers: [], dismissedGateFindings: [], status: 'active',
  });
  const mkRound = (rid, role, scores) => {
    const rd = pj(dir, 'rounds', `round-${rid}`);
    fs.mkdirSync(pj(rd, 'evidence'), { recursive: true });
    fs.cpSync(evSrc, pj(rd, 'evidence'), { recursive: true });
    write(pj(rd, 'round.json'), { schema: 'oumara-ui-rating/round@1', round: rid, role, evidenceHashes: [], fileMap: {}, packages: {}, seats: [seat.id] });
    const criteria = {}, ind = {};
    for (const k of oldKeys) {
      const v = scores[k] ?? 7.5;
      criteria[k] = v;
      ind[k] = { key: k, name: k, mean: v, min: v, max: v, spread: 0, bySeat: [{ seat: 'craft', kind: 'skill', label: 'Craft', score: v }], panels: { image: null, skill: v } };
    }
    write(pj(rd, 'summary.json'), {
      schema: 'oumara-ui-rating/summary@1', round: rid, role, mode: 'deep', complete: true, pending: [],
      computedAt: '2026-12-16T00:00:00.000Z', headline: 7.5,
      panels: { image: null, skill: { mean: 7.5, covered: oldKeys, seats: ['craft'] } },
      indicators: ind,
      seats: [{ id: 'craft', kind: 'skill', label: 'Craft', model: '', maker: '', skills: ['ui-polish'], owns: oldKeys, overall: 7.5, criteria }],
      blockers: [{ seat: 'craft', seatLabel: 'Craft', kind: 'skill', criterion: 'hierarchy', title: 'عنوان قديم', where: 'src/App.vue:1', why: 'سبب قديم' }],
      gaps: [], compare: null,
    });
    const detScores = {};
    for (const k of oldKeys) {
      detScores[k] = { score: scores[k] ?? 7.5, note: k === 'hierarchy' ? 'ملاحظة الهيراركية القديمة' : `ملاحظة ${k}`, suggestion: `اقتراح ${k}`, evidence: ['f01.png'], confidence: 'high' };
    }
    write(pj(rd, 'judges', 'craft.json'), {
      schema: 'oumara-ui-rating/judge-score@1', seat: 'craft', scores: detScores, verdict: 'حكم قديم', topFixes: ['إصلاح قديم'],
      blockers: [], gaps: [], impeccable: { ...QUICK_IMPECCABLE, findings: [] },
    });
  };
  mkRound('00', 'baseline', { hierarchy: 7.0, layout: 7.0 });
  mkRound('00b', 'baseline-check', { hierarchy: 7.5, layout: 7.0 });
  return dir;
}
function scenarioLegacyMigration() {
  const dir = makeLegacyCouncil('legacy-deep');
  const st0 = cli(['status', dir]);
  assert(st0.legacy === true && st0.legacyRubric === '2.0' && st0.stage === 'legacy-upgrade-needed' && /migrate/.test(st0.next), 'legacy council status should not fail; should report legacy-upgrade-needed with migrate next step');
  const repFail = cli(['report', dir], true);
  assert(/migrate/.test(repFail.err), 'write/build commands should point to migrate for a legacy council');
  const m1 = cli(['migrate', dir]);
  assert(m1.ok === true && m1.migrated === false && m1.stage === 'backfill-pending' && m1.tasks.length === 2 && m1.pendingTasks.length === 2, 'first migrate should upgrade config/state backups and prepare overall backfill tasks per legacy round');
  assert(fs.existsSync(pj(dir, 'config.pre-v3.json')) && fs.existsSync(pj(dir, 'state.pre-v3.json')), 'migrate must write config.pre-v3.json and state.pre-v3.json backups');
  const cfgAfter = read(pj(dir, 'config.json'));
  assert(cfgAfter.overallJudges === 1 && !cfgAfter.seats[0].owns.includes('hierarchy') && cfgAfter.seats[0].owns.includes('layout'), 'migrated config should drop hierarchy, keep merged layout and add default overallJudges');
  const t00 = m1.tasks.find((t) => t.round === '00'), t00b = m1.tasks.find((t) => t.round === '00b');
  const taskText = fs.readFileSync(t00.task, 'utf8');
  assert(!/\{\{[A-Z_]+\}\}/.test(taskText) && taskText.includes('inline') && taskText.includes('ملاحظة الهيراركية القديمة') && taskText.includes('ui-patterns-top'), 'migration backfill task must be self-contained with inline old notes + pattern library');
  write(t00.output, overallResult('ov-1', 7.5, { patternGaps: [{ patternId: 'theme-toggle', title: 'مبدل الثيم وسط المحتوى', status: 'misplaced', where: 'f01.png', why: 'مش في الهيدر', suggestion: 'انقله للهيدر', impact: 'x', severity: 'P1', indicator: 'affordance' }] }));
  const mStill = cli(['migrate', dir]);
  assert(mStill.migrated === false && mStill.pendingTasks.length === 1 && mStill.pendingTasks[0].round === '00b', 'migrate should stay pending until every legacy round has valid overall backfill results');
  write(t00b.output, overallResult('ov-1', 8.0));
  const m2 = cli(['migrate', dir]);
  assert(m2.ok === true && m2.migrated === true && m2.rounds.length === 2 && m2.migration.status === 'completed' && m2.noise >= 1 && m2.noise === read(pj(dir, 'noise.json')).noise, 'second migrate should finalize normalized summaries + new noise');
  const stState = read(pj(dir, 'state.json'));
  assert(stState.rubricVersion === '3.0' && stState.migration.status === 'completed' && stState.keptRound === '00', 'migrated state should be Rubric 3.0 with completed migration metadata');
  const s3 = read(pj(dir, 'rounds', 'round-00', 'summary-v3.json'));
  assert(s3.legacy === true && s3.legacyRubric === '2.0' && s3.indicators.overall_look.mean === 7.5 && typeof s3.indicators.layout.mean === 'number' && s3.seats.some((s) => s.kind === 'overall') && s3.blockers.some((b) => b.criterion === 'layout' && b.title === 'عنوان قديم'), 'normalized legacy summary should merge hierarchy+layout, map blockers, and include backfilled overall_look seat/indicator');
  const raw00 = read(pj(dir, 'rounds', 'round-00', 'summary.json'));
  assert(raw00.indicators.hierarchy && typeof raw00.indicators.hierarchy.mean === 'number', 'raw summary.json must stay untouched (hierarchy still present)');
  const pats = cli(['patterns', dir, '00']);
  assert(pats.counts.total === 1 && pats.proposals[0].patternId === 'theme-toggle', 'patterns command should pick up patternGaps from backfilled overall judges');
  cli(['patterns', dir, '00', '--approve', pats.proposals[0].id, '--note', 'موافق']);
  const st1 = cli(['status', dir]);
  assert(st1.legacy !== true && st1.stage === 'next-round' && st1.noise === m2.noise, 'migrated council status should continue normally from next-round');
  cli(['report', dir, '--no-auto-open']);
  const rdata = read(pj(dir, 'report', 'report-data.json'));
  const r0 = rdata.rounds.find((r) => r.round === '00');
  assert(r0 && r0.legacy === true && r0.details.craft.scores.layout && !r0.details.craft.scores.hierarchy && r0.details['ov-1'] && r0.summary.indicators.overall_look.mean === 7.5 && rdata.meta.rubricVersion === '3.0', 'report should render legacy rounds with merged layout detail + backfilled overall judge');
  const fb = cli(['fixbrief', dir, '00', '--worker', 'W', '--criteria', 'layout,affordance', '--no-commits']);
  const fbt = fs.readFileSync(fb.promptFile, 'utf8');
  assert(fbt.includes('ملاحظة الهيراركية القديمة') && fbt.includes('مبدل الثيم وسط المحتوى'), 'fixbrief on a migrated round should merge legacy hierarchy notes into layout and include approved-pattern context');
  const again = cli(['migrate', dir]);
  assert(again.ok === true && again.alreadyMigrated === true, 'migrate should be idempotent on an already migrated council');
  ok('legacy council migration: legacy status → migrate backups + backfill tasks → overall backfill → normalized summary-v3 (merged layout + overall_look) → new noise → patterns/status/report/fixbrief + idempotent');
}

// Complete matrix evidence for the v4 scenario: every surface × viewport cell + one behavior strip.
function makeV4Evidence(name, palettes) {
  const dir = pj(tmp, 'captures', name);
  fs.mkdirSync(dir, { recursive: true });
  const items = [
    { id: 'home-mobile', kind: 'screen', surface: 'home', label: 'الرئيسية — موبايل', viewport: 'mobile', theme: 'light', state: 'default', files: ['m-home.png'], description: 'الرئيسية موبايل.' },
    { id: 'home-web', kind: 'screen', surface: 'home', label: 'الرئيسية — ويب', viewport: 'web', theme: 'light', state: 'default', files: ['w-home.png'], description: 'الرئيسية ويب.' },
    { id: 'cart-mobile', kind: 'screen', surface: 'cart', label: 'السلة — موبايل', viewport: 'mobile', theme: 'light', state: 'default', files: ['m-cart.png'], description: 'السلة موبايل.' },
    { id: 'cart-web', kind: 'screen', surface: 'cart', label: 'السلة — ويب', viewport: 'web', theme: 'light', state: 'default', files: ['w-cart.png'], description: 'السلة ويب.' },
    { id: 'cart-delete-behavior', kind: 'behavior', surface: 'cart', label: 'حذف عنصر', viewport: 'mobile', theme: 'light', state: 'delete-flow', files: ['b01.png', 'b02.png'], description: 'حذف → تأكيد.', trigger: 'اضغط حذف' },
  ];
  let k = 0;
  for (const it of items) {
    it.files.forEach((f, i) => {
      const [r, g, b] = palettes[(k + i) % palettes.length];
      fs.writeFileSync(pj(dir, f), makePng(80 + i * 8, 56, r, g, b, (k + i) % 2 === 0));
    });
    k++;
  }
  write(pj(dir, 'manifest.json'), { schema: 'oumara-ui-rating/manifest@1', items, coverage: { surfaces: ['home', 'cart'], missing: [] } });
  return dir;
}

// ===========================================================================
// Scenario 8 — v4 systems: task runner, budget ledger, issues lifecycle,
// coverage/visual diff, calibration, local patterns, worktrees, verify,
// integrity, compare, memory, report-data wiring
// ===========================================================================
function scenarioSystemsV4() {
  // ---- pure helpers ----
  const pngA = makePng(40, 30, 10, 20, 30, false);
  const pngA2 = makePng(40, 30, 10, 20, 30, false);
  const pngB = makePng(40, 30, 10, 20, 30, true);
  const dSame = diffPngBuffers(pngA, pngA2);
  const dChg = diffPngBuffers(pngA, pngB);
  const dRes = diffPngBuffers(pngA, makePng(60, 30, 10, 20, 30, false));
  assert(dSame.status === 'same' && dSame.ratio === 0, 'PNG diff: identical buffers -> same');
  assert(dChg.status === 'changed' && dChg.ratio > 0.1 && Array.isArray(dChg.grid) && dChg.grid.length === 8 && dChg.boundingBox, 'PNG diff: changed pixels -> ratio + grid + bounding box');
  assert(dRes.status === 'resized' && dRes.ratio === 1, 'PNG diff: size change -> resized');
  const calSynth = computeCalibration({
    config: { calibration: { biasThreshold: 0.5, deviationThreshold: 0.75 } },
    rounds: [{
      round: '00',
      summary: {
        complete: true,
        seats: [{ id: 'a', label: 'A', kind: 'skill' }, { id: 'b', label: 'B', kind: 'skill' }],
        indicators: { layout: { spread: 2, bySeat: [{ seat: 'a', kind: 'skill', label: 'A', score: 6 }, { seat: 'b', kind: 'skill', label: 'B', score: 8.5 }] } },
        compare: null,
      },
      details: { a: { scores: { layout: { confidence: 'low' } } }, b: { scores: { layout: { confidence: 'high' } } } },
    }],
  });
  const calA = calSynth.seats.find((s) => s.seat === 'a');
  const calB = calSynth.seats.find((s) => s.seat === 'b');
  assert(calA && calA.flags.includes('severe') && calA.flags.includes('inconsistent') && calA.flags.includes('wide-spread') && calA.flags.includes('low-confidence'), 'calibration flags severe/inconsistent/wide-spread/low-confidence');
  assert(calB && calB.flags.includes('lenient') && calSynth.warnings.length >= 2, 'calibration flags lenient seat + emits warnings');
  const bCfgPure = { budget: { maxCalls: 1, maxWorkerCalls: null, maxTokens: null, maxCost: null, maxMinutes: null, warnAtPercent: 70, currency: 'USD', pricesPerMTok: { m: { input: 1, output: 2 } } } };
  const bAdd1 = checkBudgetForAddition(bCfgPure, [], { kind: 'judge', model: 'm', tokensIn: 1000000, tokensOut: 0 });
  assert(bAdd1.ok && bAdd1.summary.used.cost === 1 && bAdd1.summary.exhausted === true, 'budget addition computes cost + reaches cap without blocking the allowed call');
  const bAdd2 = checkBudgetForAddition(bCfgPure, [{ kind: 'judge', calls: 1, model: 'm', cost: 1 }], { kind: 'judge', model: 'm' });
  assert(!bAdd2.ok && bAdd2.over.includes('calls') && summarizeBudget(bCfgPure, []).configured === true, 'budget addition blocks calls beyond the limit');

  // ---- main e2e council ----
  const proj = makeProject('shop-v4');
  const ev00 = makeV4Evidence('v4-r00', [[20, 40, 70], [50, 70, 100]]);
  const ev01 = makeV4Evidence('v4-r01', [[40, 90, 130], [60, 130, 160]]);
  const ev02 = makeV4Evidence('v4-r02', [[70, 100, 40], [30, 120, 90]]);
  const ev03 = makeV4Evidence('v4-r03', [[10, 30, 60], [90, 110, 130]]);
  const dir = pj(tmp, 'councils', 'v4-super');
  const cfgPath = pj(tmp, 'configs', 'v4-super.json');
  write(cfgPath, quickConfig(proj, {
    slug: 'v4-super', quickVariant: 'super', superQuickJudges: 1, superQuickSkills: ['ui-polish'], maxRounds: 5,
    budget: { maxCalls: 20, maxCost: 10, warnAtPercent: 70, currency: 'USD', pricesPerMTok: { 'opencode-go/deepseek-v4.1-flash': { input: 0.5, output: 1.5 } } },
  }));
  const init = cli(['init', dir, '--config', cfgPath]);
  assert(init.rubricVersion === '3.0', 'v4 init works');

  // local patterns: duplicate global id without overrides is refused; valid local + override merged into judge packages
  const badLocal = pj(tmp, 'v4-local-bad.json');
  write(badLocal, { patterns: [{ id: 'theme-toggle', nameAr: 'x', nameEn: 'x', category: 'global-controls', usage: 'u', expectedPlacement: 'p', expectedBehavior: 'b', criticality: 'must', indicators: ['affordance'], commonMistakes: [] }] });
  const badLocalErr = cli(['patterns', dir, '--add-local', badLocal], true);
  assert(/overrides/.test(badLocalErr.err), 'local pattern reusing a global id without overrides:true is refused');
  const localFile = pj(tmp, 'v4-local.json');
  write(localFile, {
    patterns: [
      { id: 'local-shop-cta', nameAr: 'زر الشراء المحلي', nameEn: 'Local buy CTA', category: 'local-shop', categoryNameAr: 'أنماط المتجر', categoryNameEn: 'Shop patterns', usage: 'تأكيد الطلب', expectedPlacement: 'أسفل ملخص الطلب', expectedBehavior: 'يفتح الدفع ويوضح الحالة', criticality: 'must', indicators: ['affordance'], commonMistakes: ['زر صغير'] },
      { id: 'theme-toggle', overrides: true, nameAr: 'مبدل الثيم (نسخة المشروع)', nameEn: 'Theme toggle (project)', category: 'global-controls', usage: 'تبديل الثيم', expectedPlacement: 'الهيدر', expectedBehavior: 'يحفظ الاختيار', criticality: 'must', indicators: ['affordance'], commonMistakes: ['وسط المحتوى'] },
    ],
  });
  const lpOut = cli(['patterns', dir, '--add-local', localFile]);
  assert(lpOut.ok && lpOut.count === 2 && lpOut.overrides.includes('theme-toggle'), 'patterns --add-local validates + saves local patterns/overrides');

  // baseline round 00 through tasks + submit (invalid then valid) + overall + ingest
  const prep00 = cli(['prepare', dir, '00', '--evidence', ev00]);
  assert(prep00.coverage && prep00.coverage.ok === true && prep00.coverage.expected === 4 && prep00.coverage.covered === 4 && prep00.coverage.behaviorStrips === 1, 'prepare writes full evidence coverage for the scope matrix');
  const pkg00 = prep00.scoreTasks[0].packageDir;
  const lib00 = read(pj(pkg00, 'patterns', 'ui-pattern-library.json'));
  assert(lib00.patterns.some((p) => p.id === 'local-shop-cta') && lib00.patterns.find((p) => p.id === 'theme-toggle').localOverride === true, 'judge package pattern library merges local patterns + overrides');
  assert(fs.existsSync(pj(pkg00, 'patterns', 'local-patterns.json')) && fs.existsSync(pj(pkg00, 'patterns', 'relevant.json')), 'judge package gets local-patterns.json + relevant.json');
  const t00 = cli(['tasks', dir, '00']);
  assert(t00.counts.total === 1 && t00.counts.pending === 1 && t00.tasks[0].taskId === 'score:sq-skill-1' && t00.waitingOverall === true && t00.budget.configured === true && t00.budget.used.calls === 3, 'tasks lists pending judge task, waiting overall flag, and gate usage (3 calls)');
  const badRes = pj(tmp, 'v4-bad-res.json');
  const badObj = superSkillResult('sq-skill-1', 7.0);
  badObj.scores.layout.score = 7.1;
  write(badRes, badObj);
  const rBad = spawnSync(process.execPath, [CLI, 'submit', dir, '00', '--task', 'score:sq-skill-1', '--file', badRes], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const badJson = JSON.parse(rBad.stdout);
  assert(rBad.status === 2 && badJson.ok === false && badJson.code === 'VALIDATION_FAILED' && badJson.errors.length > 0, 'submit rejects invalid result with structured errors (exit 2)');
  const goodRes = pj(tmp, 'v4-00-skill.json');
  write(goodRes, superSkillResult('sq-skill-1', 7.0));
  const subSkill = cli(['submit', dir, '00', '--task', 'score:sq-skill-1', '--file', goodRes, '--tokens-in', '2000', '--tokens-out', '500', '--duration-ms', '1200']);
  assert(subSkill.ok && subSkill.status === 'complete' && subSkill.usage.cost === 0.0018 && subSkill.budget.used.calls === 5, 'submit accepts valid result, computes cost from pricesPerMTok, and counts the invalid attempt');
  const ov00 = cli(['overall', dir, '00']);
  assert(ov00.overallTasks.length === 1, 'overall generates the overall_look task after normal judges');
  const t00b = cli(['tasks', dir, '00']);
  assert(t00b.counts.pending === 1 && t00b.nextTask.taskId === 'overall:ov-1', 'tasks now lists overall_look as next task');
  const ovResFile = pj(tmp, 'v4-00-ov.json');
  write(ovResFile, overallResult('ov-1', 7.0));
  const subOv = cli(['submit', dir, '00', '--task', 'overall:ov-1', '--file', ovResFile, '--tokens-in', '1000', '--tokens-out', '200', '--duration-ms', '900']);
  assert(subOv.ok && subOv.budget.used.calls === 6, 'submit handles overall_look task and records usage');
  const ing0 = cli(['ingest', dir, '00']);
  assert(ing0.complete === true && ing0.headline === 7, 'ingest 00 succeeds on submitted outputs');
  // 00b via tasks + submit
  const prep00b = cli(['prepare', dir, '00b']);
  assert(prep00b.scoreTasks.length === 1 && prep00b.coverage && prep00b.coverage.ok === true, '00b prepare inherits coverage');
  const r0bSkill = pj(tmp, 'v4-00b-skill.json');
  write(r0bSkill, superSkillResult('sq-skill-1', 7.0));
  cli(['submit', dir, '00b', '--task', 'score:sq-skill-1', '--file', r0bSkill]);
  cli(['overall', dir, '00b']);
  const r0bOv = pj(tmp, 'v4-00b-ov.json');
  write(r0bOv, overallResult('ov-1', 7.0));
  const sub0bOv = cli(['submit', dir, '00b', '--task', 'overall:ov-1', '--file', r0bOv]);
  assert(sub0bOv.budget.used.calls === 8, '00b submissions bring usage to 8 calls');
  const ing0b = cli(['ingest', dir, '00b']);
  assert(ing0b.complete === true && cli(['noise', dir]).noise === 1.0, '00b ingest + noise computed after submitted outputs');

  const blocker = { criterion: 'affordance', title: 'زر الشراء المحلي مش واضح', where: 'f01.png', why: 'الزر صغير ومش ظاهر' };
  const patternGap = { patternId: 'local-shop-cta', title: 'زر الشراء المحلي مش ظاهر', status: 'missing', where: 'f01.png', why: 'المستخدم مش لاقي الإجراء الأساسي', suggestion: 'أضف زر واضح', severity: 'P1', indicator: 'affordance' };

  // candidate 01: blocker + pattern gap -> open issues; reject pattern proposal
  const prep01 = cli(['prepare', dir, '01', '--evidence', ev01]);
  assert(prep01.visualDiff && prep01.visualDiff.baseRound === '00' && prep01.visualDiff.changedFiles > 0 && prep01.visualDiff.overallRatio > 0, 'candidate prepare computes visualDiff against kept round');
  const vd01 = read(pj(dir, 'rounds', 'round-01', 'visual-diff.json'));
  assert(vd01.files.some((f) => Array.isArray(f.grid) && f.grid.length === 8), 'visual-diff.json stores 8-row grid heatmaps');
  const s01 = superSkillResult('sq-skill-1', 8.5);
  s01.blockers = [blocker];
  s01.patternGaps = [patternGap];
  write(prep01.scoreTasks[0].output, s01);
  fillOverall(dir, '01', 8.5);
  assert(cli(['ingest', dir, '01']).complete === true, 'candidate 01 ingest completes with blocker + pattern gap');
  const iss01 = cli(['issues', dir]);
  assert(iss01.summary.open === 2 && iss01.summary.total === 2 && iss01.items.some((i) => i.type === 'blocker') && iss01.items.some((i) => i.type === 'pattern'), 'issues ledger opens blocker + pattern issues');
  const pats01 = cli(['patterns', dir, '01']);
  assert(pats01.proposals.length === 1 && pats01.proposals[0].patternId === 'local-shop-cta', 'patterns turns pattern gap into proposal');
  cli(['patterns', dir, '01', '--reject', pats01.proposals[0].id, '--note', 'مش دلوقتي']);
  const dec01 = cli(['decide', dir, '01', '--changes', 'تحسين أول']);
  assert(dec01.outcome === 'keep' && dec01.keptRound === '01', 'candidate 01 kept after improvement');

  // candidate 02: clean -> issues resolved; behavior + verify fail/pass; target achieved
  const prep02 = cli(['prepare', dir, '02', '--evidence', ev02]);
  write(prep02.scoreTasks[0].output, superSkillResult('sq-skill-1', 9.0));
  fillOverall(dir, '02', 9.0);
  assert(cli(['ingest', dir, '02']).complete === true, 'candidate 02 ingest completes');
  const iss02 = cli(['issues', dir]);
  assert(iss02.summary.open === 0 && iss02.summary.resolved === 2, 'issues resolve only when absent in the next effective round');
  const dec02 = cli(['decide', dir, '02', '--changes', 'تحسين تاني']);
  assert(dec02.outcome === 'keep' && dec02.keptRound === '02', 'candidate 02 kept');
  const behFile = pj(tmp, 'v4-behavior.json');
  write(behFile, behaviorChecks());
  const beh = cli(['behavior', dir, '02', '--file', behFile]);
  assert(beh.ok && beh.status === 'pass', 'behavior pass recorded for 02');
  const vBad = pj(tmp, 'v4-verify-bad.json');
  write(vBad, { commands: ['node --definitely-not-a-real-flag'] });
  const vb = cli(['verify', dir, '02', '--file', vBad]);
  assert(vb.status === 'fail' && vb.failed === 1, 'verify records failing command');
  const tFail = cli(['target', dir]);
  assert(tFail.achieved === false && tFail.verify.status === 'fail' && tFail.failures.some((f) => /verify/.test(f)), 'failed verify blocks target');
  const vOk = pj(tmp, 'v4-verify-ok.json');
  write(vOk, { commands: ['node --version'] });
  const vo = cli(['verify', dir, '02', '--file', vOk]);
  assert(vo.status === 'pass' && vo.file.endsWith('verify.json'), 'verify records passing command');
  const tOk = cli(['target', dir]);
  assert(tOk.achieved === true && tOk.verify.status === 'pass', 'target achieved once verify passes');

  // candidate 03: issues regress; local patterns present; review import
  const prep03 = cli(['prepare', dir, '03', '--evidence', ev03]);
  assert(fs.existsSync(pj(prep03.scoreTasks[0].packageDir, 'patterns', 'local-patterns.json')), 'new round packages still include local patterns');
  const s03 = superSkillResult('sq-skill-1', 9.0);
  s03.blockers = [blocker];
  s03.patternGaps = [patternGap];
  write(prep03.scoreTasks[0].output, s03);
  fillOverall(dir, '03', 9.0);
  assert(cli(['ingest', dir, '03']).complete === true, 'candidate 03 ingest completes');
  const iss03 = cli(['issues', dir]);
  assert(iss03.summary.regressed === 2, 'issues regress when the same blocker + pattern gap reappear');
  const blockerIssue = iss03.items.find((i) => i.type === 'blocker');
  assert(blockerIssue && blockerIssue.status === 'regressed' && blockerIssue.firstRound === '01' && blockerIssue.regressedRound === '03', 'issue lifecycle records first/regressed rounds');
  const pats03 = cli(['patterns', dir, '03']);
  assert(pats03.proposals.length === 1 && pats03.proposals[0].previouslyRejected === true && pats03.proposals[0].recommended === false, 'previously rejected proposals are flagged + not recommended again');
  const setRes = cli(['issues', dir, '--set', `${blockerIssue.id}=accepted-debt`, '--note', 'دين تقني مؤقت']);
  assert(setRes.summary.acceptedDebt === 1 && setRes.items.find((i) => i.id === blockerIssue.id).status === 'accepted-debt', 'issues --set records manual status + note');
  const reviewFile = pj(tmp, 'v4-review.json');
  write(reviewFile, {
    schema: 'oumara-ui-rating/review@1', slug: 'v4-super', exportedAt: new Date().toISOString(),
    patternDecisions: [{ round: '03', id: pats03.proposals[0].id, patternId: 'local-shop-cta', decision: 'approve', note: 'موافقة من صفحة المراجعة' }],
    issueNotes: [{ id: blockerIssue.id, status: 'in_fix', note: 'شغال عليه' }],
  });
  const impPat = cli(['patterns', dir, '--import-review', reviewFile]);
  assert(impPat.imported === 1 && impPat.updated[0].decision === 'approve', 'patterns --import-review applies report decisions');
  const pats03b = cli(['patterns', dir, '03']);
  assert(pats03b.counts.approved === 1 && pats03b.proposals[0].decision === 'approve', 'imported pattern decision persists');
  const impIss = cli(['issues', dir, '--import-review', reviewFile]);
  const blockerAfter = impIss.items.find((i) => i.id === blockerIssue.id);
  assert(blockerAfter.status === 'in_fix' && /شغال/.test(blockerAfter.note), 'issues --import-review applies review status + note');

  // coverage, shot-diff, calibration, integrity, compare, memory, report-data wiring
  const cov01 = cli(['coverage', dir, '01']);
  assert(cov01.ok === true && cov01.expected === 4 && cov01.behaviorStrips === 1 && Array.isArray(cov01.missing) && cov01.missing.length === 0, 'coverage command returns scope matrix coverage');
  const sd = cli(['shot-diff', dir, '02', '--base', '00']);
  assert(sd.ok && sd.baseRound === '00' && sd.changedFiles > 0 && sd.files.length >= 3 && !('grid' in sd.files[0]), 'shot-diff command compares rounds and omits heavy grid from stdout');
  const cal = cli(['calibration', dir]);
  assert(cal.schema === 'oumara-ui-rating/calibration@1' && cal.seats.length === 2 && cal.seats.some((s) => s.seat === 'sq-skill-1') && Array.isArray(cal.warnings), 'calibration command writes per-seat reliability stats');
  const integ = cli(['integrity', dir]);
  assert(integ.ok === true && integ.checks.rounds.length >= 4 && integ.checks.issues && integ.checks.evidence.mismatch === 0, 'integrity audit passes on a healthy council');
  const cmp = cli(['compare', dir, dir]);
  assert(cmp.ok && cmp.delta.headline === 0 && cmp.delta.issuesOpen === 0 && cmp.delta.indicators.layout === 0, 'compare computes zero deltas for identical councils');
  const mem = cli(['memory', dir, '--sync']);
  assert(mem.synced === true && fs.existsSync(mem.memoryFile) && mem.memory.schema === 'oumara-ui-rating/memory@1' && mem.memory.councils['v4-super'].approvedPatterns.includes('local-shop-cta'), 'memory --sync stores project memory with learned patterns');
  const mem2 = cli(['memory', dir]);
  assert(mem2.synced === false && mem2.entry.keptRound === '02' && mem2.entry.issues.regressed >= 1, 'memory preview returns entry without writing');
  const budgetSum = cli(['budget', dir]);
  assert(budgetSum.used.calls === 17 && budgetSum.status === 'warning' && budgetSum.percent.calls === 85 && budgetSum.remaining.calls === 3, 'budget summary tracks calls 15+2 and warns at 70%');
  const budgetAdd = cli(['budget', dir, 'add', '--kind', 'worker', '--model', 'opencode-go/hy4-flash', '--duration-ms', '60000', '--note', 'worker 1']);
  assert(budgetAdd.added.kind === 'worker' && budgetAdd.budget.used.workerCalls === 1 && budgetAdd.budget.remaining.calls === 3, 'budget add records worker usage without consuming judge calls');
  const rep = cli(['report', dir]);
  assert(rep.ok && rep.systems && rep.systems.issues && rep.systems.budget === 'warning', 'report output exposes v4 systems summary');
  const rd = read(pj(dir, 'report', 'report-data.json'));
  assert(rd.issues && rd.issues.summary.regressed === 1 && rd.issues.summary.inFix === 1 && rd.calibration && rd.calibration.seats.length === 2 && rd.budget && rd.budget.used.calls === 17 && rd.localPatterns.count === 2, 'report-data carries issues, calibration, budget, localPatterns');
  const rd01 = rd.rounds.find((r) => r.round === '01');
  const rd02 = rd.rounds.find((r) => r.round === '02');
  assert(rd01 && rd01.coverage && rd01.visualDiff && Array.isArray(rd01.issues) && rd01.issues.length >= 1 && rd01.patternProposals && rd01.patternProposals.proposals[0].decision === 'reject' && rd02 && rd02.verify && rd02.verify.status === 'pass', 'report-data rounds carry coverage, visualDiff, verify, issues, patternProposals');
  ok('v4 systems: tasks/submit runner + budget/cost ledger + issues lifecycle/regression + report review import + coverage/visual diff + calibration + local patterns + memory');

  // ---- strict evidence coverage refuses incomplete matrix ----
  const strictRaw = quickConfig(proj, { slug: 'v4-strict', quickVariant: 'super', superQuickJudges: 1, superQuickSkills: ['ui-polish'], evidence: { strict: true } });
  strictRaw.scope = { ...strictRaw.scope, states: ['default', 'error'] };
  const strictDir = pj(tmp, 'councils', 'v4-strict');
  const strictCfg = pj(tmp, 'configs', 'v4-strict.json');
  write(strictCfg, strictRaw);
  cli(['init', strictDir, '--config', strictCfg]);
  const strictErr = runScript(CLI, ['prepare', strictDir, '00', '--evidence', ev00], true);
  assert(/تغطية|ناقص/.test(strictErr.err), 'strict evidence coverage refuses a missing matrix cell');
  ok('coverage strict mode refuses incomplete evidence before spending judge calls');

  // ---- budget hard gate blocks submit beyond the cap, allow-over-budget extends ----
  const bDir = pj(tmp, 'councils', 'v4-budget');
  const bCfg = pj(tmp, 'configs', 'v4-budget.json');
  write(bCfg, quickConfig(proj, { slug: 'v4-budget', quickVariant: 'super', superQuickJudges: 1, superQuickSkills: ['ui-polish'], budget: { maxCalls: 1, maxCost: 5, warnAtPercent: 70, currency: 'USD', pricesPerMTok: { 'opencode-go/deepseek-v4.1-flash': { input: 1, output: 2 } } } }));
  cli(['init', bDir, '--config', bCfg]);
  runScript(CLI, ['prepare', bDir, '00', '--evidence', ev00]); // raw: no auto gate wrapper
  const bRes = pj(tmp, 'v4-budget-res.json');
  write(bRes, superSkillResult('sq-skill-1', 7.0));
  const rawSubmit = (extra = []) => spawnSync(process.execPath, [CLI, 'submit', bDir, '00', '--task', 'score:sq-skill-1', '--file', bRes, ...extra], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const bs1 = rawSubmit(['--tokens-in', '1000000', '--tokens-out', '0']);
  const bsj1 = JSON.parse(bs1.stdout);
  assert(bs1.status === 0 && bsj1.ok && bsj1.usage.cost === 1 && bsj1.budget.used.calls === 1 && bsj1.budget.exhausted === true, 'budget allows the call that reaches the cap, records cost, marks exhausted');
  const bs2 = rawSubmit();
  const bsj2 = JSON.parse(bs2.stdout);
  assert(bs2.status === 2 && bsj2.ok === false && bsj2.code === 'BUDGET_EXHAUSTED' && bsj2.budget.used.calls === 1, 'submit beyond budget is blocked with exit 2');
  const bs3 = rawSubmit(['--allow-over-budget']);
  const bsj3 = JSON.parse(bs3.stdout);
  assert(bs3.status === 0 && bsj3.ok && bsj3.budget.used.calls === 2, 'allow-over-budget lets the call through and counts it');
  ok('budget hard gate: reaching the cap is allowed, exceeding it blocks submit, --allow-over-budget records the overrun');

  // ---- git worktrees: isolated fix branch, merge, discard ----
  const git = (cwd, args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
  const gitProj = makeProject('shop-wt');
  const gi = git(gitProj, ['init', '-q']);
  assert(gi.status === 0, 'git init needed for worktree scenario: ' + (gi.stderr || ''));
  git(gitProj, ['config', 'user.email', 'selftest@local']);
  git(gitProj, ['config', 'user.name', 'Selftest']);
  git(gitProj, ['add', '.']);
  assert(git(gitProj, ['commit', '-qm', 'init']).status === 0, 'git initial commit failed');
  const wtDir = pj(gitProj, '.oumara', 'ui-rating', 'wt-skill');
  const wtCfg = pj(tmp, 'configs', 'wt-skill.json');
  write(wtCfg, quickConfig(gitProj, { slug: 'wt-skill', quickVariant: 'super', superQuickJudges: 1, superQuickSkills: ['ui-polish'] }));
  cli(['init', wtDir, '--config', wtCfg]);
  const wtBadFrom = cli(['worktrees', wtDir, '--create', 'worker-x', '--from=-HEAD'], true);
  assert(/--from/.test(wtBadFrom.err), 'worktrees --from must reject option-like refs: ' + wtBadFrom.err);
  const wtBadRound = cli(['worktrees', wtDir, '--create', 'worker-x', '--round', '../01'], true);
  assert(/--round/.test(wtBadRound.err), 'worktrees must reject invalid --round ids: ' + wtBadRound.err);
  const wtc = cli(['worktrees', wtDir, '--create', 'worker-a', '--round', '01']);
  assert(wtc.created && fs.existsSync(wtc.created.path) && wtc.created.branch === 'oumara/wt-skill/worker-a' && wtc.created.status === 'active', 'worktrees create makes isolated worktree + branch');
  fs.writeFileSync(pj(wtc.created.path, 'worker-note.txt'), 'hello from worker\n', 'utf8');
  git(wtc.created.path, ['add', 'worker-note.txt']);
  assert(git(wtc.created.path, ['commit', '-qm', 'worker fix']).status === 0, 'commit inside worktree failed');
  const wtm = cli(['worktrees', wtDir, '--merge', 'worker-a']);
  assert(wtm.merged && wtm.merged.status === 'merged' && fs.existsSync(pj(gitProj, 'worker-note.txt')), 'worktrees merge integrates worker commit into main tree');
  const wtb = cli(['worktrees', wtDir, '--create', 'worker-b']);
  const wtFile = pj(wtDir, 'worktrees.json');
  const wtDoc = read(wtFile);
  const wb = wtDoc.entries.find((e) => e.label === 'worker-b');
  wb.branch = 'evil/branch'; write(wtFile, wtDoc);
  const wtBadMerge = cli(['worktrees', wtDir, '--merge', 'worker-b'], true);
  assert(/worktrees\.json/.test(wtBadMerge.err), 'worktrees merge must refuse tampered branch data: ' + wtBadMerge.err);
  wb.branch = wtb.created.branch; wb.path = pj(tmp, 'outside-wt'); write(wtFile, wtDoc);
  const wtBadDiscard = cli(['worktrees', wtDir, '--discard', 'worker-b', '--yes'], true);
  assert(/worktrees\.json/.test(wtBadDiscard.err), 'worktrees discard must refuse tampered path data: ' + wtBadDiscard.err);
  wb.path = wtb.created.path; write(wtFile, wtDoc);
  const wtd = cli(['worktrees', wtDir, '--discard', 'worker-b', '--yes']);
  assert(wtd.discarded && wtd.discarded.status === 'discarded', 'worktrees discard removes worktree + branch after --yes');
  const wtl = cli(['worktrees', wtDir]);
  assert(wtl.worktrees.length === 2 && wtl.active === 0, 'worktrees list reports statuses');
  ok('worktrees: isolated create, commit, merge into main tree, discard with --yes');
}

function scenarioSkillLint() {
  const LINT = path.join(HERE, 'lint-skill.mjs');
  const res = runScript(LINT, ['--json']);
  assert(res.ok === true && Array.isArray(res.errors) && res.errors.length === 0, 'lint-skill must pass: ' + JSON.stringify(res.errors || []));
  assert(res.stats.descriptionChars > 0 && res.stats.descriptionChars <= 1024, 'description must stay <= 1024 chars');
  assert(res.stats.skillBytes <= 20000, 'SKILL.md must stay <= 20,000 bytes');
  assert(res.stats.commandsChecked >= 30, 'lint-skill must check the CLI command documentation coverage');
  ok('skill lint: frontmatter description <=1024, SKILL.md <=20KB, version synced, references/commands documented');
}

function scenarioSecurityHardening() {
  // 1) reset --yes must never delete a plain project folder that merely has config.json
  const plain = pj(tmp, 'plain-project');
  fs.mkdirSync(plain, { recursive: true });
  fs.writeFileSync(pj(plain, 'config.json'), '{"x":1}', 'utf8');
  fs.writeFileSync(pj(plain, 'keep.txt'), 'keep', 'utf8');
  cli(['reset', plain, '--yes'], true);
  assert(fs.existsSync(pj(plain, 'keep.txt')) && fs.existsSync(pj(plain, 'config.json')), 'reset must not delete config-only project folders');

  // 2) PNG dimension bomb -> unsupported without allocating
  const good = makePng(8, 8, 1, 2, 3);
  const bomb = Buffer.from(good);
  bomb.writeUInt32BE(0xffffffff, 16); // IHDR width field
  const d = diffPngBuffers(good, bomb);
  assert(d.status === 'unsupported' && /dimensions too large/i.test(d.reason || ''), 'PNG dimension bomb must be rejected as unsupported: ' + JSON.stringify(d));

  // 3) visual diff rejects manifest paths escaping the evidence dir
  const vbase = pj(tmp, 'vd-base'), vcand = pj(tmp, 'vd-cand');
  fs.mkdirSync(vbase, { recursive: true }); fs.mkdirSync(vcand, { recursive: true });
  const badMan = JSON.stringify({ items: [{ id: 'x', files: ['../escape.png'] }] });
  fs.writeFileSync(pj(vbase, 'manifest.json'), badMan);
  fs.writeFileSync(pj(vcand, 'manifest.json'), badMan);
  let threw = false;
  try { buildVisualDiff({ baseDir: vbase, candDir: vcand, round: '01', baseRound: '00' }); } catch { threw = true; }
  assert(threw, 'visual diff must reject manifest paths escaping the evidence dir');

  // 4) lock: fresh empty lock is busy (creation grace); stale lock is claimed; release is owner-only
  const ldir = pj(tmp, 'lockdir'); fs.mkdirSync(ldir, { recursive: true });
  fs.writeFileSync(pj(ldir, '.council.lock'), '', 'utf8');
  let locked = false;
  try { acquireCouncilLock(ldir, {}, { staleMs: 1000, waitMs: 0 }); } catch (e) { locked = e && e.code === 'ELOCKED'; }
  assert(locked, 'fresh empty/corrupt lock must be treated as busy (grace for concurrent creator)');
  const old = new Date(Date.now() - 10000);
  fs.utimesSync(pj(ldir, '.council.lock'), old, old);
  const lock = acquireCouncilLock(ldir, { cmd: 'test' }, { staleMs: 1000, waitMs: 0 });
  assert(fs.existsSync(pj(ldir, '.council.lock')), 'stale lock must be replaced by a fresh lock');
  lock.release();
  assert(!fs.existsSync(pj(ldir, '.council.lock')), 'owner release must remove its lock');

  // 5) prepare rejects evidence manifests with traversal paths and symlinks
  const sproj = makeProject('sec-shop');
  const scfg = pj(tmp, 'configs', 'sec.json');
  write(scfg, quickConfig(sproj, { slug: 'sec', quickVariant: 'super' }));
  const sdir = pj(tmp, 'councils', 'sec');
  cli(['init', sdir, '--config', scfg]);
  const outsideDir = pj(tmp, 'outside-ev'); fs.mkdirSync(outsideDir, { recursive: true });
  fs.writeFileSync(pj(outsideDir, 'a.png'), makePng(64, 64, 1, 2, 3));
  const evilEv = pj(tmp, 'evil-ev'); fs.mkdirSync(evilEv, { recursive: true });
  write(pj(evilEv, 'manifest.json'), { schema: 'oumara-ui-rating/manifest@1', items: [{ id: 'x', kind: 'screen', surface: 'home', viewport: 'mobile', theme: 'light', state: 'default', files: ['../outside-ev/a.png'] }] });
  const badPrep = cli(['prepare', sdir, '00', '--evidence', evilEv], true);
  assert(/اسم ملف بسيط|خارج مجلد الأدلة|غير صالح/.test(badPrep.err), 'prepare must reject ../ path traversal in evidence manifest: ' + badPrep.err);
  const linkEv = pj(tmp, 'link-ev'); fs.mkdirSync(linkEv, { recursive: true });
  let canSymlink = true;
  try { fs.symlinkSync(pj(outsideDir, 'a.png'), pj(linkEv, 'a.png')); } catch { canSymlink = false; }
  if (canSymlink) {
    write(pj(linkEv, 'manifest.json'), { schema: 'oumara-ui-rating/manifest@1', items: [{ id: 'x', kind: 'screen', surface: 'home', viewport: 'mobile', theme: 'light', state: 'default', files: ['a.png'] }] });
    const linkPrep = cli(['prepare', sdir, '00', '--evidence', linkEv], true);
    assert(/symlink/.test(linkPrep.err), 'prepare must reject symlinked evidence files: ' + linkPrep.err);
  }

  // 6) init --force refuses config-only folders too
  const plain2 = pj(tmp, 'plain-project-2');
  fs.mkdirSync(plain2, { recursive: true });
  fs.writeFileSync(pj(plain2, 'config.json'), '{"x":1}', 'utf8');
  fs.writeFileSync(pj(plain2, 'keep.txt'), 'keep', 'utf8');
  const forcePlain = cli(['init', plain2, '--config', scfg, '--force'], true);
  assert(/config\.json/.test(forcePlain.err) && fs.existsSync(pj(plain2, 'keep.txt')), 'init --force must refuse config-only folders: ' + forcePlain.err);

  // 7) verify config gate, report tail redaction, report copy containment, round-id validation
  const proj2 = makeProject('sec2-shop');
  const ev = makeEvidence('sec2-r00', [[10, 20, 30], [40, 50, 60]]);
  const cfg2 = pj(tmp, 'configs', 'sec2.json');
  write(cfg2, quickConfig(proj2, {
    slug: 'sec2', quickVariant: 'super', superQuickJudges: 1, superQuickSkills: ['ui-polish'],
    verify: { commands: ["node -e \"console.log('top-secret-' + 'value-' + 123)\""] },
  }));
  const dir2 = pj(tmp, 'councils', 'sec2');
  cli(['init', dir2, '--config', cfg2]);
  const prep2 = cli(['prepare', dir2, '00', '--evidence', ev]);
  write(prep2.scoreTasks[0].output, superSkillResult('sq-skill-1', 8.0));
  fillOverall(dir2, '00', 8.0);
  cli(['ingest', dir2, '00']);

  const noFlag = cli(['verify', dir2, '00'], true);
  assert(/--allow-config-verify/.test(noFlag.err), 'verify must refuse config commands without --allow-config-verify: ' + noFlag.err);
  const verifyFile = pj(dir2, 'rounds', 'round-00', 'verify.json');
  assert(!fs.existsSync(verifyFile), 'refused verify must not write verify.json');
  const vOk = cli(['verify', dir2, '00', '--allow-config-verify']);
  assert(vOk.status === 'pass' && vOk.passed === 1, 'verify --allow-config-verify runs config commands');
  const vDoc = read(verifyFile);
  assert(vDoc.source === 'config' && /top-secret-value-123/.test(vDoc.commands[0].stdoutTail || ''), 'verify.json keeps source=config and command output tail');

  // Tamper with evidence after prepare: report must skip traversal paths and symlinks while still copying real files.
  const evDir = pj(dir2, 'rounds', 'round-00', 'evidence');
  const manPath = pj(evDir, 'manifest.json');
  const man = read(manPath);
  const outside = pj(tmp, 'sec2-outside.png');
  fs.writeFileSync(outside, makePng(64, 64, 9, 8, 7));
  const files = ['../escape.png'];
  if (canSymlink) {
    try { fs.symlinkSync(outside, pj(evDir, 'link.png')); files.push('link.png'); } catch { /* no symlink privilege */ }
  }
  man.items.push({ id: 'escape', kind: 'screen', surface: 'home', viewport: 'mobile', theme: 'light', state: 'default', files });
  write(manPath, man);
  const rep2 = cli(['report', dir2, '--no-auto-open']);
  const rd2 = read(pj(dir2, 'report', 'report-data.json'));
  const r00 = rd2.rounds.find((r) => r.round === '00');
  assert(r00 && r00.verify && r00.verify.source === 'config', 'report keeps the sanitized verify summary');
  const vc = r00.verify.commands[0];
  assert(vc.outputOmitted === true && !('stdoutTail' in vc) && !('stderrTail' in vc), 'report verify command must omit stdout/stderr tails');
  const repText = fs.readFileSync(pj(dir2, 'report', 'report-data.json'), 'utf8') + fs.readFileSync(pj(dir2, 'report', 'report-data.js'), 'utf8');
  assert(!repText.includes('top-secret-value-123'), 'report data must not leak verify output');
  const copied0 = pj(dir2, 'report', 'assets', 'rounds', '00');
  assert(!fs.existsSync(pj(copied0, 'escape.png')) && !fs.existsSync(pj(copied0, 'link.png')) && rep2.copiedFiles === 5, 'report must skip traversal/symlinked evidence files (copied ' + rep2.copiedFiles + ')');

  const badDismiss = cli(['dismiss', dir2, '--round', '../x', '--gate', 'A1', '--reason', 'x'], true);
  assert(/--round/.test(badDismiss.err), 'dismiss must reject invalid round ids: ' + badDismiss.err);
  const badTarget = cli(['target', dir2, '--round', '../x'], true);
  assert(/--round/.test(badTarget.err), 'target must reject invalid round ids: ' + badTarget.err);

  ok('security hardening: reset safety, PNG bounds, visual-diff containment, lock ownership/grace, evidence traversal/symlink');
  ok('security hardening 2: config-only force guard, verify config gate + report tail redaction, report copy containment, round-id validation');
}

function scenarioReportThemeGuard() {
  const appDir = pj(HERE, '..', 'report-app');
  const html = fs.readFileSync(pj(appDir, 'index.html'), 'utf8');
  for (const meta of ['supported-color-schemes', 'nightmode', 'darkreader-lock']) {
    assert(new RegExp(`name="${meta}"`).test(html), `report-app/index.html needs the ${meta} meta`);
  }
  assert(/SamsungBrowser/.test(html) && /data-forced-dark/.test(html), 'report-app/index.html needs the Samsung forced-dark detector');
  const css = fs.readFileSync(pj(appDir, 'src', 'style.css'), 'utf8');
  assert(/color-scheme:\s*only dark/.test(css) && /color-scheme:\s*only light/.test(css), 'report themes must declare color-scheme: only dark/light');
  assert(/:root\[data-forced-dark\]/.test(css) && /brightness\(1\.43\)/.test(css) && /#oumara-primary/.test(css), 'report-app style.css needs the tuned forced-dark theme + primary filter');
  const themeTs = fs.readFileSync(pj(appDir, 'src', 'lib', 'theme.ts'), 'utf8');
  assert(/only \$\{value\}/.test(themeTs), 'theme.ts must set color-scheme only <theme>');
  const fd = fs.readFileSync(pj(appDir, 'src', 'lib', 'forced-dark.ts'), 'utf8');
  assert(/restoreMatrix/.test(fd) && /PRIMARY_FILTER_MATRIX/.test(fd), 'forced-dark helper must exist');
  const distHtml = fs.readFileSync(pj(appDir, 'dist', 'index.html'), 'utf8');
  assert(/SamsungBrowser/.test(distHtml) && /name="darkreader-lock"/.test(distHtml), 'built report-app/dist/index.html must keep the forced-dark meta + detector');
  const distCss = fs.readdirSync(pj(appDir, 'dist', 'app')).filter((f) => /\.(css|js)$/.test(f)).map((f) => fs.readFileSync(pj(appDir, 'dist', 'app', f), 'utf8')).join('\n');
  assert(/data-forced-dark/.test(distCss) && /color-scheme:\s*(?:only\s+dark|dark\s+only)/.test(distCss), 'built report-app CSS must keep the tuned forced-dark theme');
  ok('report theme guard: only color-scheme, Dark Reader/nightmode metas, Samsung forced-dark detector + tuned dark block + primary filter in built report');
}

// ---------- driver ----------
try {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oumara-rating-selftest-'));
  // Fake installed Impeccable >= min version so skill/dual panels pass the hard requirement deterministically.
  const fakeImp = pj(tmp, 'fake-impeccable');
  fs.mkdirSync(pj(fakeImp, 'scripts'), { recursive: true });
  fs.writeFileSync(pj(fakeImp, 'SKILL.md'), '---\nname: impeccable\nmetadata:\n  version: 4.13.16\n---\n# fake impeccable for selftest\n', 'utf8');
  fs.writeFileSync(pj(fakeImp, 'scripts', 'VERSION'), '0.1.51\n', 'utf8');
  process.env.OUMARA_IMPECCABLE_ROOT = fakeImp;
  scenarioSkillLint();
  scenarioReportThemeGuard();
  scenarioSecurityHardening();
  scenarioDualClimb();
  scenarioReviewAndEdge();
  scenarioResumeAndExisting();
  scenarioQuickMode();
  scenarioSuperQuick();
  scenarioPatternPatterns();
  scenarioLegacyMigration();
  scenarioSystemsV4();
  console.log(`\nSELFTEST PASSED (${checks} checks)`);
} catch (e) {
  console.error(`\nSELFTEST FAILED: ${e && e.message ? e.message : String(e)}`);
  process.exitCode = 1;
} finally {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
}
