#!/usr/bin/env node
// Zero-dependency end-to-end self-test for the oumara-ui-ux-rating CLI.
// Node 18+ ESM. Runs entirely inside a fresh OS temp dir; never touches the skill folder or user files.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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
const cli = (args, expectFail = false) => runScript(CLI, args, expectFail);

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
function makeProject() {
  const proj = pj(tmp, 'shop');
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
  };
}
function fillScores(prep, seats, fn) {
  for (const seat of seats) {
    const t = prep.scoreTasks.find((x) => x.seat === seat.id);
    assert(t, 'no scoreTask for seat ' + seat.id);
    write(t.output, fn(seat));
  }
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
      { id: 'skill-craft', kind: 'skill', label: 'Craft', skills: ['ui-polish'], owns: ['hierarchy', 'layout', 'typography', 'color_theme', 'consistency'] },
      { id: 'skill-beh', kind: 'skill', label: 'Behavior', skills: ['ux-check'], owns: ['behavior', 'affordance', 'copy_rtl', 'a11y', 'responsive'] },
    ],
  };
  const cfgPath = pj(tmp, 'cfg-dual.json'); write(cfgPath, cfg);
  const dir = pj(tmp, 'council-dual');

  const init = cli(['init', dir, '--config', cfgPath]);
  assert(init.activeSeats.length === 4, 'init should activate 4 seats');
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
  for (const sid of ['skill-craft', 'skill-beh']) {
    assert(fs.existsSync(pj(meta.packages[sid].dir, 'measured', 'a11y.json')) && fs.existsSync(pj(meta.packages[sid].dir, 'measured', 'behavior.json')), `measured files not copied to skill seat ${sid}`);
  }
  assert(!fs.existsSync(pj(meta.packages['img-a'].dir, 'measured')), 'measured leaked into image seat package');
  assert(m1.inJudgePackages.length === 2, 'measure should report exactly the 2 skill packages');
  assert(m2.summary && /فحوصات/.test(m2.summary), 'auto-derived summary missing');
  ok('measure 00 (explicit + derived summaries, copied to skill seats only)');

  const prog0 = cli(['progress', dir, '00']);
  assert(prog0.scores.done === 0 && prog0.complete === false, 'progress should show 0 done before outputs');
  fillScores(prep, seats, (s) => scoreFor(s, 7));
  const prog1 = cli(['progress', dir, '00']);
  assert(prog1.scores.done === 4 && prog1.complete === true, 'progress should show all judges done');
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
  fillScores(prep, seats, (s) => scoreFor(s, 7, { hierarchy: 0.5 }));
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
  ing = cli(['ingest', dir, '02']);
  assert(ing.complete, '02 ingest incomplete');
  const dec02 = cli(['decide', dir, '02', '--changes', 'محاولة سيئة']);
  assert(dec02.outcome === 'revert' && dec02.keptRound === '01', '02 should revert, kept must stay 01');
  ok('02 revert (keptRound stays 01)');

  // 02r — survivor: better scores + a blocker with diacritics
  prep = cli(['prepare', dir, '02r', '--evidence', ev02r]);
  const adj = { hierarchy: 0.5, typography: 0.5, behavior: 0.5, copy_rtl: 0.5 };
  fillScores(prep, seats, (s) => scoreFor(s, 8.5, adj));
  const blockerPath = prep.scoreTasks.find((t) => t.seat === 'skill-beh').output;
  const blockerJudge = read(blockerPath);
  blockerJudge.blockers.push({ criterion: 'copy_rtl', title: 'مَقالٌ إضافي مَقصوص', where: 'src/components/Toast.tsx:1', why: 'النص مش كامل' });
  write(blockerPath, blockerJudge);
  fillCompare(dir, '02r', prep, 'candidate');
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
    productBrief: 'منتج تجريبي', scope: baseScope,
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
  write(prepR.scoreTasks[0].output, scoreFor({ id: 'img-r', owns: ['hierarchy', 'layout', 'typography', 'color_theme', 'consistency', 'behavior', 'affordance', 'copy_rtl', 'a11y', 'responsive'], kind: 'image', label: 'R' }, 8));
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
    productBrief: 'منتج تجريبي', scope: baseScope,
    target: 8, floorOffset: 1.5, maxRounds: 3,
    seats: [{ id: 'img-e', kind: 'image', label: 'E', model: 'x/y', compare: true }],
  };
  const cfgCP = pj(tmp, 'cfg-climb.json'); write(cfgCP, cfgC);
  const dirC = pj(tmp, 'council-climb');
  cli(['init', dirC, '--config', cfgCP]);
  const evC = makeEvidence('climb-0', [[140, 140, 40], [160, 80, 100]]);
  const owns = ['hierarchy', 'layout', 'typography', 'color_theme', 'consistency', 'behavior', 'affordance', 'copy_rtl', 'a11y', 'responsive'];
  const seatC = { id: 'img-e', kind: 'image', label: 'E', owns };
  let prep = cli(['prepare', dirC, '00', '--evidence', evC]);
  write(prep.scoreTasks[0].output, scoreFor(seatC, 7));
  cli(['ingest', dirC, '00']);
  prep = cli(['prepare', dirC, '00b']);
  write(prep.scoreTasks[0].output, scoreFor(seatC, 7.5));
  cli(['ingest', dirC, '00b']);
  const nC = cli(['noise', dirC]);
  assert(nC.noise === 1.0, 'edge baseline noise should be 1.0');
  ok('climb baseline 00/00b + noise = 1.0');

  prep = cli(['prepare', dirC, '01', '--evidence', evC]); // SAME evidence as kept round 00
  write(prep.scoreTasks[0].output, scoreFor(seatC, 9));
  fillCompare(dirC, '01', prep, 'candidate');
  cli(['ingest', dirC, '01']);
  const err = cli(['decide', dirC, '01'], true);
  assert(/مطابقة/.test(err.err), 'expected identical-evidence rejection mentioning مطابقة, got: ' + err.err);
  ok('decide refuses identical evidence (stderr mentions مطابقة)');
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
    productBrief: 'منتج تجريبي لاختبار الاستكمال.', project: {}, scope,
    target: 8, floorOffset: 1.5, maxRounds: 4, pauseAfterLosses: 2, noiseFloor: 1,
    seats: [{ id: 'img-r', kind: 'image', label: 'R', model: 'x/y', compare: true }],
  };
  const cfgPath = pj(tmp, 'cfg-resume.json'); write(cfgPath, cfg);
  const first = cli(['init', dir, '--config', cfgPath]);
  assert(first.newCopy === false, 'first init should not be a copy');
  const seatR = { id: 'img-r', kind: 'image', label: 'R', owns: ['hierarchy', 'layout', 'typography', 'color_theme', 'consistency', 'behavior', 'affordance', 'copy_rtl', 'a11y', 'responsive'] };
  const seats = [seatR];

  // 1) resume baseline 00 judging (partial) → ingest → 00b → noise
  let st = cli(['status', dir]);
  assert(st.stage === 'baseline-00-not-started', 'fresh status stage: ' + st.stage);
  const evR0 = makeEvidence('resume-r00', [[15, 40, 90]]);
  let prep = cli(['prepare', dir, '00', '--evidence', evR0]);
  st = cli(['status', dir]);
  assert(st.stage === 'baseline-00-judging' && st.inProgress && st.inProgress.round === '00' && st.inProgress.scores.pending.length === 1, 'status should resume baseline 00 judging: ' + JSON.stringify({ stage: st.stage, inProgress: st.inProgress }));
  assert(/ingest 00/.test(st.next) && /R/.test(st.next), 'baseline 00 judging next should mention pending seat + ingest: ' + st.next);
  const prog00 = cli(['progress', dir, '00']);
  assert(prog00.ok && prog00.scores.pending.length === 1 && prog00.complete === false, 'progress should still work after refactor');

  fillScores(prep, seats, (s) => scoreFor(s, 7));
  st = cli(['status', dir]);
  assert(st.stage === 'baseline-00-judging' && st.inProgress.scores.pending.length === 0 && /ingest 00/.test(st.next), 'status after all 00 outputs should point at ingest 00: ' + JSON.stringify({ stage: st.stage, next: st.next }));
  cli(['ingest', dir, '00']);
  st = cli(['status', dir]);
  assert(st.stage === 'baseline-00b-not-started' && /00b/.test(st.next) && /noise/.test(st.next), 'status after ingest 00 should point at 00b: ' + JSON.stringify({ stage: st.stage, next: st.next }));

  prep = cli(['prepare', dir, '00b']);
  fillScores(prep, seats, (s) => scoreFor(s, 7.5));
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
  assert(st.stage === 'candidate-judging' && st.inProgress.round === '01' && st.inProgress.scores.pending.length === 1 && st.inProgress.compare.pending.length === 1, 'status should resume candidate 01 before judge outputs: ' + JSON.stringify({ stage: st.stage, inProgress: st.inProgress }));
  assert(/ingest 01/.test(st.next) && /مقارنة عمياء/.test(st.next), 'candidate 01 next should mention compare + ingest: ' + st.next);
  fillScores(prep, seats, (s) => scoreFor(s, 8.5)); // scores only, compare still pending
  st = cli(['status', dir]);
  assert(st.stage === 'candidate-judging' && st.inProgress.scores.pending.length === 0 && st.inProgress.compare.pending.length === 1 && /مقارنة عمياء/.test(st.next), 'status should flag pending blind compare: ' + JSON.stringify({ stage: st.stage, next: st.next }));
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

// ---------- driver ----------
try {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oumara-rating-selftest-'));
  scenarioDualClimb();
  scenarioReviewAndEdge();
  scenarioResumeAndExisting();
  console.log(`\nSELFTEST PASSED (${checks} checks)`);
} catch (e) {
  console.error(`\nSELFTEST FAILED: ${e && e.message ? e.message : String(e)}`);
  process.exitCode = 1;
} finally {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
}
