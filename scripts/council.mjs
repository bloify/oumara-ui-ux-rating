#!/usr/bin/env node
// OUMARA UI & UX Rating — council CLI (zero dependencies, Node 18+)
// Deterministic bookkeeping for: blind judging packages, ingestion, noise, diffs,
// keep/revert decisions, blockers, target checks, and the bilingual Vue report.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  atomicWriteFileSync, withCouncilLock, CouncilLockError,
  normalizeBudgetConfig, validateBudgetConfig, summarizeBudget, checkBudgetForAddition, normalizeUsageEntry,
  computeCoverage, buildVisualDiff, computeIssueLedger, issueKey, computeCalibration,
  validateLocalPatterns, mergePatternLibrary, relevantPatterns, normText, R4, USAGE_KINDS,
} from './lib/systems.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(SCRIPT_DIR, '..');
const ASSETS_DIR = path.join(SKILL_DIR, 'assets');
const REFS_DIR = path.join(SKILL_DIR, 'references');

const SCORE_SCHEMA = 'oumara-ui-rating/judge-score@1';
const COMPARE_SCHEMA = 'oumara-ui-rating/judge-compare@1';

const CRITERIA = [
  { key: 'overall_look', ar: 'الشكل العام', short: 'Overall look' },
  { key: 'layout', ar: 'التخطيط والتسلسل البصري', short: 'Layout & visual hierarchy' },
  { key: 'typography', ar: 'الخطوط والقراءة', short: 'Typography' },
  { key: 'color_theme', ar: 'الألوان والتباين والثيمات', short: 'Color & themes' },
  { key: 'consistency', ar: 'الاتساق وهوية النظام', short: 'Consistency' },
  { key: 'behavior', ar: 'السلوك والاستجابة والمتانة', short: 'Behavior' },
  { key: 'affordance', ar: 'وضوح الإجراءات والتنقل', short: 'Affordance' },
  { key: 'copy_rtl', ar: 'الكتابة والـ RTL والمحتوى', short: 'Copy & RTL' },
  { key: 'a11y', ar: 'إمكانية الوصول المرئية', short: 'Accessibility' },
  { key: 'responsive', ar: 'التجاوب عبر المقاسات', short: 'Responsive' },
];
const CRITERIA_KEYS = CRITERIA.map((c) => c.key);
const CRITERIA_BY_KEY = Object.fromEntries(CRITERIA.map((c) => [c.key, c]));
// Rubric 3.0: overall_look is the primary indicator (weight x2, own Impeccable-only judge + Lead
// executor); the other 9 are judged by the skill/image panels. hierarchy + layout were merged into
// the single layout indicator.
const OVERALL_KEY = 'overall_look';
const PANEL_CRITERIA_KEYS = CRITERIA_KEYS.filter((k) => k !== OVERALL_KEY);
const CRITERIA_WEIGHTS = Object.fromEntries(CRITERIA_KEYS.map((k) => [k, k === OVERALL_KEY ? 2 : 1]));
const WEIGHT_TOTAL = Object.values(CRITERIA_WEIGHTS).reduce((a, b) => a + b, 0);

const BENCH_SKILLS = [
  'ui-ux-pro-max', 'ui-polish', 'design-tokens', 'impeccable', 'ui-ux', 'no-ui-slop',
  'ux-check', 'ui-ux-active', 'ui-ux-passive', 'motion', 'review-animations',
  'arabic-ui', 'rtl-ui', 'dualkit-rtl-layout', 'dualkit-type-pairing', 'dualkit-bilingual-copy', 'ux-writing',
  'mobile-native', 'web-design-guidelines', 'allyward', 'allyward-browser-audit', 'break-ui', 'dualkit-gulf-formats', 'dualkit-convert',
  'ui-ux-form', 'ui-ux-dialog', 'ui-ux-table', 'ui-ux-tabs', 'ui-ux-chart', 'ui-ux-date',
  'design-taste-frontend', 'minimalist-ui', 'design-system', 'page-craft', 'dashboard-pro', 'asset-check',
  'unslop', 'taste-copywriting', 'diagram-design', 'awesome-design-md',
  'playwright', 'playwright-cli', 'playwright-best-practices', 'webapp-testing',
  'android-emulator', 'ios-simulator', 'agent-device', 'eas-simulator',
];
// Workflow skills (obra/superpowers v7.1.0) — for the orchestrator and fix workers, not judge seats.
const WORKFLOW_SKILLS = [
  'using-superpowers', 'brainstorming', 'writing-plans', 'executing-plans', 'subagent-driven-development',
  'dispatching-parallel-agents', 'using-git-worktrees', 'test-driven-development', 'systematic-debugging',
  'requesting-code-review', 'receiving-code-review', 'verification-before-completion',
  'finishing-a-development-branch', 'writing-skills', 'diagnosing-superpowers',
];

const VIEWPORT_AR = { mobile: 'موبايل', tablet: 'تابلت', web: 'ويب', desktop: 'ديسكتوب' };
const THEME_AR = { light: 'نهاري', dark: 'ليلي', auto: 'تلقائي' };

// Impeccable is the mandatory governing quality layer for every skill panel (deep and quick).
const IMPECCABLE_MIN_VERSION = '4.13.16';
const RUBRIC_VERSION = '3.0';
const GATE_SCHEMA = 'oumara-ui-rating/gate@1';
// Super Quick (mode: "quick" + quickVariant: "super"): no skill-choice calls and no per-skill
// calls — one comprehensive judge per active panel (default 1, configurable 1–3) scores the 9
// panel indicators with a fixed skill bundle + mandatory impeccable; image judges embed the blind
// A/B compare in the same call. The overall_look indicator is always judged separately by the
// Impeccable-only overall judge(s).
const SUPER_QUICK_DEFAULT_SKILLS = ['ui-ux-pro-max', 'ui-polish', 'allyward', 'arabic-ui'];
const SUPER_QUICK_MAX_JUDGES = 3;
const OVERALL_MAX_JUDGES = 3;
const IMPECCABLE_MAP = {
  overall_look: { primary: ['critique', 'audit', 'polish', 'layout', 'typeset', 'colorize', 'extract', 'document', 'detect', 'adapt', 'clarify', 'distill', 'harden', 'animate', 'onboard', 'optimize'], support: [] },
  layout: { primary: ['layout', 'distill', 'critique', 'adapt', 'audit', 'polish'], support: [] },
  typography: { primary: ['typeset', 'harden', 'audit', 'extract', 'document'], support: [] },
  color_theme: { primary: ['audit', 'colorize', 'extract', 'document'], support: [] },
  consistency: { primary: ['detect', 'audit', 'extract', 'document', 'polish'], support: [] },
  behavior: { primary: ['harden', 'animate', 'onboard', 'critique', 'optimize'], support: [] },
  affordance: { primary: ['polish', 'clarify', 'critique', 'onboard'], support: [] },
  copy_rtl: { primary: ['clarify', 'harden', 'audit', 'typeset'], support: [] },
  a11y: { primary: ['audit', 'detect', 'polish'], support: [] },
  responsive: { primary: ['adapt', 'audit', 'harden'], support: [] },
};
function impeccableAllowedCommands(key) {
  const m = IMPECCABLE_MAP[key];
  return m ? [...new Set([...m.primary, ...m.support])] : [];
}
function impeccableGuideForKeys(keys) {
  return keys.map((k) => {
    const m = IMPECCABLE_MAP[k];
    if (!m) return `- **${k}**`;
    const sup = m.support.length ? `؛ مساعد: ${m.support.map((x) => `\`${x}\``).join(', ')}` : '';
    return `- **${k}** — الأساسي: ${m.primary.map((x) => `\`${x}\``).join(', ')}${sup}`;
  }).join('\n');
}
function semverGte(a, b) {
  const pa = String(a || '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return true;
}
function defaultSkillRoots() {
  const home = process.env.USERPROFILE || process.env.HOME || '';
  return [
    pj(home, '.claude', 'skills'), pj(home, '.agents', 'skills'), pj(home, '.codex', 'skills'),
    pj(home, '.opencode', 'skills'), pj(home, '.config', 'opencode', 'skills'),
  ];
}
// Installed copies of a specialist skill (SKILL.md present). Skill judges ARE allowed to read
// these files (and impeccable's) even though they live outside the judge's isolated package:
// that is the one isolation exception, so a judge never records a gap just because the skill
// file sits outside its package.
function findSkillDirs(name) {
  const roots = [process.env.OUMARA_SKILLS_ROOT, ...defaultSkillRoots()].filter(Boolean);
  const dirs = [];
  const seen = new Set();
  for (const root of roots) {
    const p = pj(root, name);
    const key = path.resolve(p).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (exists(pj(p, 'SKILL.md'))) dirs.push(p);
  }
  return dirs;
}
function skillReadHint(names) {
  const lines = [];
  const seenNames = new Set();
  for (const name of names || []) {
    if (seenNames.has(name)) continue;
    seenNames.add(name);
    const dirs = findSkillDirs(name);
    if (dirs.length) {
      lines.push(`- \`${name}\` → \`${dirs[0]}\` (اقرأ \`SKILL.md\` والمراجع المرتبطة اللي تحتاجها${dirs.length > 1 ? '؛ نسخ تانية مثبتة: ' + dirs.slice(1).map((d) => '`' + d + '`').join('، ') : ''})`);
    } else {
      lines.push(`- \`${name}\` → مش لاقيها مثبتة في مجلدات المهارات المعتادة؛ استخدم أداة \`skill\` لو متاحة، ولو فعلًا مش متاحة سجّل gap.`);
    }
  }
  return lines.join('\n');
}
function findImpeccable() {
  const base = { required: true, minVersion: IMPECCABLE_MIN_VERSION, installed: false, version: null, engine: null, path: null, ok: false };
  const override = process.env.OUMARA_IMPECCABLE_ROOT ? String(process.env.OUMARA_IMPECCABLE_ROOT) : '';
  const candidates = override ? [override] : defaultSkillRoots().map((r) => pj(r, 'impeccable'));
  const seen = new Set();
  const found = [];
  for (const p of candidates) {
    const key = path.resolve(p).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const sm = pj(p, 'SKILL.md');
    if (!exists(sm)) continue;
    let text = '';
    try { text = readText(sm); } catch { continue; }
    const vm = text.match(/^\s*version:\s*["']?([0-9][0-9.]*)["']?/m);
    const version = vm ? vm[1] : null;
    let engine = null;
    try { if (exists(pj(p, 'scripts', 'VERSION'))) engine = readText(pj(p, 'scripts', 'VERSION')).trim() || null; } catch { /* ignore */ }
    if (!version) continue;
    found.push({ ...base, installed: true, version, engine, path: p, ok: semverGte(version, IMPECCABLE_MIN_VERSION) });
  }
  found.sort((a, b) => (semverGte(a.version, b.version) ? -1 : 1) * (a.version === b.version ? 0 : 1));
  const pick = found.find((f) => f.ok) || found[0];
  if (pick) return pick;
  return { ...base, error: `مش لاقي مهارة impeccable مثبتة (الحد الأدنى ${IMPECCABLE_MIN_VERSION}).` };
}
function ensureImpeccableForSkillPanel(config) {
  if (!['skill', 'dual'].includes(config.panel)) return null;
  const imp = findImpeccable();
  if (!imp.ok) {
    const why = imp.installed
      ? `المثبت ${imp.version} أقدم من ${IMPECCABLE_MIN_VERSION} — شغّل npx impeccable update (بعد موافقة المستخدم).`
      : `مش مثبتة — ثبّتها بالأمر الرسمي npx impeccable install (بعد موافقة المستخدم).`;
    fail(`مهارة impeccable إجبارية لأي مجلس فيه لجنة مهارات (panel: ${config.panel}). ${why}`);
  }
  return imp;
}
function impeccableBlockErrors(block, keys) {
  const errs = [];
  if (!block || typeof block !== 'object' || Array.isArray(block)) return ['impeccable: مطلوب object فيه skill/version/commands/findings/gateReviewed.'];
  if (block.skill !== 'impeccable') errs.push('impeccable.skill لازم "impeccable".');
  if (typeof block.version !== 'string' || !block.version.trim()) errs.push('impeccable.version مطلوب.');
  if (!Array.isArray(block.commands) || !block.commands.length || block.commands.some((x) => typeof x !== 'string' || !x.trim())) errs.push('impeccable.commands لازم فيها أمر/أوامر impeccable استخدمتها.');
  else {
    const cmds = new Set(block.commands.map((x) => x.trim()));
    for (const k of keys) {
      const allowed = impeccableAllowedCommands(k);
      if (!allowed.some((cmd) => cmds.has(cmd))) errs.push(`impeccable.commands لازم تشمل أمرًا واحدًا على الأقل من أوامر مؤشر ${k}: ${allowed.join(', ')}.`);
    }
  }
  if (!Array.isArray(block.findings) || block.findings.some((x) => typeof x !== 'string')) errs.push('impeccable.findings لازم array نصوص (تقدر تكون فاضية).');
  if (block.gateReviewed !== true) errs.push('impeccable.gateReviewed لازم true (راجع بوابة الفحص المشتركة).');
  return errs;
}

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------
const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
const nowIso = () => new Date().toISOString();
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const round1 = (x) => Math.round(x * 10) / 10;
const round2 = (x) => Math.round(x * 100) / 100;
// Arabic-tolerant normalization for matching free text (owner writes Arabic without tashkeel).
const AR_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
function normAr(s) {
  return String(s || '')
    .replace(AR_DIACRITICS, '')
    .replace(/\u0640+/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
const norm = (s) => normAr(s);
const pj = (...parts) => path.join(...parts);

function fail(msg) {
  const e = new Error(msg);
  e.isUserError = true;
  throw e;
}

function readText(p) {
  return fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
}

function readJsonLoose(p) {
  const raw = readText(p).trim();
  try { return JSON.parse(raw); } catch { /* try to recover */ }
  const stripped = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try { return JSON.parse(stripped); } catch { /* continue */ }
  const first = stripped.indexOf('{');
  const last = stripped.lastIndexOf('}');
  if (first >= 0 && last > first) {
    try { return JSON.parse(stripped.slice(first, last + 1)); } catch { /* fall through */ }
  }
  fail(`مش قادر أقرأ JSON من الملف: ${p}`);
}

function writeJson(p, obj) {
  atomicWriteFileSync(p, JSON.stringify(obj, null, 2) + '\n', 'utf8');
}

function writeText(p, text) {
  atomicWriteFileSync(p, text, 'utf8');
}

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function copyFile(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

function ensureDir(p) { fs.mkdirSync(p, { recursive: true }); }

function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2) { flags[a.slice(2, eq)] = a.slice(eq + 1); continue; }
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) flags[key] = true;
      else { flags[key] = next; i++; }
    } else pos.push(a);
  }
  return { pos, flags };
}

function renderTemplate(str, map) {
  return str.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, k) => (k in map ? String(map[k]) : m));
}

// Find the git repo root containing `dir` (walks up). Handles .git dirs and worktree .git files.
function findGitContext(dir) {
  let cur = path.resolve(dir);
  for (let i = 0; i < 12; i++) {
    const g = pj(cur, '.git');
    if (exists(g)) {
      let gitDir = g;
      try {
        if (fs.statSync(g).isFile()) {
          const txt = readText(g).trim();
          const m = txt.match(/^gitdir:\s*(.+)$/i);
          if (m) gitDir = path.resolve(cur, m[1].trim());
        }
      } catch { /* keep g */ }
      return { root: cur, gitDir };
    }
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return null;
}

// Add a local exclude entry so nothing inside .oumara/ (council artifacts) is ever committed.
function ensureOumaraGitExcluded(councilDir) {
  const ctx = findGitContext(councilDir);
  if (!ctx) return null;
  const resolved = path.resolve(councilDir);
  // Prefer the nearest ancestor segment named ".oumara" (the folder the owner never wants committed).
  let targetDir = resolved;
  const parts = resolved.split(path.sep);
  const idx = parts.lastIndexOf('.oumara');
  if (idx >= 0) targetDir = parts.slice(0, idx + 1).join(path.sep) || path.sep;
  let rel = path.relative(ctx.root, targetDir).replace(/\\/g, '/');
  if (!rel || rel.startsWith('..')) rel = path.relative(ctx.root, resolved).replace(/\\/g, '/');
  const pattern = rel.endsWith('/') ? rel : rel + '/';
  const infoDir = pj(ctx.gitDir, 'info');
  const excludePath = pj(infoDir, 'exclude');
  ensureDir(infoDir);
  let txt = exists(excludePath) ? readText(excludePath) : '';
  const lines = txt.split(/\r?\n/).map((l) => l.trim());
  let added = false;
  if (!lines.includes(pattern) && !lines.includes('.oumara/') && !lines.includes('.oumara')) {
    if (txt && !txt.endsWith('\n')) txt += '\n';
    txt += `\n# OUMARA UI & UX Rating — never commit rating artifacts\n${pattern}\n`;
    fs.writeFileSync(excludePath, txt, 'utf8');
    added = true;
  }
  return { gitRoot: ctx.root, excludePath, pattern, added };
}

function fmtBytes(n) {
  const b = Number(n) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function dirStats(p) {
  let files = 0, bytes = 0;
  if (!exists(p)) return { files, bytes };
  const stack = [p];
  while (stack.length) {
    const cur = stack.pop();
    let st;
    try { st = fs.statSync(cur); } catch { continue; }
    if (st.isDirectory()) {
      let entries = [];
      try { entries = fs.readdirSync(cur); } catch { /* ignore */ }
      for (const e of entries) stack.push(pj(cur, e));
    } else if (st.isFile()) { files++; bytes += st.size; }
  }
  return { files, bytes };
}

function cleanupPlan(dir) {
  const tempPaths = [pj(dir, 'judging'), pj(dir, 'capture'), pj(dir, 'captures')].filter(exists);
  const roundsDir = pj(dir, 'rounds');
  const evidencePaths = exists(roundsDir)
    ? fs.readdirSync(roundsDir).filter((r) => r.startsWith('round-')).map((r) => pj(roundsDir, r, 'evidence')).filter(exists)
    : [];
  const reportPaths = [pj(dir, 'report', 'assets')].filter(exists);
  const sum = (paths) => { const t = { files: 0, bytes: 0 }; for (const p of paths) { const s = dirStats(p); t.files += s.files; t.bytes += s.bytes; } return t; };
  const temp = sum(tempPaths), evidence = sum(evidencePaths), report = sum(reportPaths);
  const mk = (label, paths, st, note) => ({ label, note, paths, files: st.files, bytes: st.bytes, human: fmtBytes(st.bytes) });
  return {
    dir,
    categories: {
      temp: mk('كاش مؤقت: حزم الحكام المعزولة (صور مكررة) ومجلدات التصوير المؤقتة', tempPaths, temp, 'مسحه آمن: مش بيأثر على الدرجات ولا التقرير النهائي'),
      evidence: mk('صور الأدلة الأصلية المخزنة في الجولات (rounds/*/evidence)', evidencePaths, evidence, 'مسحها يخلي التقرير شغال زي ما هو، بس مش هتقدر تعيد التحكيم/المقارنة على الجولات القديمة من غير تصوير جديد'),
      reportAssets: mk('صور التقرير النهائي (report/assets)', reportPaths, report, 'سيبها — لو مسحتها صور التقرير هتختفي'),
    },
    reclaimable: (() => { const t = { files: temp.files + evidence.files, bytes: temp.bytes + evidence.bytes }; return { files: t.files, bytes: t.bytes, human: fmtBytes(t.bytes) }; })(),
  };
}

function readAsset(name) { return readText(pj(ASSETS_DIR, name)); }
function readRef(name) { return readText(pj(REFS_DIR, name)); }

function roundDir(dir, round) { return pj(dir, 'rounds', `round-${round}`); }
function roundRole(round) { return round === '00' ? 'baseline' : round === '00b' ? 'baseline-check' : 'candidate'; }
function validRoundId(r) { return /^(00b|00|(0[1-9]|[1-9]\d)r?)$/.test(String(r)); }
function roundLabel(r) {
  if (r === '00') return 'الجولة 0 — الأساس';
  if (r === '00b') return 'الجولة 0ب — إعادة قياس';
  const m = String(r).match(/^(\d+)(r?)$/);
  return `الجولة ${Number(m[1])}${m[2] ? ' (فحص المتبقي)' : ''}`;
}

// ---------------------------------------------------------------------------
// Config & state
// ---------------------------------------------------------------------------
function normalizeConfig(raw) {
  const c = structuredClone(raw || {});
  c.schema = 'oumara-ui-rating/config@1';
  c.runType = c.runType || 'climb';
  c.panel = c.panel || 'dual';
  c.mode = c.mode === undefined ? 'deep' : String(c.mode);
  const rawQuickVariant = c.quickVariant;
  if (c.mode === 'quick') {
    c.quickVariant = rawQuickVariant === undefined || rawQuickVariant === null || rawQuickVariant === ''
      ? 'standard' : String(rawQuickVariant);
  } else {
    if (rawQuickVariant !== undefined && rawQuickVariant !== null && rawQuickVariant !== '') c._badQuickVariant = true;
    delete c.quickVariant;
  }
  const rawIpj = c.indicatorsPerJudge === undefined ? 2
    : (typeof c.indicatorsPerJudge === 'string' && c.indicatorsPerJudge.trim() !== '' ? Number(c.indicatorsPerJudge) : c.indicatorsPerJudge);
  c.indicatorsPerJudge = rawIpj;
  // Super Quick knobs (validated even outside super variant so typos never pass silently).
  const rawSqj = c.superQuickJudges === undefined || c.superQuickJudges === null || c.superQuickJudges === '' ? 1
    : (typeof c.superQuickJudges === 'string' ? Number(c.superQuickJudges) : c.superQuickJudges);
  c.superQuickJudges = rawSqj;
  const rawSqs = c.superQuickSkills;
  c.superQuickSkills = SUPER_QUICK_DEFAULT_SKILLS.slice();
  if (rawSqs !== undefined && rawSqs !== null) {
    if (!Array.isArray(rawSqs)) c._badSuperQuickSkills = true;
    else {
      const seen = new Set();
      const list = [];
      for (const item of rawSqs) {
        const name = typeof item === 'string' ? item.trim() : '';
        if (!name) { c._badSuperQuickSkills = true; continue; }
        if (seen.has(name)) continue;
        seen.add(name);
        list.push(name);
      }
      if (!list.length) c._badSuperQuickSkills = true;
      else c.superQuickSkills = list;
    }
  }
  const rawJudgeModel = c.judgeModel;
  const rawImageJudgeModel = c.imageJudgeModel;
  c.judgeModel = normalizeModelSpec(rawJudgeModel);
  c.imageJudgeModel = normalizeModelSpec(rawImageJudgeModel);
  if (rawJudgeModel !== undefined && rawJudgeModel !== null && rawJudgeModel !== '' && !c.judgeModel) c._badJudgeModel = true;
  if (rawImageJudgeModel !== undefined && rawImageJudgeModel !== null && rawImageJudgeModel !== '' && !c.imageJudgeModel) c._badImageJudgeModel = true;
  // Overall Look (rubric 3.0): 1–3 Impeccable-only judges, default 1; optional model overrides.
  const rawOverallJudges = c.overallJudges === undefined || c.overallJudges === null || c.overallJudges === '' ? 1
    : (typeof c.overallJudges === 'string' ? Number(c.overallJudges) : c.overallJudges);
  c.overallJudges = rawOverallJudges;
  const rawOverallJudgeModel = c.overallJudgeModel;
  const rawOverallLeadModel = c.overallLeadModel;
  c.overallJudgeModel = normalizeModelSpec(rawOverallJudgeModel);
  c.overallLeadModel = normalizeModelSpec(rawOverallLeadModel);
  if (rawOverallJudgeModel !== undefined && rawOverallJudgeModel !== null && rawOverallJudgeModel !== '' && !c.overallJudgeModel) c._badOverallJudgeModel = true;
  if (rawOverallLeadModel !== undefined && rawOverallLeadModel !== null && rawOverallLeadModel !== '' && !c.overallLeadModel) c._badOverallLeadModel = true;
  // Execution/fix workers can be pinned to one model (workerModel) or a list (workerModels).
  const rawWorkerModel = c.workerModel;
  const rawWorkerModels = c.workerModels;
  c.workerModel = normalizeModelSpec(rawWorkerModel);
  if (rawWorkerModel !== undefined && rawWorkerModel !== null && rawWorkerModel !== '' && !c.workerModel) c._badWorkerModel = true;
  c.workerModels = [];
  if (rawWorkerModels !== undefined && rawWorkerModels !== null) {
    const list = Array.isArray(rawWorkerModels) ? rawWorkerModels : [rawWorkerModels];
    for (const item of list) {
      const spec = normalizeModelSpec(item);
      if (!spec) { c._badWorkerModels = true; continue; }
      c.workerModels.push(spec);
    }
  }
  // Capture/inspection helpers (screenshotting + read-only project inspection) should be light/fast/free when available.
  const rawCaptureModel = c.captureModel;
  const rawCaptureModels = c.captureModels;
  c.captureModel = normalizeModelSpec(rawCaptureModel);
  if (rawCaptureModel !== undefined && rawCaptureModel !== null && rawCaptureModel !== '' && !c.captureModel) c._badCaptureModel = true;
  c.captureModels = [];
  if (rawCaptureModels !== undefined && rawCaptureModels !== null) {
    const list = Array.isArray(rawCaptureModels) ? rawCaptureModels : [rawCaptureModels];
    for (const item of list) {
      const spec = normalizeModelSpec(item);
      if (!spec) { c._badCaptureModels = true; continue; }
      c.captureModels.push(spec);
    }
  }
  c.language = c.language || 'ar-EG';
  c.scope = c.scope || {};
  c.scope.viewports = c.scope.viewports || ['mobile', 'tablet', 'web'];
  c.scope.themes = c.scope.themes || ['light'];
  c.scope.states = c.scope.states || ['default'];
  c.scope.locales = c.scope.locales || ['ar'];
  c.scope.surfaces = Array.isArray(c.scope.surfaces) ? c.scope.surfaces : [];
  c.scope.includeBehavior = c.scope.includeBehavior !== false;
  c.targetRule = c.targetRule || (c.panel === 'dual' ? 'both-panels' : 'combined');
  c.floorOffset = typeof c.floorOffset === 'number' ? c.floorOffset : 1.5;
  c.maxRounds = Number.isInteger(c.maxRounds) ? c.maxRounds : 6;
  c.pauseAfterLosses = Number.isInteger(c.pauseAfterLosses) ? c.pauseAfterLosses : 2;
  c.noiseFloor = typeof c.noiseFloor === 'number' ? c.noiseFloor : 1.0;
  // Behavior pass is mandatory in climbs; optional in review mode unless explicitly set.
  c.requireBehaviorPass = c.requireBehaviorPass === undefined ? c.runType !== 'review' : c.requireBehaviorPass !== false;
  // Between rounds: ask the user to continue/stop (default), or auto-continue when the user already said "keep going".
  c.checkpoint = c.checkpoint === 'auto' ? 'auto' : 'ask';
  c.protected = Array.isArray(c.protected) ? c.protected : [];
  c.overrides = Array.isArray(c.overrides) ? c.overrides : [];
  c.project = c.project || {};
  c.seats = (Array.isArray(c.seats) ? c.seats : []).map((s) => {
    const kind = s.kind;
    const active = s.active !== false;
    return {
      id: String(s.id || '').trim(),
      kind,
      label: String(s.label || s.id || '').trim(),
      model: s.model || '',
      maker: s.maker || '',
      connector: s.connector || 'subagent',
      skills: Array.isArray(s.skills) ? s.skills : [],
      owns: kind === 'image' ? [...PANEL_CRITERIA_KEYS] : (Array.isArray(s.owns) ? [...new Set(s.owns)] : []),
      compare: kind === 'image' ? s.compare !== false : false,
      active,
      notes: s.notes || '',
    };
  });
  // v4 systems (all optional — defaults keep v3 behaviour intact)
  c.budget = normalizeBudgetConfig(c.budget);
  c.evidence = { strict: !!(c.evidence && typeof c.evidence === 'object' && c.evidence.strict === true) };
  const rawVerify = c.verify;
  if (rawVerify !== undefined && rawVerify !== null && (typeof rawVerify !== 'object' || Array.isArray(rawVerify) || (rawVerify.commands !== undefined && (!Array.isArray(rawVerify.commands) || rawVerify.commands.some((x) => typeof x !== 'string' || !x.trim()))))) c._badVerify = true;
  c.verify = { commands: rawVerify && Array.isArray(rawVerify.commands) ? rawVerify.commands.map((x) => String(x).trim()).filter(Boolean) : [] };
  const rawCal = c.calibration && typeof c.calibration === 'object' && !Array.isArray(c.calibration) ? c.calibration : {};
  c.calibration = {
    biasThreshold: rawCal.biasThreshold === undefined ? 0.5 : Number(rawCal.biasThreshold),
    deviationThreshold: rawCal.deviationThreshold === undefined ? 0.75 : Number(rawCal.deviationThreshold),
  };
  if (!Number.isFinite(c.calibration.biasThreshold) || c.calibration.biasThreshold <= 0 || c.calibration.biasThreshold > 5) c._badCalibration = true;
  if (!Number.isFinite(c.calibration.deviationThreshold) || c.calibration.deviationThreshold <= 0 || c.calibration.deviationThreshold > 5) c._badCalibration = true;
  const rawVD = c.visualDiff && typeof c.visualDiff === 'object' && !Array.isArray(c.visualDiff) ? c.visualDiff : {};
  c.visualDiff = { threshold: rawVD.threshold === undefined ? 0.02 : Number(rawVD.threshold) };
  if (!Number.isFinite(c.visualDiff.threshold) || c.visualDiff.threshold < 0 || c.visualDiff.threshold > 1) c._badVisualDiff = true;
  return c;
}

function validateConfig(c) {
  const errs = [];
  if (!c.slug || !/^[a-z0-9][a-z0-9-_]{1,60}$/.test(c.slug)) errs.push('slug لازم يكون أحرف إنجليزية صغيرة/أرقام/شرطات (2–61 حرف).');
  if (!c.title) errs.push('title مطلوب.');
  if (!c.productBrief) errs.push('productBrief مطلوب (وصف مختصر محايد للمنتج).');
  if (!['climb', 'review'].includes(c.runType)) errs.push('runType لازم climb أو review.');
  if (!['image', 'skill', 'dual'].includes(c.panel)) errs.push('panel لازم image أو skill أو dual.');
  if (!['deep', 'quick'].includes(c.mode)) errs.push('mode لازم deep (الوضع العميق) أو quick (الوضع السريع).');
  if (c._badQuickVariant) errs.push('quickVariant مسموح بس مع mode: "quick" (standard أو super).');
  if (c.mode === 'quick' && !['standard', 'super'].includes(c.quickVariant)) errs.push('quickVariant لازم standard (الوضع السريع العادي) أو super (Super Quick).');
  if (c.mode === 'quick' && c.quickVariant !== 'super' && (!Number.isInteger(c.indicatorsPerJudge) || c.indicatorsPerJudge < 2 || c.indicatorsPerJudge > 5)) errs.push('indicatorsPerJudge في الوضع السريع لازم رقم صحيح من 2 لـ 5 (الأفضل 2 للدقة).');
  if (!Number.isInteger(c.superQuickJudges) || c.superQuickJudges < 1 || c.superQuickJudges > SUPER_QUICK_MAX_JUDGES) errs.push(`superQuickJudges لازم رقم صحيح من 1 لـ ${SUPER_QUICK_MAX_JUDGES} (الافتراضي 1 = أسرع).`);
  if (c._badSuperQuickSkills) errs.push('superQuickSkills لازم تكون array أسماء مهارات غير فاضية (من غير تكرار).');
  if (!Number.isInteger(c.overallJudges) || c.overallJudges < 1 || c.overallJudges > OVERALL_MAX_JUDGES) errs.push(`overallJudges لازم رقم صحيح من 1 لـ ${OVERALL_MAX_JUDGES} (الافتراضي 1).`);
  if (c._badOverallJudgeModel) errs.push('overallJudgeModel لازم يكون نص "provider/model" أو object فيه model.');
  if (c._badOverallLeadModel) errs.push('overallLeadModel لازم يكون نص "provider/model" أو object فيه model.');
  if (c._badJudgeModel) errs.push('judgeModel لازم يكون نص "provider/model" أو object فيه model (مثلاً "opencode-go/deepseek-v4.1-flash" أو { "provider": "opencode-go", "model": "deepseek-v4.1-flash", "label": "DeepSeek V4.1 Flash 1214 (paid)" }).');
  if (c._badImageJudgeModel) errs.push('imageJudgeModel لازم يكون نص "provider/model" أو object فيه model.');
  if (c._badWorkerModel) errs.push('workerModel لازم يكون نص "provider/model" أو object فيه model.');
  if (c._badWorkerModels) errs.push('workerModels لازم تكون array من "provider/model" (أو objects فيها model)، وكل عنصر صالح.');
  if (c._badCaptureModel) errs.push('captureModel لازم يكون نص "provider/model" أو object فيه model.');
  if (c._badCaptureModels) errs.push('captureModels لازم تكون array من "provider/model" (أو objects فيها model)، وكل عنصر صالح.');
  if (typeof c.target !== 'number' || c.target < 0 || c.target > 10) errs.push('target لازم رقم من 0 لـ 10.');
  if (c.floorOffset < 0 || c.floorOffset > 10) errs.push('floorOffset لازم بين 0 و10.');
  if (!Number.isInteger(c.maxRounds) || c.maxRounds < 1) errs.push('maxRounds لازم رقم صحيح >= 1.');
  if (!['both-panels', 'combined'].includes(c.targetRule)) errs.push('targetRule لازم both-panels أو combined.');
  if (!Array.isArray(c.scope.surfaces) || !c.scope.surfaces.length) errs.push('scope.surfaces لازم فيها سطح واحد على الأقل ({id,name}).');
  else {
    const ids = new Set();
    for (const s of c.scope.surfaces) {
      if (!s || !s.id || !s.name) errs.push('كل surface لازم يكون فيه id و name.');
      else if (ids.has(s.id)) errs.push(`surface id مكرر: ${s.id}`);
      else ids.add(s.id);
    }
  }
  for (const k of ['viewports', 'themes', 'states', 'locales']) {
    if (!Array.isArray(c.scope[k]) || !c.scope[k].length) errs.push(`scope.${k} لازم يكون فيه قيمة واحدة على الأقل.`);
  }
  const seats = c.seats || [];
  if (!seats.length) errs.push('لازم seat واحد على الأقل في seats.');
  const active = seats.filter((s) => s.active);
  if (!active.length) errs.push('لازم seat نشط واحد على الأقل.');
  const ids = new Set();
  for (const s of seats) {
    if (!s.id || !/^[a-z0-9][a-z0-9-_]*$/i.test(s.id)) errs.push(`seat id غير صالح: "${s.id}"`);
    if (ids.has(s.id)) errs.push(`seat id مكرر: ${s.id}`);
    ids.add(s.id);
    if (!['image', 'skill'].includes(s.kind)) errs.push(`seat ${s.id}: kind لازم image أو skill.`);
    if (!['subagent', 'manual', 'mcp'].includes(s.connector)) errs.push(`seat ${s.id}: connector لازم subagent أو manual أو mcp.`);
    if (s.kind === 'skill') {
      if (!s.skills || !s.skills.length) errs.push(`seat ${s.id}: seat مهارة لازم يكون فيه skills.`);
      if (!s.owns || !s.owns.length) errs.push(`seat ${s.id}: seat مهارة لازم يملك مؤشرات في owns.`);
      for (const k of s.owns || []) {
        if (k === OVERALL_KEY) errs.push(`seat ${s.id}: "${OVERALL_KEY}" مؤشر تلقائي (حكام الشكل العام) ومينفعش يتحط في owns.`);
        else if (!PANEL_CRITERIA_KEYS.includes(k)) errs.push(`seat ${s.id}: مؤشر غير معروف "${k}".`);
      }
    }
    if (s.kind === 'image' && s.active === false) { /* inactive image seats are fine */ }
  }
  const hasImage = active.some((s) => s.kind === 'image');
  const hasSkill = active.some((s) => s.kind === 'skill');
  if (['image', 'dual'].includes(c.panel) && !hasImage) errs.push('panel فيه صورة بس مفيش image seat نشط.');
  if (['skill', 'dual'].includes(c.panel) && !hasSkill) errs.push('panel فيه مهارات بس مفيش skill seat نشط.');
  if (hasSkill) {
    if (!c.project.root || !exists(c.project.root)) errs.push('project.root لازم يكون مسار موجود عشان حكام المهارات.');
  }
  if (!hasSkill) {
    // Overall Look judge needs code (project.root) or the live app (baseUrl) for full-page review.
    const rootOk = c.project.root && exists(c.project.root);
    const urlOk = typeof c.project.baseUrl === 'string' && c.project.baseUrl.trim().length > 0;
    if (!rootOk && !urlOk) errs.push('حكام الشكل العام محتاجين كود المشروع (project.root موجود) أو رابط التطبيق الشغال (project.baseUrl).');
  }
  const covered = new Set(active.flatMap((s) => s.owns || []));
  for (const k of PANEL_CRITERIA_KEYS) if (!covered.has(k)) errs.push(`المؤشر "${k}" مش مملوك لأي seat نشط.`);
  if (c.mode === 'quick' && ['skill', 'dual'].includes(c.panel)) {
    const pools = quickPools(c);
    for (const k of PANEL_CRITERIA_KEYS) if (!(pools[k] || []).length) errs.push(`الوضع السريع: المؤشر "${k}" لازم يكون له مهارة واحدة على الأقل ضمن skill seats النشطة.`);
  }
  // v4 systems
  errs.push(...validateBudgetConfig(c));
  if (c._badVerify) errs.push('verify لازم object فيه commands: array نصوص غير فاضية (أوامر التحقق بعد الإصلاح).');
  if (c._badCalibration) errs.push('calibration.biasThreshold و deviationThreshold أرقام موجبة (0–5].');
  if (c._badVisualDiff) errs.push('visualDiff.threshold لازم رقم من 0 لـ 1 (نسبة التغيير المسموحة).');
  return errs;
}

// ---------------------------------------------------------------------------
// Legacy (pre-Rubric 3.0) council compatibility
// Old councils (rubric 2.0 or unstamped) predate overall_look + merged layout. They are upgraded
// in place with `migrate <dir>`: config/state are backed up, the library is upgraded, and the
// overall_look judge backfills existing rounds from their existing evidence (no recapture).
// ---------------------------------------------------------------------------
function isLegacyState(state) {
  return !!state && String(state.rubricVersion || '2.0') !== RUBRIC_VERSION;
}
// In-memory view of an old config that passes Rubric 3.0 validation: folds hierarchy into layout.
function migrateConfigForV3(raw) {
  const c = structuredClone(raw || {});
  if (Array.isArray(c.seats)) {
    c.seats = c.seats.map((s) => {
      if (!s || s.kind !== 'skill') return s;
      const owns = Array.isArray(s.owns) ? s.owns : [];
      const hadHierarchy = owns.includes('hierarchy');
      const mapped = owns.filter((k) => k !== 'hierarchy');
      if (hadHierarchy && !mapped.includes('layout')) mapped.push('layout');
      return { ...s, owns: mapped.length ? mapped : ['layout'] };
    });
  }
  return c;
}
function loadCouncil(dir, opts = {}) {
  const cfgPath = pj(dir, 'config.json');
  if (!exists(cfgPath)) fail(`مفيش config.json في ${dir}. ابدأ بالأمر init.`);
  const statePath = pj(dir, 'state.json');
  const state = exists(statePath) ? readJsonLoose(statePath) : null;
  const legacy = isLegacyState(state);
  if (legacy && !opts.allowLegacy) {
    fail(`المجلس ده بإصدار rubric ${state.rubricVersion || '2.0'} (قبل Rubric 3.0). شغّل الأول: council.mjs migrate "${dir}" — بترقّي المجلس في نفس المكان وتعمل Backfill لحكام الشكل العام على أدلة الجولات القديمة بدون إعادة تصوير.`);
  }
  const rawConfig = readJsonLoose(cfgPath);
  const config = normalizeConfig(legacy ? migrateConfigForV3(rawConfig) : rawConfig);
  const errs = validateConfig(config);
  if (errs.length) fail('config.json فيه أخطاء:\n- ' + errs.join('\n- '));
  return { config, state, statePath, legacy };
}

function requireState(state) {
  if (!state) fail('مفيش state.json — شغّل init الأول.');
  return state;
}

// Virtual seats for Super Quick: N comprehensive judges per active panel, each owning the 9 panel
// indicators (overall_look is judged separately by the Impeccable-only overall judge(s)).
function superQuickSeats(config) {
  const n = Number.isInteger(config.superQuickJudges) ? config.superQuickJudges : 1;
  const bundle = (Array.isArray(config.superQuickSkills) && config.superQuickSkills.length
    ? config.superQuickSkills : SUPER_QUICK_DEFAULT_SKILLS).filter((s) => s !== 'impeccable');
  const out = [];
  if (config.panel === 'skill' || config.panel === 'dual') {
    for (let i = 1; i <= n; i++) {
      out.push({
        id: `sq-skill-${i}`, kind: 'skill',
        label: `حاكم Super Quick شامل (مهارات) #${i} — 9 مؤشرات`,
        labelEn: `Super Quick comprehensive judge (skills) #${i} — 9 indicators`,
        model: '', maker: '', connector: 'subagent',
        skills: [...bundle], owns: [...PANEL_CRITERIA_KEYS], compare: false,
        notes: `Super Quick: حكم شامل للـ9 مؤشرات في نداء واحد بحزمة المهارات (${bundle.join('، ')}) + impeccable الإلزامية. (الشكل العام يُقيَّم من حكام الشكل العام.)`,
      });
    }
  }
  if (config.panel === 'image' || config.panel === 'dual') {
    for (let i = 1; i <= n; i++) {
      out.push({
        id: `sq-image-${i}`, kind: 'image',
        label: `حاكم Super Quick شامل (صور) #${i} — 9 مؤشرات`,
        labelEn: `Super Quick comprehensive judge (images) #${i} — 9 indicators`,
        model: '', maker: '', connector: 'subagent',
        skills: [], owns: [...PANEL_CRITERIA_KEYS], compare: true,
        notes: 'Super Quick: حكم شامل للـ9 مؤشرات من اللقطات + مقارنة A/B العمياء ضمن نفس الطلب. (الشكل العام يُقيَّم من حكام الشكل العام.)',
      });
    }
  }
  return out;
}
// Overall Look judges (rubric 3.0): one to three fresh Impeccable-only judges per evaluation,
// independent of the skill/image panels; they see same-round other-indicator numbers/notes.
function overallSeats(config) {
  const n = Number.isInteger(config.overallJudges) ? config.overallJudges : 1;
  const out = [];
  for (let i = 1; i <= n; i++) {
    out.push({
      id: `ov-${i}`, kind: 'overall',
      label: `حاكم الشكل العام #${i}`,
      labelEn: `Overall Look judge #${i}`,
      model: '', maker: '', connector: 'subagent',
      skills: ['impeccable'], owns: [OVERALL_KEY], compare: false,
      notes: 'حكم الشكل العام: impeccable فقط + صور كاملة + دراسة كود عميقة + أرقام وملاحظات باقي المؤشرات في نفس الجولة. الوزن ×2 في المتوسط.',
    });
  }
  return out;
}
const configuredActiveSeats = (config) => config.seats.filter((s) => s.active);
const regularPanelSeats = (config) => (isSuperQuick(config) ? superQuickSeats(config) : configuredActiveSeats(config));
const activeSeats = (config) => [...regularPanelSeats(config), ...overallSeats(config)];
const seatById = (config, id) => activeSeats(config).find((s) => s.id === id);

// ---------------------------------------------------------------------------
// Modes: deep (default) vs quick
//   deep  = the original seats flow (3–5 judges per panel, each owns a set of indicators and
//           loads all its skills in one combined judgment).
//   quick = one judge per indicator; once per round the skill asks that judge whether it will
//           answer with one skill or more. Each chosen skill answers in its own isolated
//           request; the indicator score is the decimal mean of the skill scores; the report
//           shows every skill's result and deduplicated/merged advice.
// ---------------------------------------------------------------------------
const QUICK_CHOICE_SCHEMA = 'oumara-ui-rating/skill-choice@1';
const QUICK_SKILL_SCHEMA = 'oumara-ui-rating/skill-score@1';
const isQuick = (config) => config.mode === 'quick';
const isSuperQuick = (config) => config.mode === 'quick' && config.quickVariant === 'super';
const isStandardQuick = (config) => isQuick(config) && !isSuperQuick(config);
const roundFor = (config, x) => (isQuick(config) ? round2(x) : round1(x));

// Model pinning for judge subagents.
// Accepts "provider/model", "provider/model#variant", or { provider, model, variant, label }.
function normalizeModelSpec(v) {
  if (v === undefined || v === null) return null;
  if (typeof v === 'string') {
    const s = v.trim();
    if (!s) return null;
    const hash = s.indexOf('#');
    const main = hash >= 0 ? s.slice(0, hash) : s;
    const variant = hash >= 0 ? s.slice(hash + 1).trim() : '';
    const slash = main.indexOf('/');
    if (slash > 0) {
      const provider = main.slice(0, slash).trim();
      const model = main.slice(slash + 1).trim();
      if (!provider || !model) return null;
      return { provider, model, ...(variant ? { variant } : {}), label: s, ref: s };
    }
    return main ? { model: main, ...(variant ? { variant } : {}), label: s, ref: `${main}${variant ? '#' + variant : ''}` } : null;
  }
  if (typeof v === 'object' && !Array.isArray(v)) {
    const provider = String(v.provider || v.providerID || '').trim();
    const model = String(v.model || v.modelID || '').trim();
    const variant = String(v.variant || '').trim();
    if (!model) return null;
    const ref = `${provider ? provider + '/' : ''}${model}${variant ? '#' + variant : ''}`;
    const label = String(v.label || '').trim() || ref;
    return { ...(provider ? { provider } : {}), model, ...(variant ? { variant } : {}), label, ref };
  }
  return null;
}
function modelRef(spec) {
  const s = normalizeModelSpec(spec);
  if (!s) return '';
  return `${s.provider ? s.provider + '/' : ''}${s.model}${s.variant ? '#' + s.variant : ''}`;
}
function resolveJudgeModel(config, kind, seat) {
  if (kind === 'skill') return (seat && seat.model) || modelRef(config.judgeModel) || '';
  if (kind === 'image') return (seat && seat.model) || modelRef(config.imageJudgeModel) || '';
  if (kind === 'overall') return (seat && seat.model) || modelRef(config.overallJudgeModel) || modelRef(config.judgeModel) || modelRef(config.imageJudgeModel) || '';
  return (seat && seat.model) || '';
}
function resolveOverallLeadModel(config) {
  return modelRef(config.overallLeadModel) || modelRef(config.workerModel) || (config.workerModels && config.workerModels.length ? config.workerModels[0].ref : '') || modelRef(config.judgeModel) || '';
}

function quickPools(config) {
  const pools = {};
  for (const key of PANEL_CRITERIA_KEYS) {
    const list = [];
    for (const s of configuredActiveSeats(config)) {
      if (s.kind !== 'skill' || !(s.owns || []).includes(key)) continue;
      for (const sk of s.skills || []) if (!list.includes(sk)) list.push(sk);
    }
    pools[key] = list;
  }
  return pools;
}

// Affinity between the 9 panel indicators (overall_look has its own judge): higher = more natural to judge together.
// Pairs at weight 5 (k=2 default): typography+copy_rtl, color_theme+consistency, behavior+affordance, a11y+responsive.
const CRITERIA_AFFINITY = {
  'layout|responsive': 4, 'layout|typography': 2, 'layout|color_theme': 2, 'layout|consistency': 3, 'layout|a11y': 2,
  'typography|copy_rtl': 5, 'typography|consistency': 2, 'typography|color_theme': 2, 'typography|a11y': 1,
  'color_theme|consistency': 5, 'color_theme|a11y': 4,
  'behavior|affordance': 5, 'behavior|a11y': 3, 'behavior|responsive': 2,
  'affordance|responsive': 3, 'affordance|a11y': 2,
  'copy_rtl|consistency': 2, 'copy_rtl|a11y': 2,
  'a11y|responsive': 5,
};
function affinity(a, b) {
  if (a === b) return 0;
  return CRITERIA_AFFINITY[`${a}|${b}`] ?? CRITERIA_AFFINITY[`${b}|${a}`] ?? 0;
}
function quickGroupDefs(config) {
  const k = Number.isInteger(config && config.indicatorsPerJudge) && config.indicatorsPerJudge >= 2 ? Math.min(9, config.indicatorsPerJudge) : 2;
  const remaining = [...PANEL_CRITERIA_KEYS];
  const groupCount = Math.ceil(remaining.length / k);
  const base = Math.floor(remaining.length / groupCount), extra = remaining.length % groupCount;
  const sizes = Array.from({ length: groupCount }, (_, i) => base + (i < extra ? 1 : 0));
  const pools = quickPools(config);
  const groups = [];
  for (const size of sizes) {
    if (!remaining.length) break;
    const seed = remaining.shift();
    const keys = [seed];
    while (keys.length < size && remaining.length) {
      let best = null, bestScore = -1;
      for (const cand of remaining) {
        let sc = 0;
        for (const kk of keys) sc += affinity(kk, cand);
        if (sc > bestScore) { bestScore = sc; best = cand; }
      }
      keys.push(best);
      remaining.splice(remaining.indexOf(best), 1);
    }
    const suffix = keys.join('-');
    const pool = [];
    for (const kk of keys) for (const sk of pools[kk] || []) if (!pool.includes(sk)) pool.push(sk);
    groups.push({
      suffix, keys,
      labelAr: keys.map((kk) => CRITERIA_BY_KEY[kk].ar).join(' + '),
      labelEn: keys.map((kk) => CRITERIA_BY_KEY[kk].short || kk).join(' + '),
      pool,
    });
  }
  return groups;
}
function quickSeatMeta(config) {
  const out = [];
  const groups = quickGroupDefs(config);
  if (config.panel === 'skill' || config.panel === 'dual') {
    for (const g of groups) {
      out.push({
        id: `q-skill-${g.suffix}`, kind: 'skill', label: `${g.labelAr} — مهارات`, labelEn: `${g.labelEn} — Skills`, model: '', maker: '', connector: 'subagent',
        skills: g.pool, owns: [...g.keys], compare: false,
      });
    }
  }
  if (config.panel === 'image' || config.panel === 'dual') {
    for (const g of groups) {
      out.push({
        id: `q-image-${g.suffix}`, kind: 'image', label: `${g.labelAr} — صور`, labelEn: `${g.labelEn} — Images`, model: '', maker: '', connector: 'subagent',
        skills: [], owns: [...g.keys], compare: false,
      });
    }
  }
  return out;
}

// Deduplicate suggestions across independent skills and keep the source skill(s) of each item.
const SUGGESTION_STOPWORDS = new Set([
  'من', 'في', 'على', 'عن', 'الي', 'إلى', 'و', 'او', 'أو', 'مع', 'يا', 'ال', 'هذا', 'هذه', 'ده', 'دي', 'كل', 'عشان', 'عشان', 'لـ', 'ل', 'ب', 'ك',
  'the', 'a', 'an', 'to', 'of', 'and', 'or', 'in', 'on', 'for', 'with', 'use', 'add', 'make', 'should', 'be', 'is', 'it', 'this', 'that',
]);
function suggestionTokens(text) {
  return normAr(text)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t && t.length > 1 && !SUGGESTION_STOPWORDS.has(t));
}
function mergeSuggestions(items) {
  const clusters = [];
  for (const item of items) {
    const text = String(item.text || '').trim();
    if (!text) continue;
    const set = new Set(suggestionTokens(text));
    let best = null, bestScore = 0;
    for (const cl of clusters) {
      if (normAr(cl.text) === normAr(text)) { best = cl; bestScore = 1; break; }
      let inter = 0;
      for (const t of set) if (cl.set.has(t)) inter++;
      const union = set.size + cl.set.size - inter || 1;
      const minSize = Math.min(set.size || 1, cl.set.size || 1);
      const jac = inter / union;
      const overlap = inter / minSize;
      const score = Math.max(jac, overlap >= 0.8 ? 0.7 : 0);
      if (score > bestScore) { bestScore = score; best = cl; }
    }
    if (best && bestScore >= 0.62) {
      if (!best.sources.includes(item.skill)) best.sources.push(item.skill);
    } else {
      clusters.push({ text, sources: [item.skill], set });
    }
  }
  return clusters.map(({ text, sources }) => ({ text, sources }));
}

function scopeSummary(config) {
  const s = config.scope;
  const surfaces = s.surfaces.map((x) => `${x.name} (${x.id})`).join('، ');
  const vps = s.viewports.map((v) => `${VIEWPORT_AR[v] || v} [${v}]`).join('، ');
  const themes = s.themes.map((t) => `${THEME_AR[t] || t} [${t}]`).join('، ');
  const states = s.states.join('، ');
  const locales = s.locales.join('، ');
  return { surfaces, vps, themes, states, locales };
}

function ownList(config, owns) {
  return owns.map((k) => `- **${k}** — ${CRITERIA_BY_KEY[k] ? CRITERIA_BY_KEY[k].ar : k}`).join('\n');
}

function renderBrief(config) {
  const sc = scopeSummary(config);
  const tpl = readAsset('brief-template.md');
  const criteriaRows = CRITERIA.map((c) => `| \`${c.key}\` | ${c.ar} |`).join('\n');
  return renderTemplate(tpl, {
    TITLE: config.title,
    PRODUCT_BRIEF: config.productBrief,
    SURFACES: sc.surfaces,
    VIEWPORTS: sc.vps,
    THEMES: sc.themes,
    STATES: sc.states,
    LOCALES: sc.locales,
    PROTECTED: (config.protected || []).length ? config.protected.map((x) => `- ${x}`).join('\n') : '- لا يوجد',
    OVERRIDES: (config.overrides || []).length ? config.overrides.map((x) => `- ${x}`).join('\n') : '',
    CRITERIA_ROWS: criteriaRows,
  });
}

function renderCompareBrief(config) {
  const sc = scopeSummary(config);
  const tpl = readAsset('compare-brief-template.md');
  return renderTemplate(tpl, {
    TITLE: config.title,
    PRODUCT_BRIEF: config.productBrief,
    SURFACES: sc.surfaces,
    PROTECTED: (config.protected || []).length ? config.protected.map((x) => `- ${x}`).join('\n') : '- لا يوجد',
    OVERRIDES: (config.overrides || []).length ? config.overrides.map((x) => `- ${x}`).join('\n') : '- لا يوجد',
  });
}

// ---------------------------------------------------------------------------
// Validation of judge outputs
// ---------------------------------------------------------------------------
function validateScoreResult(obj, seat) {
  const errs = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, errors: ['الملف مش JSON object.'], value: null };
  if (obj.schema !== SCORE_SCHEMA) errs.push(`schema لازم "${SCORE_SCHEMA}".`);
  if (obj.seat !== seat.id) errs.push(`seat لازم "${seat.id}" (اتلقى "${obj.seat}").`);
  const scores = obj.scores;
  if (!scores || typeof scores !== 'object' || Array.isArray(scores)) errs.push('scores لازم يكون object.');
  else {
    const keys = Object.keys(scores);
    for (const k of seat.owns) if (!keys.includes(k)) errs.push(`ناقص مؤشر: ${k}.`);
    for (const k of keys) if (!seat.owns.includes(k)) errs.push(`مؤشر مش مملوك للـ seat: ${k}.`);
    for (const k of seat.owns) {
      const s = scores[k];
      if (!s || typeof s !== 'object') { errs.push(`${k}: لازم score/note/suggestion/evidence.`); continue; }
      if (typeof s.score !== 'number' || !Number.isFinite(s.score) || s.score < 0 || s.score > 10) errs.push(`${k}: score لازم رقم 0–10.`);
      else if (Math.abs(s.score * 2 - Math.round(s.score * 2)) > 1e-9) errs.push(`${k}: score بخطوات 0.5 فقط.`);
      if (typeof s.note !== 'string' || !s.note.trim()) errs.push(`${k}: note مطلوبة.`);
      if (typeof s.suggestion !== 'string' || !s.suggestion.trim()) errs.push(`${k}: suggestion مطلوب.`);
      if (!Array.isArray(s.evidence) || !s.evidence.length || s.evidence.some((e) => typeof e !== 'string' || !e.trim())) errs.push(`${k}: evidence لازم فيها دليل واحد على الأقل (اسم صورة/selector/ملف:سطر).`);
      if (s.confidence !== undefined && !['high', 'medium', 'low'].includes(s.confidence)) errs.push(`${k}: confidence لازم high|medium|low.`);
    }
  }
  if (typeof obj.verdict !== 'string' || !obj.verdict.trim()) errs.push('verdict (جملة واحدة) مطلوبة.');
  if (!Array.isArray(obj.topFixes) || obj.topFixes.some((x) => typeof x !== 'string' || !x.trim())) errs.push('topFixes لازم array نصوص.');
  if (!Array.isArray(obj.blockers)) errs.push('blockers لازم array.');
  else {
    for (const b of obj.blockers) {
      if (!b || typeof b !== 'object') { errs.push('blocker لازم object.'); continue; }
      if (!CRITERIA_KEYS.includes(b.criterion)) errs.push(`blocker criterion غير معروف: ${b.criterion}`);
      if (typeof b.title !== 'string' || !b.title.trim()) errs.push('blocker محتاج title.');
      if (typeof b.why !== 'string' || !b.why.trim()) errs.push('blocker محتاج why.');
      if (b.where !== undefined && typeof b.where !== 'string') errs.push('blocker where لازم نص.');
    }
  }
  if (!Array.isArray(obj.gaps) || obj.gaps.some((x) => typeof x !== 'string')) errs.push('gaps لازم array نصوص.');
  const patternGaps = [];
  if (obj.patternGaps !== undefined) {
    if (!Array.isArray(obj.patternGaps)) errs.push('patternGaps لازم array.');
    else {
      for (const [i, pg] of obj.patternGaps.entries()) {
        if (!pg || typeof pg !== 'object' || Array.isArray(pg)) { errs.push(`patternGaps[${i}] لازم object.`); continue; }
        if (typeof pg.title !== 'string' || !pg.title.trim()) errs.push(`patternGaps[${i}]: title مطلوب.`);
        if (typeof pg.suggestion !== 'string' || !pg.suggestion.trim()) errs.push(`patternGaps[${i}]: suggestion مطلوب.`);
        const status = pg.status === undefined ? 'missing' : String(pg.status);
        if (!['missing', 'misplaced', 'wrong-behavior', 'unclear'].includes(status)) errs.push(`patternGaps[${i}]: status لازم missing|misplaced|wrong-behavior|unclear.`);
        const sev = pg.severity === undefined ? 'P2' : String(pg.severity);
        if (!['P1', 'P2', 'P3'].includes(sev)) errs.push(`patternGaps[${i}]: severity لازم P1|P2|P3.`);
        const indicator = pg.indicator && CRITERIA_KEYS.includes(pg.indicator) ? pg.indicator : (pg.indicator ? '' : 'overall_look');
        if (!indicator) errs.push(`patternGaps[${i}]: indicator غير معروف "${pg.indicator}".`);
        if (errs.length) continue;
        patternGaps.push({
          patternId: String(pg.patternId || 'custom').trim() || 'custom', title: pg.title.trim(), status,
          where: String(pg.where || '').trim(), why: String(pg.why || '').trim(), suggestion: pg.suggestion.trim(), severity: sev, indicator,
        });
      }
    }
  } else if (seat.kind === 'overall') {
    errs.push('patternGaps مطلوبة لحاكم الشكل العام (مصفوفة، وتقدر تكون []).');
  }
  if (seat.kind === 'skill' || seat.kind === 'overall') {
    const impErrs = impeccableBlockErrors(obj.impeccable, seat.owns);
    errs.push(...impErrs);
  }
  if (errs.length) return { ok: false, errors: errs, value: null };
  const impeccable = obj.impeccable && typeof obj.impeccable === 'object' && !Array.isArray(obj.impeccable)
    ? {
        skill: 'impeccable', version: String(obj.impeccable.version || '').trim(),
        commands: Array.isArray(obj.impeccable.commands) ? obj.impeccable.commands.map((x) => String(x).trim()).filter(Boolean) : [],
        findings: Array.isArray(obj.impeccable.findings) ? obj.impeccable.findings.map((x) => String(x).trim()).filter(Boolean) : [],
        gateReviewed: obj.impeccable.gateReviewed === true,
      }
    : undefined;
  return {
    ok: true, errors: [],
    value: {
      schema: SCORE_SCHEMA, seat: obj.seat,
      scores: Object.fromEntries(seat.owns.map((k) => [k, {
        score: obj.scores[k].score,
        note: obj.scores[k].note.trim(),
        suggestion: obj.scores[k].suggestion.trim(),
        evidence: obj.scores[k].evidence.map((e) => e.trim()),
        confidence: obj.scores[k].confidence || 'medium',
      }])),
      verdict: obj.verdict.trim(),
      topFixes: obj.topFixes.map((x) => x.trim()).slice(0, 6),
      blockers: (obj.blockers || []).map((b) => ({ criterion: b.criterion, title: b.title.trim(), where: (b.where || '').trim(), why: b.why.trim() })),
      gaps: obj.gaps.map((g) => g.trim()),
      ...(patternGaps.length || seat.kind === 'overall' ? { patternGaps } : {}),
      ...(impeccable ? { impeccable } : {}),
    },
  };
}

function sameKeyList(arr, keys) {
  return Array.isArray(arr) && arr.length === keys.length && arr.every((k, i) => k === keys[i]);
}

function validateChoiceResult(obj, group, pool) {
  const errs = [];
  const keys = group.keys;
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, errors: ['الملف مش JSON object.'], value: null };
  if (obj.schema !== QUICK_CHOICE_SCHEMA) errs.push(`schema لازم "${QUICK_CHOICE_SCHEMA}".`);
  if (!sameKeyList(obj.criteria, keys)) errs.push(`criteria لازم تطابق مؤشرات المجموعة: ${keys.join(', ')}.`);
  if (!Array.isArray(obj.skills) || !obj.skills.length) errs.push('skills لازم فيها مهارة واحدة على الأقل.');
  else {
    const seen = new Set();
    for (const sk of obj.skills) {
      if (typeof sk !== 'string' || !sk.trim()) { errs.push('اسم مهارة غير صالح في skills.'); continue; }
      if (!pool.includes(sk)) errs.push(`المهارة "${sk}" مش من المهارات المتاحة لهذه المجموعة (${pool.join('، ')}).`);
      if (seen.has(sk)) errs.push(`المهارة "${sk}" مكررة في skills.`);
      seen.add(sk);
    }
  }
  if (obj.reason !== undefined && typeof obj.reason !== 'string') errs.push('reason لازم نص لو موجود.');
  if (errs.length) return { ok: false, errors: errs, value: null };
  return { ok: true, errors: [], value: { schema: QUICK_CHOICE_SCHEMA, criteria: [...keys], skills: obj.skills.map((s) => s.trim()), reason: (obj.reason || '').trim() } };
}

// Normalizes optional patternGaps arrays from judge results. `allowedKeys` restricts indicator
// to the judge's owned/group criteria when provided. Pushes human-readable errors into `errs`.
function normalizePatternGaps(raw, errs, allowedKeys) {
  const out = [];
  if (raw === undefined || raw === null) return out;
  if (!Array.isArray(raw)) { errs.push('patternGaps لازم array.'); return out; }
  for (const [i, pg] of raw.entries()) {
    if (!pg || typeof pg !== 'object' || Array.isArray(pg)) { errs.push(`patternGaps[${i}] لازم object.`); continue; }
    if (typeof pg.title !== 'string' || !pg.title.trim()) { errs.push(`patternGaps[${i}]: title مطلوب.`); continue; }
    if (typeof pg.suggestion !== 'string' || !pg.suggestion.trim()) { errs.push(`patternGaps[${i}]: suggestion مطلوب.`); continue; }
    const status = pg.status === undefined ? 'missing' : String(pg.status);
    if (!['missing', 'misplaced', 'wrong-behavior', 'unclear'].includes(status)) { errs.push(`patternGaps[${i}]: status لازم missing|misplaced|wrong-behavior|unclear.`); continue; }
    const sev = pg.severity === undefined ? 'P2' : String(pg.severity);
    if (!['P1', 'P2', 'P3'].includes(sev)) { errs.push(`patternGaps[${i}]: severity لازم P1|P2|P3.`); continue; }
    let indicator = pg.indicator ? String(pg.indicator) : 'overall_look';
    if (!CRITERIA_KEYS.includes(indicator)) { errs.push(`patternGaps[${i}]: indicator غير معروف "${pg.indicator}".`); continue; }
    if (Array.isArray(allowedKeys) && allowedKeys.length && !allowedKeys.includes(indicator)) indicator = allowedKeys[0];
    out.push({
      patternId: String(pg.patternId || 'custom').trim() || 'custom', title: pg.title.trim(), status,
      where: String(pg.where || '').trim(), why: String(pg.why || '').trim(), suggestion: pg.suggestion.trim(), severity: sev, indicator,
    });
  }
  return out;
}

function validateQuickSkillResult(obj, group, skill) {
  const errs = [];
  const keys = group.keys;
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, errors: ['الملف مش JSON object.'], value: null };
  if (obj.schema !== QUICK_SKILL_SCHEMA) errs.push(`schema لازم "${QUICK_SKILL_SCHEMA}".`);
  if (obj.skill !== skill) errs.push(`skill لازم "${skill}" (اتلقى "${obj.skill}").`);
  if (!sameKeyList(obj.criteria, keys)) errs.push(`criteria لازم تطابق مؤشرات المجموعة: ${keys.join(', ')}.`);
  const scores = obj.scores;
  if (!scores || typeof scores !== 'object' || Array.isArray(scores)) errs.push('scores لازم يكون object بمفتاح لكل مؤشر في المجموعة.');
  else {
    const got = Object.keys(scores);
    for (const k of keys) if (!got.includes(k)) errs.push(`ناقص مؤشر: ${k}.`);
    for (const k of got) if (!keys.includes(k)) errs.push(`مؤشر مش من مؤشرات المجموعة: ${k}.`);
    for (const k of keys) {
      const s = scores[k];
      if (!s || typeof s !== 'object') { errs.push(`${k}: لازم score/note/suggestion/evidence.`); continue; }
      if (typeof s.score !== 'number' || !Number.isFinite(s.score) || s.score < 0 || s.score > 10) errs.push(`${k}: score لازم رقم 0–10.`);
      else if (Math.abs(s.score * 2 - Math.round(s.score * 2)) > 1e-9) errs.push(`${k}: score بخطوات 0.5 فقط.`);
      if (typeof s.note !== 'string' || !s.note.trim()) errs.push(`${k}: note مطلوبة.`);
      if (typeof s.suggestion !== 'string' || !s.suggestion.trim()) errs.push(`${k}: suggestion مطلوب.`);
      if (!Array.isArray(s.evidence) || !s.evidence.length || s.evidence.some((e) => typeof e !== 'string' || !e.trim())) errs.push(`${k}: evidence لازم فيها دليل واحد على الأقل.`);
      if (s.confidence !== undefined && !['high', 'medium', 'low'].includes(s.confidence)) errs.push(`${k}: confidence لازم high|medium|low.`);
    }
  }
  if (obj.blockers !== undefined && !Array.isArray(obj.blockers)) errs.push('blockers لازم array.');
  else {
    for (const b of obj.blockers || []) {
      if (!b || typeof b !== 'object') { errs.push('blocker لازم object.'); continue; }
      if (!keys.includes(b.criterion)) errs.push(`blocker criterion لازم يكون من مؤشرات المجموعة (${keys.join(', ')}).`);
      if (typeof b.title !== 'string' || !b.title.trim()) errs.push('blocker محتاج title.');
      if (typeof b.why !== 'string' || !b.why.trim()) errs.push('blocker محتاج why.');
      if (b.where !== undefined && typeof b.where !== 'string') errs.push('blocker where لازم نص.');
    }
  }
  if (obj.gaps !== undefined && (!Array.isArray(obj.gaps) || obj.gaps.some((g) => typeof g !== 'string'))) errs.push('gaps لازم array نصوص.');
  const patternGaps = normalizePatternGaps(obj.patternGaps, errs, keys);
  errs.push(...impeccableBlockErrors(obj.impeccable, keys));
  if (errs.length) return { ok: false, errors: errs, value: null };
  return {
    ok: true, errors: [],
    value: {
      schema: QUICK_SKILL_SCHEMA, criteria: [...keys], skill,
      scores: Object.fromEntries(keys.map((k) => [k, {
        score: scores[k].score, note: scores[k].note.trim(), suggestion: scores[k].suggestion.trim(),
        evidence: scores[k].evidence.map((e) => e.trim()), confidence: scores[k].confidence || 'medium',
      }])),
      blockers: (obj.blockers || []).map((b) => ({ criterion: b.criterion, title: b.title.trim(), where: (b.where || '').trim(), why: b.why.trim() })),
      gaps: (obj.gaps || []).map((g) => g.trim()),
      ...(patternGaps.length ? { patternGaps } : {}),
      impeccable: {
        skill: 'impeccable', version: String(obj.impeccable.version || '').trim(),
        commands: obj.impeccable.commands.map((x) => String(x).trim()).filter(Boolean),
        findings: Array.isArray(obj.impeccable.findings) ? obj.impeccable.findings.map((x) => String(x).trim()).filter(Boolean) : [],
        gateReviewed: true,
      },
    },
  };
}

function validateGate(obj) {
  const errs = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, errors: ['ملف البوابة مش JSON object.'], value: null };
  if (obj.schema !== GATE_SCHEMA) errs.push(`schema لازم "${GATE_SCHEMA}".`);
  if (!Array.isArray(obj.commands) || obj.commands.some((x) => typeof x !== 'string' || !x.trim())) errs.push('commands لازم array نصوص.');
  else for (const c of ['detect', 'audit', 'critique']) if (!obj.commands.includes(c)) errs.push(`commands لازم تشمل "${c}" (البوابة الكاملة detect + audit + critique).`);
  if (obj.contextUsed !== true) errs.push('contextUsed لازم true (شغّل impeccable context/اقرأ context المرة الأولى).');
  if (obj.overridesApplied !== undefined && (!Array.isArray(obj.overridesApplied) || obj.overridesApplied.some((x) => typeof x !== 'string'))) errs.push('overridesApplied لازم array نصوص.');
  const normFinding = (f, source, i) => {
    const where = `findings[${source}][${i}]`;
    if (!f || typeof f !== 'object' || Array.isArray(f)) { errs.push(`${where} لازم object.`); return null; }
    if (typeof f.id !== 'string' || !f.id.trim()) errs.push(`${where}: id مطلوب.`);
    if (!['P0', 'P1', 'P2', 'P3'].includes(f.severity)) errs.push(`${where}: severity لازم P0|P1|P2|P3.`);
    if (typeof f.what !== 'string' || !f.what.trim()) errs.push(`${where}: what مطلوب.`);
    if (f.where !== undefined && typeof f.where !== 'string') errs.push(`${where}: where لازم نص.`);
    if (f.fix !== undefined && typeof f.fix !== 'string') errs.push(`${where}: fix لازم نص.`);
    if (f.overridden !== undefined && typeof f.overridden !== 'boolean') errs.push(`${where}: overridden لازم boolean.`);
    return {
      id: String(f.id || '').trim(), severity: f.severity, source,
      ...(f.heuristic !== undefined ? { heuristic: f.heuristic } : {}),
      ...(f.dimension !== undefined ? { dimension: String(f.dimension) } : {}),
      where: String(f.where || '').trim(), what: String(f.what || '').trim(), fix: String(f.fix || '').trim(),
      overridden: f.overridden === true,
    };
  };
  const audit = obj.audit;
  let normAudit = null;
  if (!audit || typeof audit !== 'object' || Array.isArray(audit)) errs.push('audit مطلوب object.');
  else {
    if (typeof audit.score !== 'number' || audit.score < 0 || audit.score > 20) errs.push('audit.score لازم رقم 0–20.');
    if (!Array.isArray(audit.dimensions) || audit.dimensions.length !== 5) errs.push('audit.dimensions لازم 5 أبعاد (Accessibility/Performance/Theming/Responsive/Implementation Integrity).');
    else for (const [i, d] of audit.dimensions.entries()) {
      if (!d || typeof d !== 'object') { errs.push(`audit.dimensions[${i}] لازم object.`); continue; }
      if (typeof d.key !== 'string' || !d.key.trim()) errs.push(`audit.dimensions[${i}]: key مطلوب.`);
      if (typeof d.name !== 'string' || !d.name.trim()) errs.push(`audit.dimensions[${i}]: name مطلوب.`);
      if (typeof d.score !== 'number' || d.score < 0 || d.score > 4) errs.push(`audit.dimensions[${i}]: score لازم 0–4.`);
    }
    if (audit.findings !== undefined && !Array.isArray(audit.findings)) errs.push('audit.findings لازم array.');
    if (Array.isArray(audit.findings)) {
      const nf = audit.findings.map((f, i) => normFinding(f, 'audit', i)).filter(Boolean);
      if (nf.length === audit.findings.length) normAudit = { ...audit, findings: nf };
    }
  }
  const critique = obj.critique;
  let normCritique = null;
  if (!critique || typeof critique !== 'object' || Array.isArray(critique)) errs.push('critique مطلوب object.');
  else {
    if (critique.assessmentA !== true || critique.assessmentB !== true) errs.push('critique.assessmentA و assessmentB لازم يكونوا true (تقييمين مستقلين).');
    if (typeof critique.score !== 'number' || critique.score < 0 || critique.score > 40) errs.push('critique.score لازم رقم 0–40.');
    if (!Array.isArray(critique.heuristics) || critique.heuristics.length !== 10) errs.push('critique.heuristics لازم 10 heuristics (Nielsen) كل واحدة score 0–4.');
    else for (const [i, h] of critique.heuristics.entries()) {
      if (!h || typeof h !== 'object') { errs.push(`critique.heuristics[${i}] لازم object.`); continue; }
      if (typeof h.name !== 'string' || !h.name.trim()) errs.push(`critique.heuristics[${i}]: name مطلوب.`);
      if (typeof h.score !== 'number' || h.score < 0 || h.score > 4) errs.push(`critique.heuristics[${i}]: score لازم 0–4.`);
    }
    if (!Array.isArray(critique.findings)) errs.push('critique.findings لازم array.');
    else {
      const nf = critique.findings.map((f, i) => normFinding(f, 'critique', i)).filter(Boolean);
      if (nf.length === critique.findings.length) normCritique = { ...critique, findings: nf };
    }
  }
  if (!obj.detect || typeof obj.detect !== 'object' || Array.isArray(obj.detect)) errs.push('detect مطلوب object (نتيجة detect --json أو ملخصها).');
  if (errs.length) return { ok: false, errors: errs, value: null };
  const ids = [...normAudit.findings, ...normCritique.findings].map((f) => f.id);
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup) return { ok: false, errors: [`finding id مكرر بين audit/critique: ${dup} — خلي الـ IDs فريدة.`], value: null };
  return {
    ok: true, errors: [],
    value: {
      schema: GATE_SCHEMA,
      impeccableVersion: obj.impeccableVersion ? String(obj.impeccableVersion) : '',
      engineVersion: obj.engineVersion ? String(obj.engineVersion) : '',
      commands: obj.commands.map((x) => x.trim()),
      contextUsed: true,
      overridesApplied: Array.isArray(obj.overridesApplied) ? obj.overridesApplied.map((x) => x.trim()) : [],
      detect: obj.detect,
      audit: {
        score: normAudit.score, maxScore: 20,
        dimensions: normAudit.dimensions.map((d) => ({ key: String(d.key).trim(), name: String(d.name).trim(), score: d.score, keyFinding: String(d.keyFinding || '').trim() })),
        implementationIntegrity: normAudit.implementationIntegrity || null,
        findings: normAudit.findings,
      },
      critique: {
        assessmentA: true, assessmentB: true,
        score: normCritique.score, maxScore: 40,
        heuristics: normCritique.heuristics.map((h, i) => ({ n: h.n || i + 1, name: String(h.name).trim(), score: h.score, keyIssue: String(h.keyIssue || '').trim() })),
        summary: String(normCritique.summary || '').trim(),
        findings: normCritique.findings,
      },
    },
  };
}
function readGate(rd) {
  const p = pj(rd, 'gate', 'gate.json');
  if (!exists(p)) return null;
  try { return readJsonLoose(p); } catch { return null; }
}
function gateAllFindings(gate) {
  if (!gate) return [];
  return [...((gate.audit && gate.audit.findings) || []), ...((gate.critique && gate.critique.findings) || [])];
}
function activeGateBlockers(gate, dismissedGateFindings, round) {
  const dismissed = (dismissedGateFindings || []).filter((d) => String(d.round) === String(round));
  return gateAllFindings(gate).filter((f) => ['P0', 'P1'].includes(f.severity) && f.overridden !== true && !dismissed.some((d) => norm(d.id) === norm(f.id)));
}

function validateCompareResult(obj, seat) {
  const errs = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, errors: ['الملف مش JSON object.'], value: null };
  if (obj.schema !== COMPARE_SCHEMA) errs.push(`schema لازم "${COMPARE_SCHEMA}".`);
  if (obj.seat !== seat.id) errs.push(`seat لازم "${seat.id}".`);
  if (!['A', 'B', 'tie'].includes(obj.pick)) errs.push('pick لازم "A" أو "B" أو "tie".');
  if (typeof obj.reason !== 'string' || !obj.reason.trim()) errs.push('reason مطلوب.');
  if (obj.confidence !== undefined && !['high', 'medium', 'low'].includes(obj.confidence)) errs.push('confidence لازم high|medium|low.');
  if (obj.perCriterion !== undefined && (typeof obj.perCriterion !== 'object' || Array.isArray(obj.perCriterion))) errs.push('perCriterion لازم object اختياري.');
  if (errs.length) return { ok: false, errors: errs, value: null };
  return { ok: true, errors: [], value: { schema: COMPARE_SCHEMA, seat: obj.seat, pick: obj.pick, confidence: obj.confidence || 'medium', reason: obj.reason.trim(), perCriterion: obj.perCriterion || null } };
}

function validateSuperImageResult(obj, seat, compareRequired) {
  const base = validateScoreResult(obj, seat);
  if (!base.ok) return base;
  if (!compareRequired) return { ok: true, errors: [], value: base.value, compare: null };
  const c = obj.compare;
  if (!c || typeof c !== 'object' || Array.isArray(c)) {
    return { ok: false, errors: ['compare مطلوبة في نفس الـ JSON (pick/reason) لأن المقارنة العمياء ضمن نفس الطلب.'], value: null };
  }
  const cv = validateCompareResult({
    schema: COMPARE_SCHEMA, seat: seat.id, pick: c.pick, reason: c.reason,
    confidence: c.confidence, perCriterion: c.perCriterion,
  }, seat);
  if (!cv.ok) return { ok: false, errors: cv.errors.map((e) => `compare: ${e}`), value: null };
  return { ok: true, errors: [], value: base.value, compare: cv.value };
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------
function buildSummary({ config, round, role, seatResults, seatErrors, compare, unitsOverride }) {
  const seats = unitsOverride || activeSeats(config);
  const R = (x) => roundFor(config, x);
  const mode = config.mode || 'deep';
  const pending = seats.filter((s) => !seatResults[s.id]).map((s) => ({ seat: s.id, label: s.label, reason: (seatErrors && seatErrors[s.id]) || 'لم يصل رد' }));
  const complete = pending.length === 0;
  const summary = {
    schema: 'oumara-ui-rating/summary@1', round, role, mode, complete, pending,
    ...(isQuick(config) ? { quickVariant: isSuperQuick(config) ? 'super' : 'standard' } : {}),
    computedAt: nowIso(), headline: null, panels: null, indicators: null, seats: null,
    blockers: [], gaps: [], patternGaps: [], compare: compare || null,
  };
  if (!complete) return summary;

  const seatStats = seats.map((s) => {
    const r = seatResults[s.id];
    const criteria = {};
    let sum = 0;
    for (const k of s.owns) { const v = R(r.scores[k].score); criteria[k] = v; sum += v; }
    return {
      id: s.id, kind: s.kind, label: s.label, model: s.model, maker: s.maker,
      skills: r.chosenSkills || s.skills || [], owns: [...s.owns], overall: R(sum / s.owns.length), criteria,
    };
  });

  const indicators = {};
  for (const c of CRITERIA) {
    const bySeat = seatStats.filter((st) => st.owns.includes(c.key)).map((st) => ({ seat: st.id, kind: st.kind, label: st.label, score: st.criteria[c.key] }));
    if (!bySeat.length) continue;
    const vals = bySeat.map((v) => v.score);
    const img = bySeat.filter((v) => v.kind === 'image').map((v) => v.score);
    const skl = bySeat.filter((v) => v.kind === 'skill').map((v) => v.score);
    indicators[c.key] = {
      key: c.key, name: c.ar,
      mean: R(avg(vals)), min: Math.min(...vals), max: Math.max(...vals),
      spread: R(Math.max(...vals) - Math.min(...vals)),
      bySeat,
      panels: { image: img.length ? R(avg(img)) : null, skill: skl.length ? R(avg(skl)) : null },
    };
  }

  const panels = {};
  for (const p of ['image', 'skill']) {
    const cov = CRITERIA.filter((c) => indicators[c.key] && indicators[c.key].panels[p] !== null);
    if (!cov.length) { panels[p] = null; continue; }
    const pSeats = seatStats.filter((st) => st.kind === p);
    panels[p] = {
      mean: R(avg(cov.map((c) => indicators[c.key].panels[p]))),
      covered: cov.map((c) => c.key),
      seats: pSeats.map((st) => st.id),
    };
  }

  let weightedSum = 0, weightTotal = 0;
  for (const c of CRITERIA) {
    const ind = indicators[c.key];
    if (!ind) continue;
    const w = CRITERIA_WEIGHTS[c.key] || 1;
    weightedSum += ind.mean * w;
    weightTotal += w;
  }
  summary.headline = R(weightTotal ? weightedSum / weightTotal : 0);
  summary.weights = CRITERIA_WEIGHTS;
  summary.panels = panels;
  summary.indicators = indicators;
  summary.seats = seatStats;

  for (const s of seats) {
    const r = seatResults[s.id];
    for (const b of r.blockers || []) summary.blockers.push({ seat: s.id, seatLabel: s.label, kind: s.kind, criterion: b.criterion, title: b.title, where: b.where || '', why: b.why || '' });
    for (const g of r.gaps || []) summary.gaps.push({ seat: s.id, seatLabel: s.label, kind: s.kind, text: g });
    for (const pg of r.patternGaps || []) {
      if (!pg || typeof pg !== 'object') continue;
      summary.patternGaps.push({
        seat: s.id, seatLabel: s.label, kind: s.kind,
        patternId: String(pg.patternId || 'custom').trim() || 'custom', title: String(pg.title || '').trim(),
        status: String(pg.status || 'missing'), where: String(pg.where || '').trim(), why: String(pg.why || '').trim(),
        suggestion: String(pg.suggestion || '').trim(), severity: String(pg.severity || 'P2'), indicator: String(pg.indicator || OVERALL_KEY),
      });
    }
  }
  return summary;
}

function buildCompare(config, comparers, compareRaw, compareKeys) {
  const pending = comparers.filter((s) => !compareRaw[s.id]);
  if (pending.length) return { complete: false, pending: pending.map((s) => s.id), total: comparers.length, bySeat: null, majorityCandidate: false, votesCandidate: 0, votesKept: 0, ties: 0 };
  const bySeat = {};
  let vc = 0, vk = 0, vt = 0;
  for (const s of comparers) {
    const raw = compareRaw[s.id];
    const key = (compareKeys && compareKeys[s.id]) || { A: 'kept', B: 'candidate' };
    const resolved = raw.pick === 'tie' ? 'tie' : (key[raw.pick] === 'candidate' ? 'candidate' : 'kept');
    if (resolved === 'candidate') vc++; else if (resolved === 'kept') vk++; else vt++;
    bySeat[s.id] = { pick: raw.pick, resolved, confidence: raw.confidence, reason: raw.reason, perCriterion: raw.perCriterion || null };
  }
  return { complete: true, total: comparers.length, votesCandidate: vc, votesKept: vk, ties: vt, majorityCandidate: vc > comparers.length / 2, bySeat };
}

function readSummary(dir, round) {
  const p3 = pj(roundDir(dir, round), 'summary-v3.json');
  if (exists(p3)) return readJsonLoose(p3);
  const p = pj(roundDir(dir, round), 'summary.json');
  return exists(p) ? readJsonLoose(p) : null;
}

function computeDiff(config, candSum, keptSum, noise, keptRound) {
  const regressions = [], withinNoiseDrops = [], improvements = [], seatDeltas = [];
  const R = (x) => roundFor(config, x);
  const covered = new Set();
  const units = (keptSum.seats || []).length ? keptSum.seats : activeSeats(config);
  for (const s of units) {
    const cs = (candSum.seats || []).find((x) => x.id === s.id);
    const ks = (keptSum.seats || []).find((x) => x.id === s.id);
    if (!cs || !ks) continue;
    const crit = {};
    let matchedAny = false;
    for (const k of s.owns || []) {
      const from = ks.criteria ? ks.criteria[k] : undefined;
      const to = cs.criteria ? cs.criteria[k] : undefined;
      if (typeof from !== 'number' || typeof to !== 'number') continue;
      const d = R(to - from);
      crit[k] = d;
      covered.add(k);
      matchedAny = true;
      const item = { seat: s.id, kind: s.kind, label: s.label, criterion: k, delta: d, from, to };
      if (d < -noise - 1e-9) regressions.push(item);
      else if (d < 0) withinNoiseDrops.push(item);
      if (d > 0) improvements.push(item);
    }
    if (!matchedAny) continue;
    const fromOverall = typeof ks.overall === 'number' ? ks.overall : avg(Object.values(ks.criteria || {}));
    const toOverall = typeof cs.overall === 'number' ? cs.overall : avg(Object.values(cs.criteria || {}));
    seatDeltas.push({ seat: s.id, kind: s.kind, label: s.label, from: fromOverall, to: toOverall, delta: R(toOverall - fromOverall), criteria: crit });
  }
  // Indicator-level fallback (e.g. migrated quick councils whose legacy group ids differ from
  // the new Rubric 3.0 quick groups): compare indicator means for criteria not covered above.
  const indicatorDeltas = [];
  for (const c of CRITERIA) {
    const ci = candSum.indicators && candSum.indicators[c.key];
    const ki = keptSum.indicators && keptSum.indicators[c.key];
    if (!ci || !ki || typeof ci.mean !== 'number' || typeof ki.mean !== 'number') continue;
    const panelDelta = {};
    for (const p of ['image', 'skill']) {
      const a = ci.panels && ci.panels[p], b = ki.panels && ki.panels[p];
      panelDelta[p] = typeof a === 'number' && typeof b === 'number' ? R(a - b) : null;
    }
    const item = { criterion: c.key, name: c.ar, delta: R(ci.mean - ki.mean), from: ki.mean, to: ci.mean, panelDelta };
    indicatorDeltas.push(item);
    if (!covered.has(c.key)) {
      const fallback = { seat: 'indicator', kind: 'indicator', label: c.ar, criterion: c.key, delta: item.delta, from: ki.mean, to: ci.mean };
      if (item.delta < -noise - 1e-9) regressions.push(fallback);
      else if (item.delta < 0) withinNoiseDrops.push(fallback);
      if (item.delta > 0) improvements.push(fallback);
    }
  }
  return { schema: 'oumara-ui-rating/diff@1', round: candSum.round, keptRound, noise, computedAt: nowIso(), regressions, withinNoiseDrops, improvements, seatDeltas, indicatorDeltas };
}

function evaluateTarget({ config, state, dir, round }) {
  const summary = readSummary(dir, round);
  if (!summary) fail(`مفيش summary للجولة ${round}.`);
  const floor = round1(config.target - config.floorOffset);
  const res = {
    schema: 'oumara-ui-rating/target@1', round, computedAt: nowIso(),
    achieved: false, complete: summary.complete, target: config.target, floor,
    targetRule: config.panel === 'dual' ? config.targetRule : 'combined',
    headline: summary.headline, panels: null, belowFloor: [], activeBlockers: [], gaps: summary.gaps || [],
    gate: null, gateBlockers: [],
    behaviorPass: 'missing', failures: [], roundsUsed: 0, maxRounds: config.maxRounds, budgetExhausted: false, paused: false,
  };
  res.roundsUsed = (state.rounds || []).filter((r) => r.role === 'candidate' && r.decided).length;
  res.budgetExhausted = config.runType === 'climb' && res.roundsUsed >= config.maxRounds;
  res.paused = (state.consecutiveLosses || 0) >= config.pauseAfterLosses;

  if (!summary.complete) {
    res.failures.push('نتيجة الجولة ناقصة: فيه حكام لسه ما ردّوش.');
    return res;
  }
  const indicators = summary.indicators || {};
  const checkPanel = (p) => {
    const panel = summary.panels ? summary.panels[p] : null;
    if (!panel) return null;
    const belowFloor = panel.covered.filter((k) => indicators[k].panels[p] < floor - 1e-9).map((k) => ({ criterion: k, mean: indicators[k].panels[p] }));
    const targetMet = panel.mean >= config.target - 1e-9;
    return { mean: panel.mean, covered: panel.covered, pass: targetMet && belowFloor.length === 0, targetMet, belowFloor };
  };
  const panelResults = {};
  for (const p of ['image', 'skill']) { const r = checkPanel(p); if (r) panelResults[p] = r; }
  res.panels = panelResults;

  const overallInd = indicators[OVERALL_KEY];
  const overallOk = !!(overallInd && overallInd.mean >= config.target - 1e-9);
  res.overallLook = { mean: overallInd ? overallInd.mean : null, min: overallInd ? overallInd.min : null, max: overallInd ? overallInd.max : null, weight: CRITERIA_WEIGHTS[OVERALL_KEY] || 2, requiredForDual: config.panel === 'dual' ? config.target : null };
  let rulePass = false;
  if (config.panel === 'dual' && config.targetRule === 'both-panels') {
    rulePass = !!(panelResults.image && panelResults.image.pass && panelResults.skill && panelResults.skill.pass && overallOk);
    if (panelResults.image && !panelResults.image.pass) {
      res.failures.push(`لجنة الصور: المتوسط ${panelResults.image.mean} والهدف ${config.target} والأرضية ${floor}${panelResults.image.belowFloor.length ? ` (تحت الأرضية: ${panelResults.image.belowFloor.map((b) => b.criterion).join('، ')})` : ''}.`);
    }
    if (panelResults.skill && !panelResults.skill.pass) {
      res.failures.push(`لجنة المهارات: المتوسط ${panelResults.skill.mean} والهدف ${config.target} والأرضية ${floor}${panelResults.skill.belowFloor.length ? ` (تحت الأرضية: ${panelResults.skill.belowFloor.map((b) => b.criterion).join('، ')})` : ''}.`);
    }
    if (!overallOk) res.failures.push(`الشكل العام: المتوسط ${overallInd ? overallInd.mean : '—'} لازم يجيب الهدف ${config.target} نفسه في dual (وزنه ×2).`);
  } else {
    const below = CRITERIA.map((c) => indicators[c.key]).filter(Boolean).filter((i) => i.mean < floor - 1e-9).map((i) => ({ criterion: i.key, mean: i.mean }));
    res.belowFloor = below;
    const dualOk = config.panel !== 'dual' || overallOk;
    rulePass = summary.headline >= config.target - 1e-9 && below.length === 0 && dualOk;
    if (summary.headline < config.target - 1e-9) res.failures.push(`المتوسط الموزون (الشكل العام ×2) ${summary.headline} أقل من الهدف ${config.target}.`);
    if (below.length) res.failures.push(`مؤشرات تحت الأرضية ${floor}: ${below.map((b) => `${b.criterion}=${b.mean}`).join('، ')}.`);
    if (config.panel === 'dual' && !overallOk) res.failures.push(`الشكل العام: المتوسط ${overallInd ? overallInd.mean : '—'} لازم يجيب الهدف ${config.target} نفسه في dual (وزنه ×2).`);
  }

  const ds = (state.dismissedBlockers || []).filter((d) => d.round === round);
  const activeBlockers = (summary.blockers || []).filter((b) => !ds.some((d) => d.seat === b.seat && d.criterion === b.criterion && norm(d.title) === norm(b.title)));
  res.activeBlockers = activeBlockers;
  if (activeBlockers.length) res.failures.push(`فيه ${activeBlockers.length} blocker لسه شغال.`);
  if ((summary.gaps || []).length) res.failures.push(`فيه ${summary.gaps.length} فجوة دليل (gaps).`);

  // Shared mandatory quality gate (Impeccable): P0/P1 findings (not overridden/dismissed) block the target.
  const gate = readGate(roundDir(dir, round));
  const gateBlockers = activeGateBlockers(gate, state.dismissedGateFindings || [], round);
  res.gate = gate ? {
    present: true, auditScore: gate.audit.score, critiqueScore: gate.critique.score,
    findingsTotal: gateAllFindings(gate).length, p0p1Open: gateBlockers.length,
    impeccableVersion: gate.impeccableVersion || '',
  } : { present: false, auditScore: null, critiqueScore: null, findingsTotal: 0, p0p1Open: 0, impeccableVersion: '' };
  res.gateBlockers = gateBlockers;
  if (['skill', 'dual'].includes(config.panel) && !gate) res.failures.push('البوابة المشتركة لفحص الجودة (gate) مش متسجلة للجولة دي.');
  if (gateBlockers.length) res.failures.push(`فيه ${gateBlockers.length} finding من فحص الجودة (P0/P1) لسه مفتوحة: ${gateBlockers.map((f) => `${f.id} ${f.severity}`).join('، ')}.`);

  const bpPath = pj(roundDir(dir, round), 'behavior-pass.json');
  const behavior = exists(bpPath) ? readJsonLoose(bpPath) : null;
  res.behaviorPass = behavior ? behavior.status : 'missing';
  const behaviorOk = config.requireBehaviorPass === false || res.behaviorPass === 'pass';
  if (!behaviorOk) res.failures.push(res.behaviorPass === 'missing' ? 'Behavior pass لسه مش متسجل للجولة دي.' : 'Behavior pass نتيجته fail.');

  // Optional post-fix verification (council.mjs verify <dir> <round> ...): only blocks when it exists and failed.
  const verifyPath = pj(roundDir(dir, round), 'verify.json');
  const verifyDoc = exists(verifyPath) ? (() => { try { return readJsonLoose(verifyPath); } catch { return null; } })() : null;
  res.verify = verifyDoc ? { present: true, status: verifyDoc.status, ranAt: verifyDoc.ranAt || null, commands: (verifyDoc.commands || []).length } : { present: false, status: 'missing' };
  const verifyOk = !verifyDoc || verifyDoc.status === 'pass';
  if (!verifyOk) res.failures.push('فحص ما بعد الإصلاح (verify) فشل — صلّح الفشل وأعد الفحص قبل target أو سجّل سبب تجاهله.');

  res.achieved = !!(rulePass && activeBlockers.length === 0 && gateBlockers.length === 0 && (!['skill', 'dual'].includes(config.panel) || gate) && (summary.gaps || []).length === 0 && behaviorOk && verifyOk);
  return res;
}

// ---------------------------------------------------------------------------
// init
// ---------------------------------------------------------------------------
function nextCopyDir(baseDir) {
  for (let i = 2; i < 1000; i++) {
    const cand = `${baseDir}-${i}`;
    if (!exists(cand)) return { dir: cand, suffix: i };
  }
  fail('مش لاقي اسم فاضي للنسخة الجديدة جنب المجلد القديم.');
}

function cmdInit(pos, flags) {
  if (!pos[1]) fail('استخدم: council.mjs init <councilDir> --config <config.json> [--force | --new-copy]');
  const requestedDir = path.resolve(pos[1]);
  if (flags.force && flags['new-copy']) fail('اختار واحد بس: --force بيمسح المجلس القديم ويعيد من الأول، و--new-copy بيسيب القديم ويعمل نسخة جديدة.');
  const cfgPath = flags.config ? path.resolve(String(flags.config)) : null;
  if (!cfgPath) fail('محتاج --config <path>.');
  const raw = readJsonLoose(cfgPath);
  let config = normalizeConfig(raw);
  let errs = validateConfig(config);
  if (errs.length) fail('config فيه أخطاء:\n- ' + errs.join('\n- '));
  const imp = ensureImpeccableForSkillPanel(config);

  let dir = requestedDir;
  let requestedDirKept = null, newCopy = false, copySuffix = null, reset = null;
  const pathExists = exists(dir);
  if (pathExists && !fs.statSync(dir).isDirectory()) fail(`المسار ${dir} موجود بس مش مجلد.`);
  const hasState = exists(pj(dir, 'state.json'));
  const hasConfigOnly = !hasState && exists(pj(dir, 'config.json'));
  const entries = pathExists ? fs.readdirSync(dir) : [];

  if (flags['new-copy']) {
    // Keep the old council untouched and start a fresh sibling copy: <dir>-2, <dir>-3, …
    if (pathExists && entries.length > 0) {
      const pick = nextCopyDir(dir);
      requestedDirKept = dir;
      dir = pick.dir;
      copySuffix = pick.suffix;
      newCopy = true;
      config = { ...config, slug: `${config.slug}-${copySuffix}` };
      errs = validateConfig(config);
      if (errs.length) fail('config فيه أخطاء بعد ما اتحدد اسم النسخة الجديدة:\n- ' + errs.join('\n- '));
    }
  } else if (hasState) {
    if (!flags.force) fail('المجلد ده فيه مجلس قديم (state.json). قبل أي حاجة اسأل المستخدم: (1) يكمّل على القديم بـ status <dir>، ولا (2) يمسح القديم ويبدأ من الأول بـ reset <dir> --yes أو init <dir> --config <file> --force، ولا (3) يسيب القديم ويعمل نسخة جديدة بـ init <dir> --config <file> --new-copy.');
    const stats = dirStats(dir);
    fs.rmSync(dir, { recursive: true, force: true });
    reset = { dir, files: stats.files, bytes: stats.bytes, human: fmtBytes(stats.bytes) };
  } else if (hasConfigOnly && flags.force) {
    fail('المجلد فيه config.json من غير state.json (مش مجلس مكتمل التهيئة) — مش هيتحذف بالـ --force. اختار مجلد تاني أو امسح الملفات بنفسك بعد المراجعة.');
  } else if (hasConfigOnly) {
    fail('المجلد فيه config.json من غير state.json (تهيئة ناقصة). استخدم --force لإعادة التهيئة من الأول أو --new-copy لنسخة جديدة، أو اختار مجلد تاني.');
  } else if (pathExists && entries.length > 0) {
    fail('المجلد موجود وفيه ملفات مش مجلس (مفيش state.json) — مش هيتحذف تلقائي. اختار مجلد تاني أو استخدم --new-copy.');
  }

  ensureDir(dir);
  writeJson(pj(dir, 'config.json'), config);
  const state = {
    schema: 'oumara-ui-rating/state@1', schemaVersion: 4, slug: config.slug, rubricVersion: RUBRIC_VERSION, createdAt: nowIso(), updatedAt: nowIso(),
    runType: config.runType, panel: config.panel, mode: config.mode || 'deep',
    ...(config.mode === 'quick' ? { quickVariant: config.quickVariant } : {}),
    noise: null, keptRound: null,
    rounds: [], consecutiveLosses: 0, dismissedBlockers: [], dismissedGateFindings: [], status: 'active',
  };
  writeJson(pj(dir, 'state.json'), state);
  writeText(pj(dir, 'brief.md'), renderBrief(config));
  writeText(pj(dir, 'compare-brief.md'), renderCompareBrief(config));
  const gitExclude = ensureOumaraGitExcluded(dir);
  console.log(JSON.stringify({
    ok: true, dir, ...(newCopy ? { requestedDir, keptExisting: requestedDirKept, newCopy: true, copySuffix } : { newCopy: false }),
    ...(reset ? { reset } : {}),
    slug: config.slug, runType: config.runType, panel: config.panel, mode: config.mode || 'deep',
    ...(config.mode === 'quick' ? { quickVariant: config.quickVariant } : {}),
    ...(isSuperQuick(config) ? { superQuickJudges: config.superQuickJudges, superQuickSkills: config.superQuickSkills } : {}),
    overallJudges: config.overallJudges, overallJudgeModel: config.overallJudgeModel || null, overallLeadModel: config.overallLeadModel || null,
    judgeModel: config.judgeModel || null, imageJudgeModel: config.imageJudgeModel || null,
    workerModel: config.workerModel || null, workerModels: config.workerModels || [],
    captureModel: config.captureModel || null, captureModels: config.captureModels || [],
    rubricVersion: RUBRIC_VERSION,
    impeccable: imp ? { version: imp.version, engine: imp.engine, minVersion: IMPECCABLE_MIN_VERSION } : null,
    gitExclude: gitExclude || 'مش جوه git repo — مفيش exclude محتاج يتضاف',
    activeSeats: activeSeats(config).map((s) => ({ id: s.id, kind: s.kind, label: s.label, owns: s.owns, skills: s.skills, connector: s.connector, compare: !!s.compare })),
    overallSeats: overallSeats(config).map((s) => ({ id: s.id, kind: s.kind, label: s.label })),
    ...(isStandardQuick(config) ? {
      indicatorsPerJudge: config.indicatorsPerJudge,
      quickPools: quickPools(config),
      quickGroups: quickGroupDefs(config).map((g) => ({ id: g.suffix, criteria: g.keys, label: g.labelAr, pool: g.pool })),
      quickNote: 'الوضع السريع: كل حاكم يشتغل على مجموعة مؤشرات (indicatorsPerJudge، الافتراضي 2)؛ prepare بيولّد حزم الاختيار للمجموعات (choiceTasks) وحزم الصور (scoreTasks)؛ بعد اختيار المهارات شغّل expand لتوليد طلبات المهارات المستقلة (skillTasks).',
    } : {}),
    ...(isSuperQuick(config) ? {
      superQuickNote: 'Super Quick: مفيش choice/expand ولا طلبات مهارات منفصلة. prepare بيولّد حزمة/حزمة لكل حاكم شامل (scoreTasks) — كل حاكم يقيّم العشرة مؤشرات في نداء واحد بالحزمة الثابتة + impeccable؛ حكام الصور بيعملوا مقارنة A/B العمياء جوه نفس الطلب. النداءات لكل تقييم = superQuickJudges لكل لجنة نشطة.',
    } : {}),
    next: config.runType === 'climb'
      ? 'صوّر الأدلة ثم: prepare <dir> 00 --evidence <evidenceDir>'
      : 'صوّر الأدلة ثم: prepare <dir> 00 --evidence <evidenceDir> (وضع مراجعة: تقييم واحد بدون جولات)',
  }, null, 2));
}

// ---------------------------------------------------------------------------
// prepare
// ---------------------------------------------------------------------------
const ALLOWED_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp']);

function validateEvidenceDir(evidenceDir) {
  const manPath = pj(evidenceDir, 'manifest.json');
  if (!exists(manPath)) fail(`مفيش manifest.json في ${evidenceDir}`);
  const manifest = readJsonLoose(manPath);
  const items = manifest.items;
  if (!Array.isArray(items) || !items.length) fail('manifest.items لازم يكون فيه عنصر واحد على الأقل.');
  const ids = new Set();
  const usedFiles = new Set();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const where = `items[${i}]`;
    if (!it || typeof it !== 'object') fail(`${where} لازم object.`);
    if (!it.id || typeof it.id !== 'string') fail(`${where}: id مطلوب.`);
    if (ids.has(it.id)) fail(`${where}: id مكرر "${it.id}".`);
    ids.add(it.id);
    if (!['screen', 'element', 'overlay', 'behavior'].includes(it.kind || 'screen')) fail(`${where}: kind لازم screen|element|overlay|behavior.`);
    if (!Array.isArray(it.files) || !it.files.length) fail(`${where}: files لازم فيها صورة واحدة على الأقل.`);
    if ((it.kind || 'screen') === 'behavior' && it.files.length < 2) fail(`${where}: behavior strip لازم إطارين على الأقل (قبل → أثناء → بعد).`);
    for (const f of it.files) {
      if (typeof f !== 'string' || !f.trim()) fail(`${where}: اسم ملف غير صالح.`);
      if (f === '.' || f === '..' || f !== path.basename(f) || /[\\/\0]/.test(f)) fail(`${where}: اسم الملف لازم يكون اسم ملف بسيط جوه مجلد الأدلة "${f}".`);
      const evRoot = path.resolve(evidenceDir);
      const fp = path.resolve(evRoot, f);
      if (path.dirname(fp) !== evRoot) fail(`${where}: المسار خارج مجلد الأدلة "${f}".`);
      if (!exists(fp)) fail(`${where}: الملف مش موجود "${f}".`);
      if (usedFiles.has(f)) fail(`${where}: الملف "${f}" مستخدم في أكثر من عنصر.`);
      usedFiles.add(f);
      const ext = path.extname(f).toLowerCase();
      if (!ALLOWED_EXT.has(ext)) fail(`${where}: صيغة غير مدعومة "${f}" (png/jpg/webp بس).`);
      const lst = fs.lstatSync(fp);
      if (lst.isSymbolicLink()) fail(`${where}: symlink غير مسموح "${f}" — حط الملف نفسه جوه مجلد الأدلة.`);
      const st = fs.statSync(fp);
      if (!st.isFile() || st.size < 100) fail(`${where}: الملف "${f}" فاضي أو صغير جداً.`);
    }
  }
  return manifest;
}

function neutralCopyEvidence(srcEvidenceDir, manifest, dstEvidenceDir) {
  ensureDir(dstEvidenceDir);
  let counter = 0;
  const fileMap = {};
  const newManifest = structuredClone(manifest);
  newManifest.schema = newManifest.schema || 'oumara-ui-rating/manifest@1';
  const hashes = [];
  for (const item of newManifest.items) {
    item.kind = item.kind || 'screen';
    const newFiles = [];
    for (const f of item.files) {
      counter++;
      const ext = path.extname(f).toLowerCase() === '.jpeg' ? '.jpg' : path.extname(f).toLowerCase();
      const neutral = `f${String(counter).padStart(2, '0')}${ext}`;
      copyFile(pj(srcEvidenceDir, f), pj(dstEvidenceDir, neutral));
      fileMap[neutral] = f;
      hashes.push({ file: neutral, sha256: sha256File(pj(dstEvidenceDir, neutral)) });
      newFiles.push(neutral);
    }
    item.files = newFiles;
  }
  writeJson(pj(dstEvidenceDir, 'manifest.json'), newManifest);
  return { manifest: newManifest, fileMap, hashes };
}

function randomToken() {
  let t;
  do { t = 'j-' + crypto.randomBytes(4).toString('hex'); } while (exists(pj('.', t)));
  return t;
}

function listEvidenceFiles(evidenceDir) {
  return fs.readdirSync(evidenceDir).filter((f) => f !== 'manifest.json' && fs.statSync(pj(evidenceDir, f)).isFile()).sort();
}

function copyBasePackage({ pkgDir, briefText, rubricText, evDst, copied, dir, rd, inventoryExists, kind, config = null, keys = null }) {
  const shotsDir = pj(pkgDir, 'shots');
  ensureDir(shotsDir);
  ensureDir(pj(pkgDir, 'out'));
  for (const f of listEvidenceFiles(evDst)) copyFile(pj(evDst, f), pj(shotsDir, f));
  writeJson(pj(shotsDir, 'manifest.json'), copied.manifest);
  writeText(pj(pkgDir, 'brief.md'), briefText);
  writeText(pj(pkgDir, 'rubric.md'), rubricText);
  if (kind === 'skill') {
    ensureDir(pj(pkgDir, 'measured'));
    if (inventoryExists) copyFile(pj(dir, 'inventory.json'), pj(pkgDir, 'project-inventory.json'));
    const mDir = pj(rd, 'measured');
    if (exists(mDir)) {
      for (const f of fs.readdirSync(mDir).filter((x) => x.endsWith('.json'))) copyFile(pj(mDir, f), pj(pkgDir, 'measured', f));
    }
    copyPatternLibrary(pkgDir, { councilDir: dir, config, keys });
  }
  if (kind === 'skill' || kind === 'choice') copyGateIntoDir(rd, pkgDir);
}

// ---------------------------------------------------------------------------
// Pattern library overlay: optional project-level + council-level local patterns
// (.oumara/ui-rating/patterns.local.json in the project, and <council>/patterns.local.json).
// Local patterns override global ones with the same id when `overrides: true`.
// ---------------------------------------------------------------------------
function readGlobalPatternLibrary() {
  const p = pj(SKILL_DIR, 'references', 'ui-pattern-library.json');
  return exists(p) ? readJsonLoose(p) : null;
}

function rawLocalPatterns(dir, config) {
  const files = [];
  if (config && config.project && config.project.root && exists(config.project.root)) files.push(pj(config.project.root, '.oumara', 'ui-rating', 'patterns.local.json'));
  files.push(pj(dir, 'patterns.local.json'));
  const byId = new Map();
  const order = [];
  for (const f of files) {
    if (!exists(f)) continue;
    const raw = readJsonLoose(f);
    const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.patterns) ? raw.patterns : null);
    if (!list) fail(`${f} لازم يكون array أنماط أو object فيه patterns[]`);
    for (const p of list) {
      if (!p || typeof p !== 'object' || !p.id) continue;
      const id = String(p.id);
      if (!byId.has(id)) order.push(id);
      byId.set(id, p);
    }
  }
  return order.map((id) => byId.get(id));
}

function getLocalPatterns(dir, config) {
  const raw = rawLocalPatterns(dir, config);
  if (!raw.length) return [];
  const glob = readGlobalPatternLibrary();
  const knownIds = new Set(((glob && glob.patterns) || []).map((p) => p.id));
  const v = validateLocalPatterns({ patterns: raw }, { knownIds, allowedIndicators: CRITERIA_KEYS });
  if (!v.ok) fail(`أنماط المشروع المحلية (patterns.local.json) فيها أخطاء:\n- ${v.errors.join('\n- ')}`);
  return v.patterns;
}

// Copies the UI pattern library into an isolated skill/overall judge package so judges never
// need to read outside their package (keeps blind judging + one self-contained prompt). Local
// project patterns are merged into the copied library; a relevant subset is added per seat.
function copyPatternLibrary(pkgDir, opts = {}) {
  const { councilDir = null, config = null, keys = null } = opts;
  const patDir = pj(pkgDir, 'patterns');
  ensureDir(patDir);
  const glob = readGlobalPatternLibrary();
  const locals = councilDir ? getLocalPatterns(councilDir, config) : [];
  let merged = glob;
  if (glob && locals.length) merged = mergePatternLibrary(glob, locals).library;
  const libPath = pj(patDir, 'ui-pattern-library.json');
  if (merged) writeJson(libPath, merged);
  else {
    const src = pj(SKILL_DIR, 'references', 'ui-pattern-library.json');
    if (exists(src)) copyFile(src, libPath);
  }
  const topSrc = pj(SKILL_DIR, 'references', 'ui-patterns-top.md');
  if (exists(topSrc)) copyFile(topSrc, pj(patDir, 'ui-patterns-top.md'));
  if (locals.length) {
    writeJson(pj(patDir, 'local-patterns.json'), { schema: 'oumara-ui-rating/local-patterns@1', count: locals.length, ids: locals.map((p) => p.id), patterns: locals });
  }
  if (merged) {
    const rel = keys && keys.length ? relevantPatterns(merged, keys) : (merged.patterns || []);
    writeJson(pj(patDir, 'relevant.json'), {
      schema: 'oumara-ui-rating/relevant-patterns@1', keys: keys || [], count: rel.length,
      note: 'أهم أنماط المؤشرات المملوكة للحاكم (المكتبة الكاملة في ui-pattern-library.json).',
      patterns: rel,
    });
  }
}

function criteriaListText(keys) {
  return keys.map((k) => `- **${k}** — ${CRITERIA_BY_KEY[k] ? CRITERIA_BY_KEY[k].ar : k}`).join('\n');
}

function renderQuickChoiceTask(group, ctx) {
  const tpl = readAsset('judge-quick-choice.md');
  const pkgDir = ctx.pkgDir;
  return renderTemplate(tpl, {
    CRITERIA_LIST: criteriaListText(group.keys),
    CRITERIA_KEYS_JSON: JSON.stringify(group.keys),
    CRITERION_COUNT: String(group.keys.length),
    POOL_LIST: group.pool.map((s) => `\`${s}\``).join('، '),
    TOKEN_DIR: pkgDir,
    SHOTS_DIR: pj(pkgDir, 'shots'),
    MANIFEST_PATH: pj(pkgDir, 'shots', 'manifest.json'),
    BRIEF_PATH: pj(pkgDir, 'brief.md'),
    RUBRIC_PATH: pj(pkgDir, 'rubric.md'),
    OUTPUT_PATH: pj(pkgDir, 'out', 'choice.json'),
    GATE_PATH: pj(pkgDir, 'impeccable', 'gate.json'),
    CRITIQUE_PATH: pj(pkgDir, 'impeccable', 'critique.md'),
    IMPECCABLE_MIN_VERSION,
    RUBRIC_VERSION,
  });
}

function renderQuickSkillTask(group, skill, ctx) {
  const tpl = readAsset('judge-quick-skill.md');
  const pkgDir = ctx.pkgDir;
  return renderTemplate(tpl, {
    SKILL: skill,
    CRITERIA_LIST: criteriaListText(group.keys),
    CRITERIA_KEYS_JSON: JSON.stringify(group.keys),
    CRITERION_COUNT: String(group.keys.length),
    SKILL_PATH: skillReadHint([skill]),
    TOKEN_DIR: pkgDir,
    SHOTS_DIR: pj(pkgDir, 'shots'),
    MANIFEST_PATH: pj(pkgDir, 'shots', 'manifest.json'),
    BRIEF_PATH: pj(pkgDir, 'brief.md'),
    RUBRIC_PATH: pj(pkgDir, 'rubric.md'),
    OUTPUT_PATH: pj(pkgDir, 'out', 'result.json'),
    PROJECT_ROOT: ctx.config.project.root || '',
    BASE_URL: ctx.config.project.baseUrl || '',
    RUN_COMMAND: ctx.config.project.runCommand || '',
    INVENTORY_PATH: pj(pkgDir, 'project-inventory.json'),
    MEASURED_DIR: pj(pkgDir, 'measured'),
    PATTERNS_TOP_PATH: pj(pkgDir, 'patterns', 'ui-patterns-top.md'),
    PATTERN_LIBRARY_PATH: pj(pkgDir, 'patterns', 'ui-pattern-library.json'),
    IMPECCABLE_GUIDE: impeccableGuideForKeys(group.keys),
    GATE_PATH: pj(pkgDir, 'impeccable', 'gate.json'),
    CRITIQUE_PATH: pj(pkgDir, 'impeccable', 'critique.md'),
    IMPECCABLE_MIN_VERSION,
    RUBRIC_VERSION,
  });
}

function renderScoreTask(seat, ctx) {
  const isSkill = seat.kind === 'skill';
  const tpl = readAsset(isSkill ? 'judge-score-skill.md' : 'judge-score-image.md');
  return renderTemplate(tpl, {
    SEAT_ID: seat.id,
    SEAT_LABEL: seat.label,
    SEAT_KIND: seat.kind,
    SKILLS: seat.skills && seat.skills.length ? seat.skills.map((s) => `\`${s}\``).join('، ') : '—',
    SKILL_PATHS: seat.kind === 'skill' ? skillReadHint([...(seat.skills || []), 'impeccable']) : '- (مفيش مهارات موكلة)',
    OWNS_LIST: ownList(ctx.config, seat.owns),
    OWNS_KEYS: seat.owns.map((k) => `"${k}"`).join(', '),
    TOKEN_DIR: ctx.seatDir,
    SHOTS_DIR: pj(ctx.seatDir, 'shots'),
    MANIFEST_PATH: pj(ctx.seatDir, 'shots', 'manifest.json'),
    BRIEF_PATH: pj(ctx.seatDir, 'brief.md'),
    RUBRIC_PATH: pj(ctx.seatDir, 'rubric.md'),
    OUTPUT_PATH: pj(ctx.seatDir, 'out', 'result.json'),
    PROJECT_ROOT: ctx.config.project.root || '',
    BASE_URL: ctx.config.project.baseUrl || '',
    RUN_COMMAND: ctx.config.project.runCommand || '',
    INVENTORY_PATH: pj(ctx.seatDir, 'project-inventory.json'),
    MEASURED_DIR: pj(ctx.seatDir, 'measured'),
    PATTERNS_TOP_PATH: pj(ctx.seatDir, 'patterns', 'ui-patterns-top.md'),
    PATTERN_LIBRARY_PATH: pj(ctx.seatDir, 'patterns', 'ui-pattern-library.json'),
    SEAT_NOTES: seat.notes || '',
    CONNECTOR: seat.connector || 'subagent',
    IMPECCABLE_GUIDE: seat.kind === 'skill' ? impeccableGuideForKeys(seat.owns || []) : '',
    GATE_PATH: pj(ctx.seatDir, 'impeccable', 'gate.json'),
    CRITIQUE_PATH: pj(ctx.seatDir, 'impeccable', 'critique.md'),
    IMPECCABLE_MIN_VERSION,
    RUBRIC_VERSION,
  });
}

function renderSuperImageTask(seat, ctx) {
  const tpl = readAsset('judge-super-image.md');
  const seatDir = ctx.seatDir;
  const compare = ctx.canCompare && ctx.pkg && ctx.pkg.compare ? ctx.pkg.compare : null;
  const cmpDir = compare ? compare.dir : '';
  const compareField = compare
    ? `,\n  "compare": {\n    "pick": "A" | "B" | "tie",\n    "confidence": "high" | "medium" | "low",\n    "reason": "سبب مختصر لاختيارك",\n    "perCriterion": { "<criterion_key>": { "winner": "A" | "B" | "tie", "why": "..." } }\n  }`
    : '';
  const compareSection = compare
    ? `## المقارنة العمياء A/B (ضمن نفس الطلب — بعد ما تخلّص الدرجات)
1. **الأول:** قيّم لقطات النسخة الحالية في \`${pj(seatDir, 'shots')}\` واكتب \`scores\` لكل مؤشراتك التسعة.
2. **بعدين:** افتح الإصدار **A** في \`${pj(cmpDir, 'A', 'shots')}\` (والـ manifest \`${pj(cmpDir, 'A', 'shots', 'manifest.json')}\`) والإصدار **B** في \`${pj(cmpDir, 'B', 'shots')}\` (والـ manifest \`${pj(cmpDir, 'B', 'shots', 'manifest.json')}\`)، واقرأ الـ compare brief في \`${pj(cmpDir, 'compare-brief.md')}\`.
3. الترتيب **عشوائي ومقصود** — متحاولش تعرف مين الأقدم ومين الأحدث، ومتقراش أي حاجة برّه \`${seatDir}\`.
4. شوف كل الصور في A و B بنفسك وقارن العنصر بنفسه. اختار الأفضل **لتجربة المستخدم** وفق المؤشرات التسعة: \`"A"\` أو \`"B"\` أو \`"tie"\`، مع \`reason\` قصير و\`confidence\` و\`perCriterion\` (اختياري).
5. اكتب المقارنة في نفس ملف الـ JSON تحت مفتاح \`compare\` مع \`scores\` — **الملف واحد فيه الاتنين**. لو \`compare\` ناقص أو مش صالح الـ ingest هيرفض الطلب ده.`
    : `## المقارنة العمياء
مش مطلوبة في الطلب ده (جولة أساس أو بدون نسخة محفوظة للمقارنة). **متضيفش** حقل \`compare\` في الـ JSON.`;
  return renderTemplate(tpl, {
    SEAT_ID: seat.id,
    SEAT_LABEL: seat.label,
    TOKEN_DIR: seatDir,
    SHOTS_DIR: pj(seatDir, 'shots'),
    MANIFEST_PATH: pj(seatDir, 'shots', 'manifest.json'),
    BRIEF_PATH: pj(seatDir, 'brief.md'),
    RUBRIC_PATH: pj(seatDir, 'rubric.md'),
    OUTPUT_PATH: pj(seatDir, 'out', 'result.json'),
    OWNS_LIST: ownList(ctx.config, seat.owns),
    OWNS_KEYS: seat.owns.map((k) => `"${k}"`).join(', '),
    SEAT_NOTES: seat.notes || '',
    COMPARE_SECTION: compareSection,
    COMPARE_FIELD: compareField,
  });
}

function renderOverallTask(seat, ctx) {
  const tpl = readAsset('judge-overall.md');
  const pkgDir = ctx.pkgDir;
  const gateExists = exists(ctx.gatePath);
  const gateNote = gateExists
    ? 'البوابة المشتركة مسجلة للجولة دي.'
    : 'البوابة المشتركة مش مسجلة للجولة دي (ممكن يحصل في لجنة صور فقط)؛ لو الملفات مش موجودة اعتمد على أوامر impeccable اللي شغّلتها بنفسك.';
  return renderTemplate(tpl, {
    SEAT_ID: seat.id,
    SEAT_LABEL: seat.label,
    TOKEN_DIR: pkgDir,
    SHOTS_DIR: pj(pkgDir, 'shots'),
    MANIFEST_PATH: pj(pkgDir, 'shots', 'manifest.json'),
    BRIEF_PATH: pj(pkgDir, 'brief.md'),
    RUBRIC_PATH: pj(pkgDir, 'rubric.md'),
    OTHER_FEEDBACK_PATH: pj(pkgDir, 'other-indicators.md'),
    OTHER_FEEDBACK: ctx.otherFeedback || '(لسه متولدش — اقرأ الملف من OTHER_FEEDBACK_PATH)',
    PATTERNS_TOP_PATH: pj(pkgDir, 'patterns', 'ui-patterns-top.md'),
    PATTERN_LIBRARY_PATH: pj(pkgDir, 'patterns', 'ui-pattern-library.json'),
    OUTPUT_PATH: pj(pkgDir, 'out', 'result.json'),
    PROJECT_ROOT: ctx.config.project.root || '(غير متاح — اعتمد على التطبيق الشغال والصور)',
    BASE_URL: ctx.config.project.baseUrl || '',
    RUN_COMMAND: ctx.config.project.runCommand || '',
    INVENTORY_PATH: pj(pkgDir, 'project-inventory.json'),
    MEASURED_DIR: pj(pkgDir, 'measured'),
    GATE_PATH: ctx.gatePath,
    CRITIQUE_PATH: ctx.critiquePath,
    GATE_NOTE: gateNote,
    IMPECCABLE_GUIDE: impeccableGuideForKeys([OVERALL_KEY]),
    IMPECCABLE_MIN_VERSION,
    RUBRIC_VERSION,
    SEAT_NOTES: seat.notes || '',
  });
}

function renderCompareTask(seat, ctx) {
  const tpl = readAsset('judge-compare-image.md');
  return renderTemplate(tpl, {
    SEAT_ID: seat.id,
    SEAT_LABEL: seat.label,
    CMP_DIR: ctx.cmpDir,
    A_DIR: pj(ctx.cmpDir, 'A', 'shots'),
    B_DIR: pj(ctx.cmpDir, 'B', 'shots'),
    A_MANIFEST: pj(ctx.cmpDir, 'A', 'shots', 'manifest.json'),
    B_MANIFEST: pj(ctx.cmpDir, 'B', 'shots', 'manifest.json'),
    COMPARE_BRIEF: pj(ctx.cmpDir, 'compare-brief.md'),
    RUBRIC_PATH: pj(ctx.cmpDir, 'rubric.md'),
    OUTPUT_PATH: pj(ctx.cmpDir, 'out', 'result.json'),
    OWNS_LIST: ownList(ctx.config, CRITERIA_KEYS),
  });
}

// Copies rounds/round-XX/measured/*.json into every active skill seat's isolated package
// (never into image seats) and refreshes meta.measured.
function syncMeasuredToSkillSeats(rd, meta, config) {
  const mDir = pj(rd, 'measured');
  meta.measured = meta.measured || {};
  if (!exists(mDir)) return [];
  const seats = activeSeats(config).filter((s) => s.kind === 'skill' || s.kind === 'overall');
  const copiedTo = [];
  for (const f of fs.readdirSync(mDir).filter((x) => x.endsWith('.json'))) {
    let env;
    try { env = readJsonLoose(pj(mDir, f)); } catch { continue; }
    if (!env || typeof env !== 'object' || Array.isArray(env)) continue;
    const kind = env.kind || f.replace(/\.json$/, '');
    meta.measured[kind] = {
      file: `measured/${kind}.json`, source: env.source || '', summary: env.summary || '',
      sha256: sha256File(pj(mDir, f)), attachedAt: env.attachedAt || '',
    };
    for (const seat of seats) {
      const pkg = meta.packages && meta.packages[seat.id];
      if (!pkg || !exists(pkg.dir)) continue;
      const dst = pj(pkg.dir, 'measured', `${kind}.json`);
      copyFile(pj(mDir, f), dst);
      copiedTo.push({ seat: seat.id, file: dst, kind });
    }
  }
  return copiedTo;
}

function syncQuickMeasuredMeta(rd, meta) {
  meta.measured = meta.measured || {};
  const mDir = pj(rd, 'measured');
  if (!exists(mDir)) return;
  for (const f of fs.readdirSync(mDir).filter((x) => x.endsWith('.json'))) {
    try {
      const env = readJsonLoose(pj(mDir, f));
      if (!env || typeof env !== 'object' || Array.isArray(env)) continue;
      const kind = env.kind || f.replace(/\.json$/, '');
      meta.measured[kind] = {
        file: `measured/${kind}.json`, source: env.source || '', summary: env.summary || '',
        sha256: sha256File(pj(mDir, f)), attachedAt: env.attachedAt || '',
      };
    } catch { /* ignore unreadable measured file */ }
  }
}

function syncQuickMeasured(rd, meta, config) {
  if (!isQuick(config) || !meta.quick || !meta.quick.groups) return [];
  const mDir = pj(rd, 'measured');
  if (!exists(mDir)) return [];
  const files = fs.readdirSync(mDir).filter((x) => x.endsWith('.json'));
  const copied = [];
  for (const g of quickGroupDefs(config)) {
    const qc = meta.quick.groups[g.suffix];
    if (!qc || !qc.skills) continue;
    for (const [skill, pkg] of Object.entries(qc.skills)) {
      if (!pkg || !pkg.dir || !exists(pkg.dir)) continue;
      for (const f of files) {
        let env;
        try { env = readJsonLoose(pj(mDir, f)); } catch { continue; }
        const kind = (env && env.kind) || f.replace(/\.json$/, '');
        const dst = pj(pkg.dir, 'measured', `${kind}.json`);
        copyFile(pj(mDir, f), dst);
        copied.push({ seat: `q-skill-${g.suffix}`, skill, file: dst, kind });
      }
    }
  }
  return copied;
}

function copyGateIntoDir(rd, pkgDir) {
  const gDir = pj(rd, 'gate');
  if (!exists(pj(gDir, 'gate.json'))) return false;
  const dst = pj(pkgDir, 'impeccable');
  ensureDir(dst);
  copyFile(pj(gDir, 'gate.json'), pj(dst, 'gate.json'));
  if (exists(pj(gDir, 'critique.md'))) copyFile(pj(gDir, 'critique.md'), pj(dst, 'critique.md'));
  return true;
}
function gateMetaFrom(rd) {
  const gDir = pj(rd, 'gate');
  const gp = pj(gDir, 'gate.json');
  if (!exists(gp)) return null;
  const meta = { file: 'gate/gate.json', sha256: sha256File(gp) };
  if (exists(pj(gDir, 'critique.md'))) { meta.critiqueFile = 'gate/critique.md'; meta.critiqueSha256 = sha256File(pj(gDir, 'critique.md')); }
  try {
    const g = readJsonLoose(gp);
    meta.auditScore = g.audit ? g.audit.score : null;
    meta.critiqueScore = g.critique ? g.critique.score : null;
    meta.impeccableVersion = g.impeccableVersion || '';
  } catch { /* ignore */ }
  return meta;
}
function syncGateToSkillSeats(rd, meta, config) {
  meta.gate = gateMetaFrom(rd);
  if (!meta.gate) return [];
  const copied = [];
  for (const s of activeSeats(config).filter((x) => x.kind === 'skill' || x.kind === 'overall')) {
    const pkg = meta.packages && meta.packages[s.id];
    if (!pkg || !exists(pkg.dir)) continue;
    if (copyGateIntoDir(rd, pkg.dir)) copied.push({ seat: s.id, dir: pkg.dir });
  }
  return copied;
}
function syncGateToQuickPackages(rd, meta, config) {
  meta.gate = gateMetaFrom(rd);
  if (!meta.gate || !meta.quick || !meta.quick.groups) return [];
  const copied = [];
  for (const g of quickGroupDefs(config)) {
    const qc = meta.quick.groups[g.suffix];
    if (!qc) continue;
    if (qc.choice && qc.choice.dir && exists(qc.choice.dir) && copyGateIntoDir(rd, qc.choice.dir)) copied.push({ seat: `choice:${g.suffix}`, dir: qc.choice.dir });
    for (const [skill, pkg] of Object.entries(qc.skills || {})) {
      if (pkg && pkg.dir && exists(pkg.dir) && copyGateIntoDir(rd, pkg.dir)) copied.push({ seat: `skill:${g.suffix}:${skill}`, dir: pkg.dir });
    }
  }
  for (const s of overallSeats(config)) {
    const pkg = meta.packages && meta.packages[s.id];
    if (pkg && pkg.dir && exists(pkg.dir) && copyGateIntoDir(rd, pkg.dir)) copied.push({ seat: s.id, dir: pkg.dir });
  }
  return copied;
}

// Every round gets isolated packages for the overall_look judge(s) too. Their review task.md is
// generated later by `overall <dir> <round>` once the other indicators' results exist.
function prepareOverallPackages({ config, tokenDir, evDst, copied, briefText, rubricText, inventoryExists, dir }) {
  const packages = {};
  const tasks = [];
  for (const seat of overallSeats(config)) {
    const seatDir = pj(tokenDir, 'seats', seat.id);
    const shotsDir = pj(seatDir, 'shots');
    ensureDir(shotsDir); ensureDir(pj(seatDir, 'out')); ensureDir(pj(seatDir, 'measured'));
    for (const f of listEvidenceFiles(evDst)) copyFile(pj(evDst, f), pj(shotsDir, f));
    writeJson(pj(shotsDir, 'manifest.json'), copied.manifest);
    writeText(pj(seatDir, 'brief.md'), briefText);
    writeText(pj(seatDir, 'rubric.md'), rubricText);
    if (inventoryExists) copyFile(pj(dir, 'inventory.json'), pj(seatDir, 'project-inventory.json'));
    // Pattern library travels inside the isolated overall-judge package (no external reads needed).
    copyPatternLibrary(seatDir, { councilDir: dir, config, keys: [...CRITERIA_KEYS] });
    packages[seat.id] = { dir: seatDir, output: pj(seatDir, 'out', 'result.json'), task: null, overall: true };
    tasks.push({ seat: seat.id, packageDir: seatDir, output: packages[seat.id].output, model: resolveJudgeModel(config, 'overall', seat) });
  }
  return { packages, tasks };
}

function cmdPrepare(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  const round = pos[2];
  if (!pos[1] || !validRoundId(round)) fail('استخدم: council.mjs prepare <councilDir> <round> --evidence <dir>  (round مثل 00 أو 00b أو 01 أو 01r)');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  ensureImpeccableForSkillPanel(config);
  const rd = roundDir(dir, round);
  if (exists(pj(rd, 'round.json')) && !flags.force) fail(`الجولة ${round} متجهزة بالفعل. استخدم --force لو عايز تعيد التحضير.`);

  const role = roundRole(round);
  let srcDir;
  if (round === '00b') {
    const baseEv = pj(roundDir(dir, '00'), 'evidence');
    if (!exists(pj(baseEv, 'manifest.json'))) fail('لازم تجهّز الجولة 00 الأول قبل 00b.');
    srcDir = baseEv;
  } else {
    if (!flags.evidence) fail('محتاج --evidence <dir> (المجلد اللي فيه manifest.json + الصور).');
    srcDir = path.resolve(String(flags.evidence));
  }
  const manifest = validateEvidenceDir(srcDir);
  const surfIds = new Set(config.scope.surfaces.map((s) => s.id));
  const unknownSurfaces = [...new Set(manifest.items.map((it) => it.surface).filter((s) => s && !surfIds.has(s)))];
  if (unknownSurfaces.length) fail(`manifest فيه surfaces مش موجودة في scope.surfaces بتاع config: ${unknownSurfaces.join('، ')}. ضيفها للنطاق أو صحّح الـ id.`);
  const coverage = computeCoverage(config, manifest);
  if ((config.evidence.strict || flags['strict-evidence']) && !coverage.ok) {
    fail(`تغطية الأدلة ناقصة (${coverage.covered}/${coverage.expected} خلية${coverage.missing.length ? ` — ناقص: ${coverage.missing.slice(0, 8).join('، ')}${coverage.missing.length > 8 ? '…' : ''}` : ''}${coverage.behaviorStrips === 0 ? ' + مفيش شرائط سلوك' : ''}). كمّل التصوير أو استخدم --strict-evidence بعد ما تكمل.`);
  }

  ensureDir(rd);
  const evDst = pj(rd, 'evidence');
  if (exists(evDst)) fs.rmSync(evDst, { recursive: true, force: true });
  const copied = neutralCopyEvidence(srcDir, manifest, evDst);
  writeJson(pj(rd, 'coverage.json'), coverage);

  // Visual regression vs the last kept round (zero-dependency PNG diff; additive, never blocks prepare).
  let visualDiff = null;
  const keptForDiff = state.keptRound || null;
  if (role === 'candidate' && keptForDiff) {
    const baseEvDir = pj(roundDir(dir, keptForDiff), 'evidence');
    if (exists(pj(baseEvDir, 'manifest.json'))) {
      try {
        visualDiff = buildVisualDiff({ baseDir: baseEvDir, candDir: evDst, round, baseRound: keptForDiff, threshold: config.visualDiff.threshold });
        writeJson(pj(rd, 'visual-diff.json'), visualDiff);
      } catch (e) {
        visualDiff = { schema: 'oumara-ui-rating/visual-diff@1', round, baseRound: keptForDiff, error: e.message, overallRatio: null, changedFiles: 0, totalFiles: 0, identical: false, files: [] };
      }
    }
  }
  const prepareExtras = {
    coverage: { ok: coverage.ok, expected: coverage.expected, covered: coverage.covered, missing: coverage.missing, behaviorStrips: coverage.behaviorStrips, warnings: coverage.warnings },
    ...(visualDiff ? {
      visualDiff: visualDiff.error
        ? { error: visualDiff.error, baseRound: visualDiff.baseRound }
        : { baseRound: visualDiff.baseRound, overallRatio: visualDiff.overallRatio, changedFiles: visualDiff.changedFiles, totalFiles: visualDiff.totalFiles, identical: visualDiff.identical },
    } : {}),
  };

  // Blind packages: one isolated directory per seat. No round number, no seat name, no target.
  let token;
  do { token = randomToken(); } while (exists(pj(dir, 'judging', token)));
  const tokenDir = pj(dir, 'judging', token);
  ensureDir(tokenDir);
  const briefText = renderBrief(config);
  const rubricText = readRef('rubric.md');
  const inventoryExists = exists(pj(dir, 'inventory.json'));

  // 00b must be judged on identical evidence to 00 — including measured evidence and the shared quality gate.
  if (round === '00b') {
    const m00 = pj(roundDir(dir, '00'), 'measured');
    if (exists(m00)) {
      ensureDir(pj(rd, 'measured'));
      for (const f of fs.readdirSync(m00).filter((x) => x.endsWith('.json'))) copyFile(pj(m00, f), pj(rd, 'measured', f));
    }
    const g00 = pj(roundDir(dir, '00'), 'gate');
    if (exists(pj(g00, 'gate.json'))) {
      ensureDir(pj(rd, 'gate'));
      for (const f of fs.readdirSync(g00)) if (fs.statSync(pj(g00, f)).isFile()) copyFile(pj(g00, f), pj(rd, 'gate', f));
    }
  }

  // ---------------- Super Quick (quick + quickVariant "super"): one comprehensive judge per panel ----------------
  if (isSuperQuick(config)) {
    const seats = superQuickSeats(config);
    const comparers = seats.filter((s) => s.kind === 'image' && s.compare);
    const keptRound = state.keptRound || null;
    const canCompare = role === 'candidate' && !!keptRound && comparers.length > 0;
    let keptEv = null;
    if (canCompare) {
      keptEv = pj(roundDir(dir, keptRound), 'evidence');
      if (!exists(pj(keptEv, 'manifest.json'))) fail(`مفيش أدلة للجولة المحفوظة ${keptRound}.`);
    }
    const packages = {};
    const scoreTasks = [];
    for (const seat of seats) {
      const seatDir = pj(tokenDir, 'seats', seat.id);
      const shotsDir = pj(seatDir, 'shots');
      ensureDir(shotsDir); ensureDir(pj(seatDir, 'out'));
      for (const f of listEvidenceFiles(evDst)) copyFile(pj(evDst, f), pj(shotsDir, f));
      writeJson(pj(shotsDir, 'manifest.json'), copied.manifest);
      writeText(pj(seatDir, 'brief.md'), briefText);
      writeText(pj(seatDir, 'rubric.md'), rubricText);
      if (seat.kind === 'skill') {
        // Measured evidence + project inventory exist ONLY in skill-seat packages.
        ensureDir(pj(seatDir, 'measured'));
        if (inventoryExists) copyFile(pj(dir, 'inventory.json'), pj(seatDir, 'project-inventory.json'));
        copyPatternLibrary(seatDir, { councilDir: dir, config, keys: seat.owns });
      }
      const pkg = { dir: seatDir, output: pj(seatDir, 'out', 'result.json') };
      if (canCompare && seat.kind === 'image' && seat.compare) {
        const cmpDir = pj(seatDir, 'compare');
        ensureDir(pj(cmpDir, 'out'));
        // Independent random A/B order per judge; the key lives only in the main agent's round.json.
        const A = crypto.randomInt(2) === 0 ? 'candidate' : 'kept';
        const B = A === 'candidate' ? 'kept' : 'candidate';
        for (const [letter, which] of [['A', A], ['B', B]]) {
          const sd = which === 'candidate' ? evDst : keptEv;
          const dd = pj(cmpDir, letter, 'shots');
          ensureDir(dd);
          for (const f of listEvidenceFiles(sd)) copyFile(pj(sd, f), pj(dd, f));
          if (exists(pj(sd, 'manifest.json'))) copyFile(pj(sd, 'manifest.json'), pj(dd, 'manifest.json'));
        }
        writeText(pj(cmpDir, 'compare-brief.md'), renderCompareBrief(config));
        writeText(pj(cmpDir, 'rubric.md'), rubricText);
        pkg.compare = { dir: cmpDir, key: { A, B } };
      }
      const taskPath = pj(seatDir, 'task.md');
      writeText(taskPath, seat.kind === 'skill'
        ? renderScoreTask(seat, { config, seatDir })
        : renderSuperImageTask(seat, { config, seatDir, pkg, canCompare }));
      pkg.task = taskPath;
      packages[seat.id] = pkg;
      scoreTasks.push({
        seat: seat.id, kind: seat.kind, label: seat.label,
        task: taskPath, output: pkg.output, packageDir: seatDir,
        model: resolveJudgeModel(config, seat.kind, seat),
        ...(pkg.compare ? { compareIncluded: true } : {}),
      });
    }
    const ov = prepareOverallPackages({ config, tokenDir, evDst, copied, briefText, rubricText, inventoryExists, dir });
    Object.assign(packages, ov.packages);
    const roundMeta = {
      schema: 'oumara-ui-rating/round@1', round, role, mode: 'quick', quickVariant: 'super',
      superQuick: { judges: config.superQuickJudges, skills: config.superQuickSkills.slice(), canCompare },
      createdAt: nowIso(), token, tokenDir, keptRoundAtPrepare: state.keptRound || null,
      evidenceHashes: copied.hashes, fileMap: copied.fileMap,
      packages, seats: [...seats.map((s) => s.id), ...ov.tasks.map((t) => t.seat)],
      comparers: comparers.filter((s) => packages[s.id] && packages[s.id].compare).map((s) => s.id),
      overall: { seats: ov.tasks.map((t) => t.seat), generated: false, feedbackFile: null, tasks: [] },
      measured: {}, gate: gateMetaFrom(rd),
    };
    if (round === '00b') {
      syncMeasuredToSkillSeats(rd, roundMeta, config);
      syncGateToSkillSeats(rd, roundMeta, config);
    }
    writeJson(pj(rd, 'round.json'), roundMeta);
    state.rounds = state.rounds || [];
    if (!state.rounds.find((r) => r.round === round)) {
      state.rounds.push({ round, role, preparedAt: nowIso(), decided: false, kept: false, complete: false });
      state.updatedAt = nowIso();
      writeJson(pj(dir, 'state.json'), state);
    }
    const nSkill = seats.filter((s) => s.kind === 'skill').length;
    const nImage = seats.filter((s) => s.kind === 'image').length;
    console.log(JSON.stringify({
      ok: true, round, role, mode: 'quick', quickVariant: 'super', roundDir: rd, ...prepareExtras,
      superQuickJudges: config.superQuickJudges, superQuickSkills: config.superQuickSkills,
      seats: seats.map((s) => ({ id: s.id, kind: s.kind, label: s.label })),
      scoreTasks, compareTasks: [], compareEmbedded: canCompare && nImage > 0,
      overallSeats: ov.tasks.map((t) => ({ seat: t.seat, model: t.model })),
      overallPending: true,
      callsPerEvaluation: { skill: nSkill, image: nImage, overall: ov.tasks.length, total: nSkill + nImage + ov.tasks.length },
      note: `Super Quick: ${nSkill + nImage} نداء حكم للمؤشرات الـ9 لكل تقييم (${nSkill} مهارات + ${nImage} صور) + ${ov.tasks.length} حكم/حكام للشكل العام. مفيش choice/expand ولا طلبات مهارات منفصلة. الصور بتعمل المقارنة العمياء A/B جوه نفس الطلب${canCompare ? ' في الجولة دي' : ' (مش مطلوبة في جولة الأساس)'}. **بعد ما الحكام العاديين يخلصوا شغّل: council.mjs overall <dir> ${round}** عشان تولّد مهمة حكم الشكل العام (بتاخد أرقام وملاحظات باقي المؤشرات) وبعدها شغّل حكام الشكل العام ثم ingest.`,
    }, null, 2));
    return;
  }

  // ---------------- quick mode: one judge per indicator group (2+ metrics) + independent skill requests ----------------
  if (isQuick(config)) {
    const groups = quickGroupDefs(config);
    const quick = { indicatorsPerJudge: config.indicatorsPerJudge, groups: {} };
    const choiceTasks = [];
    const scoreTasks = [];
    for (const g of groups) {
      const qc = { id: g.suffix, keys: [...g.keys], labelAr: g.labelAr, labelEn: g.labelEn, pool: g.pool, skills: {} };
      if (config.panel === 'skill' || config.panel === 'dual') {
        const pkgDir = pj(tokenDir, 'quick', g.suffix, 'choice');
        copyBasePackage({ pkgDir, briefText, rubricText, evDst, copied, dir, rd, inventoryExists, kind: 'choice', config, keys: g.keys });
        const taskPath = pj(pkgDir, 'task.md');
        writeText(taskPath, renderQuickChoiceTask(g, { pkgDir }));
        qc.choice = { dir: pkgDir, task: taskPath, output: pj(pkgDir, 'out', 'choice.json') };
        choiceTasks.push({ group: g.suffix, criteria: [...g.keys], label: g.labelAr, task: taskPath, output: qc.choice.output, packageDir: pkgDir, model: modelRef(config.judgeModel) });
      }
      if (config.panel === 'image' || config.panel === 'dual') {
        const seat = {
          id: `q-image-${g.suffix}`, kind: 'image', label: `${g.labelAr} — صور`, model: '', maker: '', connector: 'subagent',
          skills: [], owns: [...g.keys], compare: false, notes: '',
        };
        const pkgDir = pj(tokenDir, 'quick', g.suffix, 'image');
        copyBasePackage({ pkgDir, briefText, rubricText, evDst, copied, dir, rd, inventoryExists, kind: 'image', config });
        const taskPath = pj(pkgDir, 'task.md');
        writeText(taskPath, renderScoreTask(seat, { config, seatDir: pkgDir }));
        qc.image = { dir: pkgDir, task: taskPath, output: pj(pkgDir, 'out', 'result.json'), seat };
        scoreTasks.push({ seat: seat.id, group: g.suffix, criteria: [...g.keys], kind: 'image', task: taskPath, output: qc.image.output, packageDir: pkgDir, model: resolveJudgeModel(config, 'image', null) });
      }
      quick.groups[g.suffix] = qc;
    }
    const ov = prepareOverallPackages({ config, tokenDir, evDst, copied, briefText, rubricText, inventoryExists, dir });
    const roundMeta = {
      schema: 'oumara-ui-rating/round@1', round, role, mode: 'quick', indicatorsPerJudge: config.indicatorsPerJudge, createdAt: nowIso(),
      token, tokenDir, keptRoundAtPrepare: state.keptRound || null,
      evidenceHashes: copied.hashes, fileMap: copied.fileMap,
      packages: { ...ov.packages }, seats: [...quickSeatMeta(config).map((s) => s.id), ...ov.tasks.map((t) => t.seat)], comparers: [], measured: {},
      overall: { seats: ov.tasks.map((t) => t.seat), generated: false, feedbackFile: null, tasks: [] },
      gate: gateMetaFrom(rd),
      quick,
    };
    syncQuickMeasuredMeta(rd, roundMeta);
    if (round === '00b') {
      syncMeasuredToSkillSeats(rd, roundMeta, config);
      syncGateToSkillSeats(rd, roundMeta, config);
    }
    writeJson(pj(rd, 'round.json'), roundMeta);

    state.rounds = state.rounds || [];
    if (!state.rounds.find((r) => r.round === round)) {
      state.rounds.push({ round, role, preparedAt: nowIso(), decided: false, kept: false, complete: false });
      state.updatedAt = nowIso();
      writeJson(pj(dir, 'state.json'), state);
    }

    const overallTail = `بعد ما كل الحكام العاديين يخلصوا شغّل: council.mjs overall <dir> ${round} عشان تولّد مهمة حكم/حكام الشكل العام (بتاخد أرقام وملاحظات المؤشرات الـ9) وبعدها شغّلهم ثم ingest.`;
    const note = choiceTasks.length
      ? `الوضع السريع (${config.indicatorsPerJudge} مؤشرات لكل حاكم على الـ9 مؤشرات): فيه حكام اختيار لمجموعات المؤشرات (choiceTasks) — كل حاكم مجموعة مستقل يجيب مرة واحدة في الجولة: مهارة واحدة ولا أكتر. بعد ما يخلصوا شغّل expand لتوليد طلبات المهارات المستقلة (skillTasks)، وبعدها شغّل طلبات الصور (scoreTasks) إن وُجدت. ${overallTail}`
      : `الوضع السريع (لجنة صور، ${config.indicatorsPerJudge} مؤشرات لكل حاكم على الـ9 مؤشرات): لكل مجموعة مؤشرات حاكم صور مستقل (scoreTasks). ${overallTail}`;
    console.log(JSON.stringify({
      ok: true, round, role, mode: 'quick', indicatorsPerJudge: config.indicatorsPerJudge, roundDir: rd, ...prepareExtras,
      groups: groups.map((g) => ({ id: g.suffix, criteria: g.keys, label: g.labelAr, pool: g.pool })),
      choiceTasks, scoreTasks, compareTasks: [],
      overallSeats: ov.tasks.map((t) => ({ seat: t.seat, model: t.model })), overallPending: true, note,
    }, null, 2));
    return;
  }

  const seats = regularPanelSeats(config);
  const comparers = seats.filter((s) => s.kind === 'image' && s.compare);
  const keptRound = state.keptRound || null;
  const canCompare = role === 'candidate' && !!keptRound && comparers.length > 0;
  let keptEv = null;
  if (canCompare) {
    keptEv = pj(roundDir(dir, keptRound), 'evidence');
    if (!exists(pj(keptEv, 'manifest.json'))) fail(`مفيش أدلة للجولة المحفوظة ${keptRound}.`);
  }

  const packages = {};
  const scoreTasks = [];
  const compareTasks = [];
  for (const seat of seats) {
    const seatDir = pj(tokenDir, 'seats', seat.id);
    const shotsDir = pj(seatDir, 'shots');
    ensureDir(shotsDir); ensureDir(pj(seatDir, 'out'));
    for (const f of listEvidenceFiles(evDst)) copyFile(pj(evDst, f), pj(shotsDir, f));
    writeJson(pj(shotsDir, 'manifest.json'), copied.manifest);
    writeText(pj(seatDir, 'brief.md'), briefText);
    writeText(pj(seatDir, 'rubric.md'), rubricText);
    if (seat.kind === 'skill') {
      // Measured evidence + project inventory exist ONLY in skill-seat packages.
      ensureDir(pj(seatDir, 'measured'));
      if (inventoryExists) copyFile(pj(dir, 'inventory.json'), pj(seatDir, 'project-inventory.json'));
      copyPatternLibrary(seatDir, { councilDir: dir, config, keys: seat.owns });
    }
    const taskPath = pj(seatDir, 'task.md');
    writeText(taskPath, renderScoreTask(seat, { config, seatDir }));
    const pkg = { dir: seatDir, task: taskPath, output: pj(seatDir, 'out', 'result.json') };

    if (canCompare && seat.kind === 'image' && seat.compare) {
      const cmpDir = pj(seatDir, 'compare');
      ensureDir(pj(cmpDir, 'out'));
      // Independent random A/B order per seat; the key lives only in the main agent's round.json.
      const A = crypto.randomInt(2) === 0 ? 'candidate' : 'kept';
      const B = A === 'candidate' ? 'kept' : 'candidate';
      for (const [letter, which] of [['A', A], ['B', B]]) {
        const sd = which === 'candidate' ? evDst : keptEv;
        const dd = pj(cmpDir, letter, 'shots');
        ensureDir(dd);
        for (const f of listEvidenceFiles(sd)) copyFile(pj(sd, f), pj(dd, f));
      }
      writeText(pj(cmpDir, 'compare-brief.md'), renderCompareBrief(config));
      writeText(pj(cmpDir, 'rubric.md'), rubricText);
      const cmpTask = pj(cmpDir, 'task.md');
      writeText(cmpTask, renderCompareTask(seat, { config, cmpDir }));
      pkg.compare = { dir: cmpDir, task: cmpTask, output: pj(cmpDir, 'out', 'result.json'), key: { A, B } };
      compareTasks.push({ seat: seat.id, task: cmpTask, output: pkg.compare.output, key: { A, B }, model: resolveJudgeModel(config, 'image', seat) });
    }

    packages[seat.id] = pkg;
    scoreTasks.push({ seat: seat.id, kind: seat.kind, task: taskPath, output: pkg.output, packageDir: seatDir, model: resolveJudgeModel(config, seat.kind, seat) });
  }

  const ov = prepareOverallPackages({ config, tokenDir, evDst, copied, briefText, rubricText, inventoryExists, dir });
  Object.assign(packages, ov.packages);
  const roundMeta = {
    schema: 'oumara-ui-rating/round@1', round, role, createdAt: nowIso(),
    token, tokenDir, keptRoundAtPrepare: state.keptRound || null,
    evidenceHashes: copied.hashes,
    fileMap: copied.fileMap,
    packages,
    seats: [...seats.map((s) => s.id), ...ov.tasks.map((t) => t.seat)],
    comparers: compareTasks.map((t) => t.seat),
    overall: { seats: ov.tasks.map((t) => t.seat), generated: false, feedbackFile: null, tasks: [] },
    measured: {},
    gate: gateMetaFrom(rd),
  };
  writeJson(pj(rd, 'round.json'), roundMeta);
  if (round === '00b') {
    syncMeasuredToSkillSeats(rd, roundMeta, config);
    syncGateToSkillSeats(rd, roundMeta, config);
    writeJson(pj(rd, 'round.json'), roundMeta);
  }

  // update state tracking (add round entry if missing)
  state.rounds = state.rounds || [];
  if (!state.rounds.find((r) => r.round === round)) {
    state.rounds.push({ round, role, preparedAt: nowIso(), decided: false, kept: false, complete: false });
    state.updatedAt = nowIso();
    writeJson(pj(dir, 'state.json'), state);
  }

  console.log(JSON.stringify({
    ok: true, round, role, roundDir: rd, ...prepareExtras,
    scoreTasks,
    compareTasks,
    overallSeats: ov.tasks.map((t) => ({ seat: t.seat, model: t.model })),
    overallPending: true,
    note: `لكل حاكم حزمة مستقلة في judging/<token>/seats/<seat>/ فيها task.md و out/result.json — ابعت للحاكم حزمته هو بس (subagent جديد لكل حاكم). ممنوع حد يشوف حزمة حاكم تاني. **بعد ما الحكام العاديين يخلصوا شغّل: council.mjs overall <dir> ${round}** عشان تولّد مهمة حكم/حكام الشكل العام (بتاخد أرقام وملاحظات المؤشرات الـ9) وبعدها شغّلهم ثم ingest.`,
  }, null, 2));
}

// ---------------------------------------------------------------------------
// expand (quick mode): turn each indicator judge's skill choice into isolated per-skill requests
// ---------------------------------------------------------------------------
function cmdExpand(pos) {
  const dir = path.resolve(pos[1] || '');
  const round = pos[2];
  if (!pos[1] || !validRoundId(round)) fail('استخدم: council.mjs expand <councilDir> <round>');
  const { config } = loadCouncil(dir);
  if (isSuperQuick(config)) fail('Super Quick مش محتاج expand — الحكام الشاملة بتتولد في prepare مباشرة.');
  if (!isQuick(config)) fail('expand للوضع السريع بس (mode: "quick").');
  const rd = roundDir(dir, round);
  const metaPath = pj(rd, 'round.json');
  if (!exists(metaPath)) fail(`الجولة ${round} مش متجهزة. شغّل prepare الأول.`);
  const meta = readJsonLoose(metaPath);
  if (!meta.quick || !meta.quick.groups) fail('الجولة دي مش متجهزة في الوضع السريع.');
  const tokenDir = meta.tokenDir && exists(meta.tokenDir) ? meta.tokenDir : pj(dir, 'judging', meta.token);
  const evDst = pj(rd, 'evidence');
  const briefText = renderBrief(config);
  const rubricText = readRef('rubric.md');
  const inventoryExists = exists(pj(dir, 'inventory.json'));
  const copied = { manifest: readJsonLoose(pj(evDst, 'manifest.json')) };
  const skillTasks = [], pendingChoices = [];
  let generated = 0;
  for (const g of quickGroupDefs(config)) {
    const qc = meta.quick.groups[g.suffix];
    if (!qc || !qc.choice) continue;
    if (!exists(qc.choice.output)) {
      pendingChoices.push({ group: g.suffix, criteria: [...g.keys], label: g.labelAr, reason: 'اختيار المهارات لسه ما وصلش' });
      continue;
    }
    let parsed;
    try { parsed = readJsonLoose(qc.choice.output); } catch (e) {
      pendingChoices.push({ group: g.suffix, criteria: [...g.keys], label: g.labelAr, reason: e.message });
      continue;
    }
    const v = validateChoiceResult(parsed, g, qc.pool || []);
    if (!v.ok) {
      pendingChoices.push({ group: g.suffix, criteria: [...g.keys], label: g.labelAr, reason: v.errors.join(' | ') });
      continue;
    }
    qc.chosen = v.value.skills;
    qc.chosenReason = v.value.reason || '';
    for (const skill of qc.chosen) {
      const safeSkill = skill.replace(/[^a-zA-Z0-9._-]+/g, '_');
      const existing = qc.skills[skill];
      const pkgDir = existing && existing.dir ? existing.dir : pj(tokenDir, 'quick', g.suffix, 'skills', safeSkill);
      copyBasePackage({ pkgDir, briefText, rubricText, evDst, copied, dir, rd, inventoryExists, kind: 'skill', config, keys: g.keys });
      const taskPath = pj(pkgDir, 'task.md');
      writeText(taskPath, renderQuickSkillTask(g, skill, { pkgDir, config }));
      const pkg = {
        dir: pkgDir, task: taskPath, skill,
        output: existing && existing.output ? existing.output : pj(pkgDir, 'out', 'result.json'),
      };
      if (!existing) generated++;
      qc.skills[skill] = pkg;
    }
    qc.expanded = true;
    for (const skill of qc.chosen) {
      const pkg = qc.skills[skill];
      skillTasks.push({
        group: g.suffix, criteria: [...g.keys], criterionLabel: g.labelAr,
        skill, task: pkg.task, output: pkg.output, packageDir: pkg.dir, model: modelRef(config.judgeModel),
      });
    }
  }
  writeJson(metaPath, meta);
  console.log(JSON.stringify({
    ok: true, round, mode: 'quick', indicatorsPerJudge: meta.quick.indicatorsPerJudge || config.indicatorsPerJudge, generated, skillTasks, pendingChoices,
    note: pendingChoices.length
      ? 'فيه اختيارات لسه ناقصة/غير صالحة — كمّلها وشغّل expand تاني. ممنوع تشغّل طلبات مهارات لمجموعة اختيارها مش جاهز.'
      : 'طلبات المهارات المستقلة جاهزة: كل (مجموعة مؤشرات × مهارة) حزمة معزولة — ابعت لكل واحدة طلب/جلسة مستقلة، وبعدها ingest.',
  }, null, 2));
}

// ---------------------------------------------------------------------------
// ingest
// ---------------------------------------------------------------------------
function aggregateSkillUnit(group, chosen, vals) {
  const criteriaOut = {};
  const allMerged = [];
  for (const key of group.keys) {
    const bySkill = chosen.map((sk) => {
      const r = vals[sk];
      return {
        skill: sk, score: r.scores[key].score, note: r.scores[key].note, suggestion: r.scores[key].suggestion,
        evidence: r.scores[key].evidence, confidence: r.scores[key].confidence,
      };
    });
    const mean = round2(avg(bySkill.map((x) => x.score)));
    const merged = mergeSuggestions(bySkill.map((x) => ({ skill: x.skill, text: x.suggestion })));
    const evidence = [...new Set(bySkill.flatMap((x) => x.evidence))].slice(0, 20);
    const highCount = bySkill.filter((x) => x.confidence === 'high').length;
    const confidence = highCount === bySkill.length ? 'high' : highCount >= bySkill.length / 2 ? 'medium' : 'low';
    criteriaOut[key] = {
      score: mean,
      note: `متوسط ${bySkill.length} مهارة مستقلة (${chosen.join('، ')}).`,
      suggestion: merged.map((m) => m.text).join(' • '),
      evidence,
      confidence,
      bySkill,
      mergedSuggestions: merged,
    };
    for (const m of merged) allMerged.push({ ...m, criterion: key });
  }
  const blockers = [];
  const gaps = [];
  const patternGaps = [];
  for (const sk of chosen) {
    const r = vals[sk];
    for (const b of r.blockers || []) if (group.keys.includes(b.criterion)) blockers.push({ criterion: b.criterion, title: b.title, where: b.where || '', why: b.why });
    for (const g of r.gaps || []) gaps.push(`${sk}: ${g}`);
    for (const pg of r.patternGaps || []) patternGaps.push({ ...pg, sourceSeat: `q-skill-${group.suffix}` });
  }
  const seenFix = new Set();
  const topFixes = [];
  for (const m of allMerged) {
    const n = normAr(m.text);
    if (seenFix.has(n)) continue;
    seenFix.add(n);
    topFixes.push(m.text);
    if (topFixes.length >= 3) break;
  }
  const overall = round2(avg(group.keys.map((k) => criteriaOut[k].score)));
  const impCommands = [...new Set(chosen.flatMap((sk) => (vals[sk].impeccable && vals[sk].impeccable.commands) || []))];
  const impFindings = [...new Set(chosen.flatMap((sk) => (vals[sk].impeccable && vals[sk].impeccable.findings) || []))];
  const impVersions = [...new Set(chosen.map((sk) => vals[sk].impeccable && vals[sk].impeccable.version).filter(Boolean))];
  return {
    schema: SCORE_SCHEMA, seat: `q-skill-${group.suffix}`,
    verdict: `حكم مستقل لمؤشرات (${group.labelAr}) من ${chosen.length} مهارة: متوسط ${overall.toFixed(2)}.`,
    scores: criteriaOut,
    topFixes, blockers, gaps, chosenSkills: chosen,
    ...(patternGaps.length ? { patternGaps } : {}),
    impeccable: {
      skill: 'impeccable', version: impVersions.join(', ') || '',
      commands: impCommands, findings: impFindings,
      gateReviewed: chosen.every((sk) => vals[sk].impeccable && vals[sk].impeccable.gateReviewed === true),
    },
  };
}

function ingestQuickRound({ dir, round, config, state, rd, meta }) {
  const quick = meta.quick;
  const unitSeats = [];
  const seatResults = {}, seatErrors = {};
  ensureDir(pj(rd, 'judges'));
  for (const g of quickGroupDefs(config)) {
    const qc = quick.groups && quick.groups[g.suffix];
    if (!qc) continue;
    if (qc.choice) {
      const seat = { id: `q-skill-${g.suffix}`, kind: 'skill', label: `${g.labelAr} — مهارات`, labelEn: `${g.labelEn} — Skills`, model: '', maker: '', connector: 'subagent', skills: qc.pool || g.pool, owns: [...g.keys], compare: false };
      unitSeats.push(seat);
      let choiceErr = null;
      if (!exists(qc.choice.output)) choiceErr = 'اختيار المهارات لسه ما وصلش';
      else {
        try {
          const v = validateChoiceResult(readJsonLoose(qc.choice.output), g, qc.pool || []);
          if (!v.ok) choiceErr = v.errors.join(' | ');
          else qc.chosen = v.value.skills;
        } catch (e) { choiceErr = e.message; }
      }
      if (!choiceErr && (!qc.chosen || !qc.chosen.length)) choiceErr = 'الاختيار لسه ما اتفردش — شغّل expand';
      if (choiceErr) { seatErrors[seat.id] = choiceErr; continue; }
      const notExpanded = qc.chosen.filter((sk) => !qc.skills || !qc.skills[sk]);
      if (notExpanded.length) { seatErrors[seat.id] = `طلبات المهارات لسه ما اتولدتش (${notExpanded.join('، ')}) — شغّل expand`; continue; }
      const vals = {}, errs = [];
      for (const sk of qc.chosen) {
        const outPath = qc.skills[sk].output;
        if (!exists(outPath)) { errs.push(`${sk}: لسه ما ردّش`); continue; }
        try {
          const v = validateQuickSkillResult(readJsonLoose(outPath), g, sk);
          if (!v.ok) errs.push(`${sk}: ${v.errors.join(' | ')}`);
          else vals[sk] = v.value;
        } catch (e) { errs.push(`${sk}: ${e.message}`); }
      }
      if (errs.length) { seatErrors[seat.id] = errs.join(' ؛ '); continue; }
      const unit = aggregateSkillUnit(g, qc.chosen, vals);
      seatResults[seat.id] = unit;
      writeJson(pj(rd, 'judges', `${seat.id}.json`), unit);
    }
    if (qc.image) {
      const seat = qc.image.seat;
      unitSeats.push(seat);
      const outPath = qc.image.output;
      if (!exists(outPath)) { seatErrors[seat.id] = 'لم يصل رد (الملف مش موجود)'; continue; }
      let parsed;
      try { parsed = readJsonLoose(outPath); } catch (e) { seatErrors[seat.id] = e.message; continue; }
      const v = validateScoreResult(parsed, seat);
      if (!v.ok) { seatErrors[seat.id] = v.errors.join(' | '); continue; }
      seatResults[seat.id] = v.value;
      writeJson(pj(rd, 'judges', `${seat.id}.json`), v.value);
    }
  }
  for (const seat of overallSeats(config)) {
    unitSeats.push(seat);
    const pkg = meta.packages && meta.packages[seat.id];
    if (!meta.overall || !meta.overall.tasks || !meta.overall.tasks.length) {
      seatErrors[seat.id] = `شغّل council.mjs overall <dir> ${round} الأول عشان تولّد مهمة حكم الشكل العام`;
      continue;
    }
    const outPath = pkg ? pkg.output : null;
    if (!outPath || !exists(outPath)) { seatErrors[seat.id] = 'لم يصل رد (الملف مش موجود)'; continue; }
    let parsed;
    try { parsed = readJsonLoose(outPath); } catch (e) { seatErrors[seat.id] = e.message; continue; }
    const v = validateScoreResult(parsed, seat);
    if (!v.ok) { seatErrors[seat.id] = v.errors.join(' | '); continue; }
    seatResults[seat.id] = v.value;
    writeJson(pj(rd, 'judges', `${seat.id}.json`), v.value);
  }
  const summary = buildSummary({ config, round, role: meta.role, seatResults, seatErrors, compare: null, unitsOverride: unitSeats });
  const measuredDir = pj(rd, 'measured');
  if (exists(measuredDir)) {
    const mm = {};
    for (const f of fs.readdirSync(measuredDir).filter((x) => x.endsWith('.json'))) {
      try {
        const env = readJsonLoose(pj(measuredDir, f));
        mm[env.kind || f.replace(/\.json$/, '')] = { source: env.source || '', summary: env.summary || '', attachedAt: env.attachedAt || '' };
      } catch { /* ignore */ }
    }
    if (Object.keys(mm).length) summary.measured = mm;
  }
  writeJson(pj(rd, 'summary.json'), summary);

  state.rounds = state.rounds || [];
  let entry = state.rounds.find((r) => r.round === round);
  if (!entry) { entry = { round, role: meta.role, preparedAt: meta.createdAt }; state.rounds.push(entry); }
  entry.complete = summary.complete;
  entry.headline = summary.headline;
  entry.pending = summary.pending.map((p) => p.seat);
  state.updatedAt = nowIso();
  writeJson(pj(dir, 'state.json'), state);

  console.log(JSON.stringify({
    ok: true, round, mode: 'quick', complete: summary.complete,
    headline: summary.headline, panels: summary.panels,
    pending: summary.pending,
    blockers: summary.blockers.length, gaps: summary.gaps.length,
    next: summary.complete ? 'شغّل diff/decide (أو noise لو ده baseline)' : 'لسه فيه نتائج ناقصة — كمّل الاختيارات/expand/طلبات المهارات واعمل ingest تاني',
  }, null, 2));
}

function ingestSuperQuickRound({ dir, round, config, state, rd, meta }) {
  const seats = activeSeats(config);
  const seatResults = {}, seatErrors = {}, compareRaw = {}, compareKeys = {};
  const withCmp = [];
  ensureDir(pj(rd, 'judges'));
  for (const seat of seats) {
    const pkg = meta.packages && meta.packages[seat.id];
    if (!pkg) { seatErrors[seat.id] = 'الحزمة مش موجودة في round.json'; continue; }
    if (!exists(pkg.output)) { seatErrors[seat.id] = 'لم يصل رد (الملف مش موجود)'; continue; }
    let parsed;
    try { parsed = readJsonLoose(pkg.output); } catch (e) { seatErrors[seat.id] = e.message; continue; }
    const needsCompare = !!(pkg.compare && seat.kind === 'image');
    const v = seat.kind === 'image'
      ? validateSuperImageResult(parsed, seat, needsCompare)
      : validateScoreResult(parsed, seat);
    if (!v.ok) { seatErrors[seat.id] = v.errors.join(' | '); continue; }
    seatResults[seat.id] = v.value;
    writeJson(pj(rd, 'judges', `${seat.id}.json`), v.value);
    if (needsCompare) {
      withCmp.push(seat);
      compareRaw[seat.id] = v.compare;
      compareKeys[seat.id] = pkg.compare.key;
    }
  }
  let compare = null;
  if (withCmp.length) {
    ensureDir(pj(rd, 'compare'));
    compare = buildCompare(config, withCmp, compareRaw, compareKeys);
    if (compare.complete) {
      for (const seat of withCmp) {
        const raw = compareRaw[seat.id];
        writeJson(pj(rd, 'compare', `${seat.id}.json`), {
          seat: seat.id, pick: raw.pick, resolved: compare.bySeat[seat.id].resolved,
          confidence: raw.confidence, reason: raw.reason, perCriterion: raw.perCriterion || null,
        });
      }
    }
  }
  const summary = buildSummary({ config, round, role: meta.role, seatResults, seatErrors, compare });
  const measuredDir = pj(rd, 'measured');
  if (exists(measuredDir)) {
    const mm = {};
    for (const f of fs.readdirSync(measuredDir).filter((x) => x.endsWith('.json'))) {
      try {
        const env = readJsonLoose(pj(measuredDir, f));
        mm[env.kind || f.replace(/\.json$/, '')] = { source: env.source || '', summary: env.summary || '', attachedAt: env.attachedAt || '' };
      } catch { /* ignore */ }
    }
    if (Object.keys(mm).length) summary.measured = mm;
  }
  writeJson(pj(rd, 'summary.json'), summary);

  state.rounds = state.rounds || [];
  let entry = state.rounds.find((r) => r.round === round);
  if (!entry) { entry = { round, role: meta.role, preparedAt: meta.createdAt }; state.rounds.push(entry); }
  entry.complete = summary.complete;
  entry.headline = summary.headline;
  entry.pending = summary.pending.map((p) => p.seat);
  state.updatedAt = nowIso();
  writeJson(pj(dir, 'state.json'), state);

  console.log(JSON.stringify({
    ok: true, round, mode: 'quick', quickVariant: 'super', complete: summary.complete,
    headline: summary.headline, panels: summary.panels,
    pending: summary.pending,
    blockers: summary.blockers.length, gaps: summary.gaps.length,
    compare: summary.compare ? { complete: summary.compare.complete, votesCandidate: summary.compare.votesCandidate, votesKept: summary.compare.votesKept, ties: summary.compare.ties, majorityCandidate: summary.compare.majorityCandidate, total: summary.compare.total } : null,
    next: summary.complete ? 'شغّل diff/decide (أو noise لو ده baseline)' : 'لسه فيه حكام Super Quick ناقصة/غير صالحة — كمّلهم بس واعمل ingest تاني',
  }, null, 2));
}

// Validate the regular judges' outputs for a round without ingesting, so the Overall Look
// judge(s) can be given the same-round numbers + notes of the other 9 indicators.
function regularItemsForOverall({ config, rd, meta }) {
  const items = [];
  const errors = [];
  if (isSuperQuick(config)) {
    for (const seat of superQuickSeats(config)) {
      const pkg = meta.packages && meta.packages[seat.id];
      const out = pkg ? pkg.output : null;
      if (!out || !exists(out)) { errors.push(`${seat.id}: لسه ما ردّش`); continue; }
      let parsed;
      try { parsed = readJsonLoose(out); } catch (e) { errors.push(`${seat.id}: ${e.message}`); continue; }
      const needsCompare = !!(pkg.compare && seat.kind === 'image');
      const v = seat.kind === 'image' ? validateSuperImageResult(parsed, seat, needsCompare) : validateScoreResult(parsed, seat);
      if (!v.ok) { errors.push(`${seat.id}: ${v.errors.join(' | ')}`); continue; }
      items.push({ seatId: seat.id, kind: seat.kind, label: seat.label, owns: [...seat.owns], result: v.value });
    }
    return { items, errors };
  }
  if (isQuick(config)) {
    for (const g of quickGroupDefs(config)) {
      const qc = meta.quick && meta.quick.groups && meta.quick.groups[g.suffix];
      if (!qc) { errors.push(`مجموعة ${g.suffix}: مش موجودة في round.json`); continue; }
      if (qc.choice) {
        let choiceErr = null, chosen = [];
        if (!exists(qc.choice.output)) choiceErr = 'اختيار المهارات لسه ما وصلش';
        else {
          try {
            const v = validateChoiceResult(readJsonLoose(qc.choice.output), g, qc.pool || []);
            if (!v.ok) choiceErr = v.errors.join(' | '); else chosen = v.value.skills;
          } catch (e) { choiceErr = e.message; }
        }
        if (!choiceErr) {
          const missing = chosen.filter((sk) => !qc.skills || !qc.skills[sk]);
          if (!qc.chosen || !qc.chosen.length) choiceErr = 'الاختيار لسه ما اتفردش — شغّل expand';
          else if (missing.length) choiceErr = `طلبات المهارات لسه ما اتولدتش (${missing.join('، ')}) — شغّل expand`;
        }
        if (choiceErr) errors.push(`q-skill-${g.suffix}: ${choiceErr}`);
        else {
          for (const sk of chosen) {
            const pkg = qc.skills[sk];
            const p = pkg && pkg.output;
            if (!p || !exists(p)) { errors.push(`q-skill-${g.suffix}/${sk}: لسه ما ردّش`); continue; }
            try {
              const v = validateQuickSkillResult(readJsonLoose(p), g, sk);
              if (!v.ok) errors.push(`q-skill-${g.suffix}/${sk}: ${v.errors.join(' | ')}`);
              else items.push({ seatId: `q-skill-${g.suffix}/${sk}`, kind: 'skill', label: `${g.labelAr} — ${sk}`, owns: [...g.keys], result: v.value });
            } catch (e) { errors.push(`q-skill-${g.suffix}/${sk}: ${e.message}`); }
          }
        }
      }
      if (qc.image) {
        const seat = qc.image.seat;
        const p = qc.image.output;
        if (!p || !exists(p)) errors.push(`${seat.id}: لسه ما ردّش`);
        else {
          try {
            const v = validateScoreResult(readJsonLoose(p), seat);
            if (!v.ok) errors.push(`${seat.id}: ${v.errors.join(' | ')}`);
            else items.push({ seatId: seat.id, kind: 'image', label: seat.label, owns: [...seat.owns], result: v.value });
          } catch (e) { errors.push(`${seat.id}: ${e.message}`); }
        }
      }
    }
    return { items, errors };
  }
  for (const seat of configuredActiveSeats(config)) {
    const pkg = meta.packages && meta.packages[seat.id];
    const out = pkg ? pkg.output : null;
    if (!out || !exists(out)) { errors.push(`${seat.id}: لسه ما ردّش`); continue; }
    try {
      const v = validateScoreResult(readJsonLoose(out), seat);
      if (!v.ok) errors.push(`${seat.id}: ${v.errors.join(' | ')}`);
      else items.push({ seatId: seat.id, kind: seat.kind, label: seat.label, owns: [...seat.owns], result: v.value });
    } catch (e) { errors.push(`${seat.id}: ${e.message}`); }
  }
  return { items, errors };
}

function buildOverallFeedbackMarkdown({ config, round, items }) {
  const crit = {};
  for (const key of PANEL_CRITERIA_KEYS) crit[key] = { key, name: CRITERIA_BY_KEY[key].ar, values: [], skillValues: [], imageValues: [], notes: [], notesSeen: new Set(), suggestions: [], suggMap: new Map(), blockers: [] };
  const gaps = new Map();
  const topFixes = new Map();
  for (const it of items) {
    for (const fx of it.result.topFixes || []) { const s = String(fx || '').trim(); const nk = normAr(s); if (s && nk && !topFixes.has(nk)) topFixes.set(nk, s); }
    for (const g of it.result.gaps || []) { const s = String(g || '').trim(); if (s) gaps.set(`${it.seatId}::${normAr(s)}`, `${it.label}: ${s}`); }
    for (const b of it.result.blockers || []) {
      const cd = crit[b.criterion];
      if (cd) cd.blockers.push({ title: b.title || '', where: b.where || '', why: b.why || '' });
    }
    for (const key of it.owns) {
      const entry = it.result.scores && it.result.scores[key];
      const cd = crit[key];
      if (!entry || !cd) continue;
      cd.values.push(entry.score);
      if (it.kind === 'skill') cd.skillValues.push(entry.score);
      if (it.kind === 'image') cd.imageValues.push(entry.score);
      const note = String(entry.note || '').trim();
      const sug = String(entry.suggestion || '').trim();
      const ev = Array.isArray(entry.evidence) ? entry.evidence.map((x) => String(x).trim()).filter(Boolean) : [];
      if (note) {
        const nk = normAr(note);
        if (!cd.notesSeen.has(nk)) { cd.notesSeen.add(nk); cd.notes.push({ text: note, score: entry.score, confidence: entry.confidence || '', evidence: ev }); }
      }
      if (sug) {
        const sk = normAr(sug);
        if (sk) {
          if (cd.suggMap.has(sk)) { const s = cd.suggMap.get(sk); s.count++; s.evidence = [...new Set([...s.evidence, ...ev])]; }
          else cd.suggMap.set(sk, { text: sug, count: 1, evidence: [...new Set(ev)] });
        }
      }
    }
  }
  const R = (x) => roundFor(config, x);
  const rows = PANEL_CRITERIA_KEYS.map((k) => crit[k]);
  const allMeans = rows.filter((c) => c.values.length).map((c) => R(avg(c.values)));
  const L = [];
  L.push(`# أرقام وملاحظات المؤشرات التانية — جولة ${round} (الـ9 مؤشرات بدون الشكل العام)`);
  L.push('');
  L.push('> دي نتائج الحكام التانيين في نفس الجولة (أرقام + ملاحظات + اقتراحات + blockers/gaps، من غير أسماء حكام). استخدمها كمدخل يساعدك تلاقي أماكن المشاكل، لكن **لازم تشوف الدليل بنفسك** (صور/كود/تطبيق) ومش تنقل الملاحظات كما هي. متخصمش نفس العيب مرتين: العيب المحدود في عنصره الأقرب، والشكل العام يخصم على النمط السيستمي/التماسك الكلي.');
  L.push('');
  L.push(`- **متوسط المؤشرات الـ9:** ${allMeans.length ? R(avg(allMeans)) : '—'} / 10`);
  L.push(`- **المؤشرات مرتبة من الأضعف للأقوى:** ${rows.slice().sort((a, b) => (a.values.length ? R(avg(a.values)) : 99) - (b.values.length ? R(avg(b.values)) : 99)).map((c) => `\`${c.key}\` ${c.values.length ? R(avg(c.values)) : '—'}`).join(' → ')}`);
  L.push('');
  const sorted = rows.slice().sort((a, b) => (a.values.length ? R(avg(a.values)) : 99) - (b.values.length ? R(avg(b.values)) : 99));
  for (const c of sorted) {
    const mean = c.values.length ? R(avg(c.values)) : null;
    L.push(`## \`${c.key}\` — ${c.name} | المتوسط: ${mean === null ? '—' : mean}/10`);
    if (c.skillValues.length && c.imageValues.length) {
      L.push(`- لجنة المهارات: ${R(avg(c.skillValues))} / 10 | لجنة الصور: ${R(avg(c.imageValues))} / 10`);
    }
    if (c.blockers.length) {
      L.push('**Blockers:**');
      for (const b of c.blockers) L.push(`- ${b.title}${b.where ? ` — where: \`${b.where}\`` : ''} — ${b.why}`);
    }
    L.push(`**ملاحظات الحكام [${c.notes.length}]:**`);
    for (const n of c.notes) {
      const meta = [];
      if (n.score !== undefined && n.score !== null) meta.push(`درجة ${n.score}`);
      if (n.confidence) meta.push(`ثقة ${n.confidence}`);
      if (n.evidence.length) meta.push(`أدلة: ${n.evidence.map((e) => '`' + e + '`').join('، ')}`);
      L.push(`- ${n.text}${meta.length ? ` — _(${meta.join(' · ')})_` : ''}`);
    }
    if (!c.notes.length) L.push('- —');
    const suggestions = [...c.suggMap.values()].sort((a, b) => b.count - a.count || b.text.length - a.text.length);
    L.push(`**الاقتراحات [${suggestions.length}]:**`);
    for (const s of suggestions) L.push(`- ${s.text}${s.count > 1 ? ` — _تكرر من ${s.count} مصادر_` : ''}${s.evidence.length ? ` — أدلة: ${s.evidence.map((e) => '`' + e + '`').join('، ')}` : ''}`);
    if (!suggestions.length) L.push('- —');
    L.push('');
  }
  if (topFixes.size) {
    L.push('## أهم الإصلاحات المجمعة من الحكام');
    for (const fx of topFixes.values()) L.push(`- ${fx}`);
    L.push('');
  }
  if (gaps.size) {
    L.push('## فجوات الأدلة (gaps)');
    for (const g of gaps.values()) L.push(`- ${g}`);
    L.push('');
  }
  return { markdown: L.join('\n') + '\n', stats: { criteria: rows.length, notes: rows.reduce((n, c) => n + c.notes.length, 0), suggestions: rows.reduce((n, c) => n + c.suggMap.size, 0), blockers: rows.reduce((n, c) => n + c.blockers.length, 0), gaps: gaps.size } };
}

function cmdOverall(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  const round = pos[2];
  if (!pos[1] || !validRoundId(round)) fail('استخدم: council.mjs overall <councilDir> <round>  (بعد ما الحكام العاديين يخلصوا وقبل ingest النهائي)');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  ensureImpeccableForSkillPanel(config);
  const rd = roundDir(dir, round);
  const metaPath = pj(rd, 'round.json');
  if (!exists(metaPath)) fail(`الجولة ${round} مش متجهزة. شغّل prepare الأول.`);
  const meta = readJsonLoose(metaPath);
  const { items, errors } = regularItemsForOverall({ config, rd, meta });
  if (errors.length) fail(`نتائج المؤشرات التانية لسه ناقصة/غير صالحة لحكم الشكل العام:\n- ${errors.join('\n- ')}`);
  if (!items.length) fail('مفيش نتائج مؤشرات تانية متاحة.');
  const { markdown, stats } = buildOverallFeedbackMarkdown({ config, round, items });
  const feedbackFile = pj(rd, 'overall-feedback.md');
  writeText(feedbackFile, markdown);
  const overallTasks = [];
  for (const seat of overallSeats(config)) {
    const pkg = meta.packages && meta.packages[seat.id];
    if (!pkg || !pkg.dir || !exists(pkg.dir)) fail(`حزمة حكم الشكل العام ${seat.id} مش موجودة في round.json — أعد prepare --force.`);
    ensureDir(pj(pkg.dir, 'out'));
    ensureDir(pj(pkg.dir, 'measured'));
    writeText(pj(pkg.dir, 'other-indicators.md'), markdown);
    const taskPath = pj(pkg.dir, 'task.md');
    writeText(taskPath, renderOverallTask(seat, { pkgDir: pkg.dir, config, otherFeedback: markdown, gatePath: pj(pkg.dir, 'impeccable', 'gate.json'), critiquePath: pj(pkg.dir, 'impeccable', 'critique.md') }));
    pkg.task = taskPath;
    pkg.generatedAt = nowIso();
    overallTasks.push({ seat: seat.id, label: seat.label, task: taskPath, output: pkg.output, packageDir: pkg.dir, model: resolveJudgeModel(config, 'overall', seat) });
  }
  meta.overall = {
    seats: overallTasks.map((t) => t.seat), generated: true, generatedAt: nowIso(), feedbackFile,
    tasks: overallTasks.map((t) => ({ seat: t.seat, task: t.task, output: t.output })),
  };
  writeJson(metaPath, meta);
  console.log(JSON.stringify({
    ok: true, round, feedbackFile, overallTasks, stats,
    note: 'شغّل حكام الشكل العام (جلسة مستقلة لكل واحد — read-only، impeccable فقط) وكل واحد ياخد حزمته: task.md + other-indicators.md + الصور + الكود + gate/measured، وبعدها ingest النهائي. الموديل: overallJudgeModel أو judgeModel.',
  }, null, 2));
}

function cmdIngest(pos) {
  const dir = path.resolve(pos[1] || '');
  const round = pos[2];
  if (!pos[1] || !validRoundId(round)) fail('استخدم: council.mjs ingest <councilDir> <round>');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  const rd = roundDir(dir, round);
  const metaPath = pj(rd, 'round.json');
  if (!exists(metaPath)) fail(`الجولة ${round} مش متجهزة. شغّل prepare الأول.`);
  const meta = readJsonLoose(metaPath);
  if (['skill', 'dual'].includes(config.panel) && !exists(pj(rd, 'gate', 'gate.json'))) {
    fail(`البوابة المشتركة الإلزامية (impeccable gate) مش متسجلة للجولة ${round}. جهّز detect + audit + critique وسجّلهم بـ: council.mjs gate <dir> ${round} --file <gate.json> قبل ingest.`);
  }
  if (isSuperQuick(config) && meta.superQuick) { ingestSuperQuickRound({ dir, round, config, state, rd, meta }); return; }
  if (isQuick(config) && meta.quick) { ingestQuickRound({ dir, round, config, state, rd, meta }); return; }
  const tokenDir = meta.tokenDir && exists(pj(meta.tokenDir, 'out')) ? meta.tokenDir : pj(dir, 'judging', meta.token);
  const seats = activeSeats(config);

  const seatResults = {}, seatErrors = {}, rawResults = {};
  const pending = [];
  ensureDir(pj(rd, 'judges'));
  for (const seat of seats) {
    const pkg = meta.packages && meta.packages[seat.id];
    const outPath = pkg ? pkg.output : pj(tokenDir, 'out', `${seat.id}.json`);
    if (!exists(outPath)) { pending.push({ seat: seat.id, reason: 'لم يصل رد (الملف مش موجود)' }); seatErrors[seat.id] = 'لم يصل رد'; continue; }
    let parsed;
    try { parsed = readJsonLoose(outPath); } catch (e) { pending.push({ seat: seat.id, reason: e.message }); seatErrors[seat.id] = e.message; continue; }
    const v = validateScoreResult(parsed, seat);
    if (!v.ok) { pending.push({ seat: seat.id, reason: v.errors.join(' | ') }); seatErrors[seat.id] = v.errors.join(' | '); continue; }
    seatResults[seat.id] = v.value; rawResults[seat.id] = v.value;
    writeJson(pj(rd, 'judges', `${seat.id}.json`), v.value);
  }

  let compare = null;
  {
    const comparers = activeSeats(config).filter((s) => s.kind === 'image' && s.compare);
    const withCmp = meta.packages ? comparers.filter((s) => meta.packages[s.id] && meta.packages[s.id].compare) : [];
    if (withCmp.length) {
      const compareRaw = {}, compareKeys = {};
      ensureDir(pj(rd, 'compare'));
      for (const seat of withCmp) {
        const cmp = meta.packages[seat.id].compare;
        compareKeys[seat.id] = cmp.key;
        const outPath = cmp.output;
        if (!exists(outPath)) { compareRaw[seat.id] = null; continue; }
        try {
          const parsed = readJsonLoose(outPath);
          const v = validateCompareResult(parsed, seat);
          if (v.ok) { compareRaw[seat.id] = v.value; rawResults[`compare:${seat.id}`] = v.value; } else compareRaw[seat.id] = null;
        } catch { compareRaw[seat.id] = null; }
      }
      compare = buildCompare(config, withCmp, compareRaw, compareKeys);
      if (compare.complete) {
        for (const seat of withCmp) {
          const raw = compareRaw[seat.id];
          const resolved = compare.bySeat[seat.id].resolved;
          writeJson(pj(rd, 'compare', `${seat.id}.json`), {
            seat: seat.id, pick: raw.pick, resolved, confidence: raw.confidence, reason: raw.reason, perCriterion: raw.perCriterion || null,
          });
        }
      }
    }
  }

  const summary = buildSummary({ config, round, role: meta.role, seatResults, seatErrors, compare });
  // Light metadata about attached measured evidence (a11y / behavior), if any.
  const measuredDir = pj(rd, 'measured');
  if (exists(measuredDir)) {
    const mm = {};
    for (const f of fs.readdirSync(measuredDir).filter((x) => x.endsWith('.json'))) {
      try {
        const env = readJsonLoose(pj(measuredDir, f));
        mm[env.kind || f.replace(/\.json$/, '')] = { source: env.source || '', summary: env.summary || '', attachedAt: env.attachedAt || '' };
      } catch { /* ignore unreadable measured file */ }
    }
    if (Object.keys(mm).length) summary.measured = mm;
  }
  writeJson(pj(rd, 'summary.json'), summary);

  state.rounds = state.rounds || [];
  let entry = state.rounds.find((r) => r.round === round);
  if (!entry) { entry = { round, role: meta.role, preparedAt: meta.createdAt }; state.rounds.push(entry); }
  entry.complete = summary.complete;
  entry.headline = summary.headline;
  entry.pending = summary.pending.map((p) => p.seat);
  state.updatedAt = nowIso();
  writeJson(pj(dir, 'state.json'), state);

  console.log(JSON.stringify({
    ok: true, round, complete: summary.complete,
    headline: summary.headline, panels: summary.panels,
    pending: summary.pending,
    blockers: summary.blockers.length, gaps: summary.gaps.length,
    compare: summary.compare ? { complete: summary.compare.complete, votesCandidate: summary.compare.votesCandidate, votesKept: summary.compare.votesKept, ties: summary.compare.ties, majorityCandidate: summary.compare.majorityCandidate, total: summary.compare.total } : null,
    next: summary.complete ? 'شغّل diff/decide (أو noise لو ده baseline)' : 'لسه فيه حكام ناقصة — كملهم بس واعمل ingest تاني',
  }, null, 2));
}

// ---------------------------------------------------------------------------
// progress (read-only) — quick live status of judge replies for one round
// ---------------------------------------------------------------------------
function quickRoundProgress(dir, config, round, meta) {
  const quick = meta.quick;
  const choices = { done: 0, total: 0, pending: [] };
  const skills = { done: 0, total: 0, pending: [] };
  const image = { done: 0, total: 0, pending: [] };
  let needsExpand = false;
  const chosenByGroup = {};
  for (const g of quickGroupDefs(config)) {
    const qc = quick.groups && quick.groups[g.suffix];
    if (!qc || !qc.choice) continue;
    choices.total++;
    let v = null, reason = 'لسه ما ردّش';
    if (exists(qc.choice.output)) {
      try {
        const p = validateChoiceResult(readJsonLoose(qc.choice.output), g, qc.pool || []);
        if (p.ok) v = p.value; else reason = p.errors.join(' | ');
      } catch (e) { reason = e.message; }
    }
    if (!v) { choices.pending.push({ group: g.suffix, criteria: [...g.keys], label: g.labelAr, reason }); continue; }
    choices.done++;
    chosenByGroup[g.suffix] = v.skills;
    const notExp = v.skills.filter((sk) => !qc.skills || !qc.skills[sk]);
    if (notExp.length) needsExpand = true;
  }
  for (const g of quickGroupDefs(config)) {
    const qc = quick.groups && quick.groups[g.suffix];
    if (!qc) continue;
    const chosen = chosenByGroup[g.suffix] || qc.chosen || [];
    for (const sk of chosen) {
      const pkg = qc.skills && qc.skills[sk];
      if (!pkg) continue;
      skills.total++;
      let ok = false, reason = 'لسه ما ردّش';
      if (exists(pkg.output)) {
        try {
          const v = validateQuickSkillResult(readJsonLoose(pkg.output), g, sk);
          if (v.ok) ok = true; else reason = v.errors.join(' | ');
        } catch (e) { reason = e.message; }
      }
      if (ok) skills.done++; else skills.pending.push({ group: g.suffix, criteria: [...g.keys], skill: sk, label: `${g.labelAr} / ${sk}`, reason });
    }
    if (qc.image) {
      image.total++;
      const seat = qc.image.seat;
      let ok = false, reason = 'لسه ما ردّش';
      if (exists(qc.image.output)) {
        try {
          const v = validateScoreResult(readJsonLoose(qc.image.output), seat);
          if (v.ok) ok = true; else reason = v.errors.join(' | ');
        } catch (e) { reason = e.message; }
      }
      if (ok) image.done++; else image.pending.push({ group: g.suffix, criteria: [...g.keys], label: `${g.labelAr} — صور`, reason });
    }
  }
  const overall = { done: 0, total: 0, pending: [] };
  for (const seat of overallSeats(config)) {
    overall.total++;
    let ok = false, reason = 'لسه ما ردّش';
    if (!meta.overall || !meta.overall.tasks || !meta.overall.tasks.length) {
      reason = `شغّل council.mjs overall <dir> ${round} الأول عشان تولّد مهمة حكم الشكل العام`;
    } else {
      const pkg = meta.packages && meta.packages[seat.id];
      const outPath = pkg ? pkg.output : null;
      if (outPath && exists(outPath)) {
        try {
          const v = validateScoreResult(readJsonLoose(outPath), seat);
          if (v.ok) ok = true; else reason = v.errors.join(' | ');
        } catch (e) { reason = e.message; }
      }
    }
    if (ok) overall.done++; else overall.pending.push({ seat: seat.id, label: seat.label, reason });
  }
  let phase = 'complete';
  if (choices.pending.length) phase = 'choice';
  else if (needsExpand) phase = 'expand';
  else if (skills.pending.length || image.pending.length) phase = 'skills';
  else if (overall.pending.length) phase = 'overall';
  const pendingAll = [
    ...choices.pending.map((p) => ({ seat: `choice:${p.group}`, label: `اختيار ${p.label}`, reason: p.reason })),
    ...skills.pending.map((p) => ({ seat: `skill:${p.group}:${p.skill}`, label: p.label, reason: p.reason })),
    ...image.pending.map((p) => ({ seat: `image:${p.group}`, label: p.label, reason: p.reason })),
    ...overall.pending.map((p) => ({ seat: `overall:${p.seat}`, label: p.label, reason: p.reason })),
  ];
  return {
    round, mode: 'quick', phase,
    choices: { done: choices.done, total: choices.total, pending: choices.pending },
    skills: { done: skills.done, total: skills.total, pending: skills.pending },
    image: { done: image.done, total: image.total, pending: image.pending },
    overall,
    scores: { done: skills.done + image.done + overall.done, total: skills.total + image.total + overall.total, doneSeats: [], pending: pendingAll },
    compare: { done: 0, total: 0, doneSeats: [], pending: [] },
    complete: phase === 'complete' && !pendingAll.length,
  };
}

function superQuickRoundProgress(dir, config, round, meta) {
  const seats = activeSeats(config);
  const doneSeats = [], pending = [];
  const cmpDone = [], cmpPending = [];
  for (const seat of seats) {
    const pkg = meta.packages && meta.packages[seat.id];
    const outPath = pkg ? pkg.output : null;
    const hasCompare = !!(pkg && pkg.compare);
    let ok = false, reason = 'لسه ما ردّش';
    if (seat.kind === 'overall' && !(meta.overall && meta.overall.tasks && meta.overall.tasks.length)) {
      reason = `شغّل council.mjs overall <dir> ${round} الأول عشان تولّد مهمة حكم الشكل العام`;
    } else if (outPath && exists(outPath)) {
      try {
        const parsed = readJsonLoose(outPath);
        const v = seat.kind === 'image' ? validateSuperImageResult(parsed, seat, hasCompare) : validateScoreResult(parsed, seat);
        if (v.ok) ok = true; else reason = v.errors.join(' | ');
      } catch (e) { reason = e.message; }
    }
    if (ok) doneSeats.push({ seat: seat.id, label: seat.label, kind: seat.kind });
    else pending.push({ seat: seat.id, label: seat.label, kind: seat.kind, reason });
    if (hasCompare) (ok ? cmpDone : cmpPending).push({ seat: seat.id, label: seat.label, reason: ok ? '' : reason });
  }
  const total = seats.length;
  const phase = !pending.length ? 'complete' : (pending.every((p) => p.kind === 'overall') ? 'overall' : 'judging');
  return {
    round, mode: 'quick', quickVariant: 'super', phase, total,
    choices: { done: 0, total: 0, pending: [] },
    skills: { done: 0, total: 0, pending: [] },
    image: { done: 0, total: 0, pending: [] },
    scores: { done: doneSeats.length, total, doneSeats, pending },
    compare: { done: cmpDone.length, total: cmpDone.length + cmpPending.length, doneSeats: cmpDone, pending: cmpPending },
    complete: pending.length === 0,
  };
}

function roundProgress(dir, config, round) {
  const rd = roundDir(dir, round);
  const metaPath = pj(rd, 'round.json');
  if (!exists(metaPath)) return null;
  const meta = readJsonLoose(metaPath);
  if (isSuperQuick(config) && meta.superQuick) return superQuickRoundProgress(dir, config, round, meta);
  if (isQuick(config) && meta.quick) return quickRoundProgress(dir, config, round, meta);
  const tokenDir = meta.tokenDir && exists(pj(meta.tokenDir, 'out')) ? meta.tokenDir : pj(dir, 'judging', meta.token);
  const seats = activeSeats(config);
  const done = [], pending = [];
  for (const seat of seats) {
    const pkg = meta.packages && meta.packages[seat.id];
    const outPath = pkg ? pkg.output : pj(tokenDir, 'out', `${seat.id}.json`);
    let ok = false;
    let reason = 'لسه ما ردّش';
    if (seat.kind === 'overall' && !(meta.overall && meta.overall.tasks && meta.overall.tasks.length)) {
      reason = `شغّل council.mjs overall <dir> ${round} الأول عشان تولّد مهمة حكم الشكل العام`;
    } else if (exists(outPath)) {
      try {
        const parsed = readJsonLoose(outPath);
        const v = validateScoreResult(parsed, seat);
        ok = v.ok;
        if (!ok) reason = v.errors.join(' | ');
      } catch (e) { ok = false; reason = e.message; }
    }
    if (ok) done.push({ seat: seat.id, label: seat.label, kind: seat.kind });
    else pending.push({ seat: seat.id, label: seat.label, kind: seat.kind, reason });
  }
  const cmpDone = [], cmpPending = [];
  if (meta.packages) {
    for (const seat of seats.filter((s) => s.kind === 'image' && s.compare)) {
      const cmp = meta.packages[seat.id] && meta.packages[seat.id].compare;
      if (!cmp) continue;
      let ok = false;
      if (exists(cmp.output)) { try { ok = validateCompareResult(readJsonLoose(cmp.output), seat).ok; } catch { ok = false; } }
      (ok ? cmpDone : cmpPending).push({ seat: seat.id, label: seat.label });
    }
  }
  return {
    round, total: seats.length,
    scores: { done: done.length, total: seats.length, doneSeats: done, pending },
    compare: { done: cmpDone.length, total: cmpDone.length + cmpPending.length, doneSeats: cmpDone, pending: cmpPending },
    complete: pending.length === 0,
  };
}

function cmdProgress(pos) {
  const dir = path.resolve(pos[1] || '');
  const round = pos[2];
  if (!pos[1] || !validRoundId(round)) fail('استخدم: council.mjs progress <councilDir> <round>');
  const { config } = loadCouncil(dir);
  const prog = roundProgress(dir, config, round);
  if (!prog) fail(`الجولة ${round} مش متجهزة.`);
  console.log(JSON.stringify({ ok: true, ...prog }, null, 2));
}

// ---------------------------------------------------------------------------
// noise
// ---------------------------------------------------------------------------
function cmdNoise(pos) {
  const dir = path.resolve(pos[1] || '');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  const a = readSummary(dir, '00'), b = readSummary(dir, '00b');
  if (!a || !b) fail('لازم summary للجولة 00 و 00b. جهّز الاتنين واعمل ingest.');
  if (!a.complete || !b.complete) fail('لازم الجولتين 00 و 00b يكونوا كاملين.');
  const deltas = [];
  const R = (x) => roundFor(config, x);
  let maxDelta = 0;
  for (const seat of (a.seats || [])) {
    const sa = a.seats.find((s) => s.id === seat.id), sb = b.seats.find((s) => s.id === seat.id);
    if (!sa || !sb) fail(`seat ${seat.id} مش موجود في الـ summaries.`);
    if (isQuick(config) && !isSuperQuick(config)) {
      const d = R(Math.abs(sa.overall - sb.overall));
      deltas.push({ seat: seat.id, criterion: (seat.owns || [])[0] || '', a: sa.overall, b: sb.overall, delta: d });
      if (d > maxDelta) maxDelta = d;
      continue;
    }
    for (const k of seat.owns || []) {
      const d = R(Math.abs(sa.criteria[k] - sb.criteria[k]));
      deltas.push({ seat: seat.id, criterion: k, a: sa.criteria[k], b: sb.criteria[k], delta: d });
      if (d > maxDelta) maxDelta = d;
    }
  }
  const noise = Math.max(config.noiseFloor, maxDelta);
  const out = {
    schema: 'oumara-ui-rating/noise@1', mode: config.mode || 'deep',
    ...(isSuperQuick(config) ? { quickVariant: 'super' } : {}),
    computedAt: nowIso(), baselineA: '00', baselineB: '00b', maxDelta: R(maxDelta), noiseFloor: config.noiseFloor, noise: R(noise), deltas,
  };
  writeJson(pj(dir, 'noise.json'), out);
  state.noise = out.noise;
  if (!state.keptRound) state.keptRound = '00';
  for (const [rid, kept] of [['00', true], ['00b', false]]) {
    let e = state.rounds.find((r) => r.round === rid);
    if (!e) { e = { round: rid, role: rid === '00' ? 'baseline' : 'baseline-check' }; state.rounds.push(e); }
    e.kept = kept; e.complete = true;
  }
  state.rounds.sort((x, y) => orderKey(x.round) - orderKey(y.round));
  state.updatedAt = nowIso();
  writeJson(pj(dir, 'state.json'), state);
  console.log(JSON.stringify({ ok: true, ...out, keptRound: state.keptRound, note: 'الضوضاء = أكبر حركة بين تقييمين لنفس الصور (بحد أدنى noiseFloor).' }, null, 2));
}

// ---------------------------------------------------------------------------
// migrate — in-place Rubric 3.0 upgrade for old councils + overall_look backfill
// ---------------------------------------------------------------------------
function legacyOwnsMapped(owns) {
  const out = [];
  for (const k of owns || []) {
    const m = k === 'hierarchy' ? 'layout' : k;
    if (PANEL_CRITERIA_KEYS.includes(m) && !out.includes(m)) out.push(m);
  }
  return out;
}
function mergeLegacyScoreEntry(h, l, R) {
  if (!h && !l) return undefined;
  if (!h) return structuredClone(l);
  if (!l) return structuredClone(h);
  const join = (a, b) => {
    const parts = [a, b].map((x) => String(x || '').trim()).filter(Boolean);
    return [...new Set(parts)].join(' • ');
  };
  const confRank = { low: 0, medium: 1, high: 2 };
  const pickConf = (a, b) => ((confRank[a] ?? 1) <= (confRank[b] ?? 1) ? (a || 'medium') : (b || 'medium'));
  const out = {
    score: R((Number(h.score) + Number(l.score)) / 2),
    note: join(h.note, l.note),
    suggestion: join(h.suggestion, l.suggestion),
    evidence: [...new Set([...(h.evidence || []), ...(l.evidence || [])])],
    confidence: pickConf(h.confidence, l.confidence),
  };
  const hb = Array.isArray(h.bySkill) ? h.bySkill : [];
  const lb = Array.isArray(l.bySkill) ? l.bySkill : [];
  if (hb.length || lb.length) {
    const map = new Map();
    const add = (e) => {
      if (!e || !e.skill) return;
      const key = String(e.skill);
      if (!map.has(key)) {
        map.set(key, {
          skill: key, score: e.score, note: e.note || '', suggestion: e.suggestion || '',
          evidence: [...(e.evidence || [])], confidence: e.confidence || 'medium',
        });
      } else {
        const cur = map.get(key);
        map.set(key, {
          skill: key,
          score: typeof cur.score === 'number' && typeof e.score === 'number' ? R((cur.score + e.score) / 2) : (e.score ?? cur.score),
          note: join(cur.note, e.note), suggestion: join(cur.suggestion, e.suggestion),
          evidence: [...new Set([...(cur.evidence || []), ...(e.evidence || [])])],
          confidence: pickConf(cur.confidence, e.confidence),
        });
      }
    };
    for (const e of hb) add(e);
    for (const e of lb) add(e);
    out.bySkill = [...map.values()];
  }
  const ms = [...(h.mergedSuggestions || []), ...(l.mergedSuggestions || [])];
  if (ms.length) {
    const map = new Map();
    for (const m of ms) {
      const key = normAr(m.text || '');
      if (!key) continue;
      if (!map.has(key)) map.set(key, { text: m.text, sources: [...new Set(m.sources || [])] });
      else {
        const cur = map.get(key);
        cur.sources = [...new Set([...cur.sources, ...(m.sources || [])])];
      }
    }
    out.mergedSuggestions = [...map.values()];
  }
  return out;
}
// Converts a pre-3.0 judge detail (scores hierarchy + layout) to Rubric 3.0 shape (merged layout).
// Idempotent for 3.0 details that have no hierarchy key.
function normalizeLegacyJudgeDetail(raw, config) {
  if (!raw || typeof raw !== 'object') return raw;
  const R = (x) => roundFor(config, x);
  const scoresIn = raw.scores && typeof raw.scores === 'object' ? raw.scores : {};
  const scores = {};
  for (const [k, v] of Object.entries(scoresIn)) {
    if (k === 'hierarchy') continue;
    if (k === 'layout' && (scoresIn.hierarchy || scoresIn.layout)) scores.layout = mergeLegacyScoreEntry(scoresIn.hierarchy, scoresIn.layout, R);
    else scores[k] = v;
  }
  const blockers = (raw.blockers || []).map((b) => (b && b.criterion === 'hierarchy' ? { ...b, criterion: 'layout' } : b));
  const o = { ...raw, scores, blockers };
  if (Array.isArray(raw.patternGaps)) {
    o.patternGaps = raw.patternGaps.map((pg) => (pg && pg.indicator === 'hierarchy' ? { ...pg, indicator: 'layout' } : pg));
  }
  return o;
}
function legacyRoundJudgeItems({ dir, config, round }) {
  const rd = roundDir(dir, round);
  const jd = pj(rd, 'judges');
  const items = [];
  if (!exists(jd)) return items;
  for (const f of fs.readdirSync(jd).filter((x) => x.endsWith('.json')).sort()) {
    let raw;
    try { raw = readJsonLoose(pj(jd, f)); } catch { continue; }
    const sid = String(raw.seat || f.replace(/\.json$/, ''));
    if (sid.startsWith('ov-') || raw.schema === 'oumara-ui-rating/judge-score@1' && raw.scores && raw.scores.overall_look && Object.keys(raw.scores).length === 1) continue;
    const d = normalizeLegacyJudgeDetail(raw, config);
    const cfgSeat = (config.seats || []).find((s) => s.id === sid);
    const kind = sid.startsWith('q-image') || /^img/i.test(sid) ? 'image' : (cfgSeat ? cfgSeat.kind : (/image/i.test(sid) ? 'image' : 'skill'));
    const label = (cfgSeat && cfgSeat.label) || sid;
    const owns = Object.keys(d.scores || {});
    items.push({ seatId: sid, kind, label, owns, result: d });
  }
  return items;
}
function buildLegacyNormalizedSummary({ config, state, round, rawSummary, ovDetails }) {
  const R = (x) => roundFor(config, x);
  const rawSeats = Array.isArray(rawSummary.seats) ? rawSummary.seats : [];
  const newSeats = rawSeats.map((s) => {
    const rawOwns = [...(s.owns || [])];
    const owns = legacyOwnsMapped(rawOwns);
    if (!owns.length) owns.push('layout');
    const rawCrit = s.criteria || {};
    const criteria = {};
    for (const k of owns) {
      if (k === 'layout') {
        const vals = [rawCrit.hierarchy, rawCrit.layout].filter((v) => typeof v === 'number');
        if (vals.length) criteria.layout = R(avg(vals));
      } else if (typeof rawCrit[k] === 'number') criteria[k] = rawCrit[k];
    }
    const vals = owns.map((k) => criteria[k]).filter((v) => typeof v === 'number');
    return {
      id: s.id, kind: s.kind, label: s.label, model: s.model || '', maker: s.maker || '',
      skills: s.skills || (s.chosenSkills || []), owns, overall: vals.length ? R(avg(vals)) : s.overall, criteria,
    };
  });
  const indicators = {};
  for (const c of CRITERIA) {
    const key = c.key;
    if (key === OVERALL_KEY) {
      const bySeat = [];
      for (const { seat, result } of ovDetails) {
        const sc = result && result.scores && result.scores.overall_look ? result.scores.overall_look.score : null;
        if (typeof sc === 'number') bySeat.push({ seat: seat.id, kind: 'overall', label: seat.label, score: sc });
      }
      if (!bySeat.length) continue;
      const vals = bySeat.map((b) => b.score);
      indicators[key] = {
        key, name: c.ar, mean: R(avg(vals)), min: Math.min(...vals), max: Math.max(...vals),
        spread: R(Math.max(...vals) - Math.min(...vals)), bySeat, panels: { image: null, skill: null },
      };
      continue;
    }
    const bySeat = newSeats
      .filter((st) => (st.kind === 'skill' || st.kind === 'image') && (st.owns || []).includes(key) && typeof st.criteria[key] === 'number')
      .map((st) => ({ seat: st.id, kind: st.kind, label: st.label, score: st.criteria[key] }));
    if (!bySeat.length) {
      const old = rawSummary.indicators && rawSummary.indicators[key];
      if (old && typeof old.mean === 'number') indicators[key] = { ...old, key, name: c.ar };
      continue;
    }
    const vals = bySeat.map((b) => b.score);
    const img = bySeat.filter((v) => v.kind === 'image').map((v) => v.score);
    const skl = bySeat.filter((v) => v.kind === 'skill').map((v) => v.score);
    indicators[key] = {
      key, name: c.ar, mean: R(avg(vals)), min: Math.min(...vals), max: Math.max(...vals),
      spread: R(Math.max(...vals) - Math.min(...vals)), bySeat,
      panels: { image: img.length ? R(avg(img)) : null, skill: skl.length ? R(avg(skl)) : null },
    };
  }
  const overallSeatStats = ovDetails.map(({ seat, result }) => {
    const sc = result && result.scores && result.scores.overall_look ? result.scores.overall_look.score : null;
    if (typeof sc !== 'number') return null;
    return {
      id: seat.id, kind: 'overall', label: seat.label, model: '', maker: '', skills: ['impeccable'],
      owns: [OVERALL_KEY], overall: sc, criteria: { [OVERALL_KEY]: sc },
    };
  }).filter(Boolean);
  const allSeats = [...newSeats, ...overallSeatStats];
  const panels = {};
  for (const p of ['image', 'skill']) {
    const cov = PANEL_CRITERIA_KEYS.filter((k) => indicators[k] && indicators[k].panels && indicators[k].panels[p] !== null);
    if (!cov.length) { panels[p] = null; continue; }
    panels[p] = {
      mean: R(avg(cov.map((k) => indicators[k].panels[p]))), covered: cov,
      seats: allSeats.filter((s) => s.kind === p).map((s) => s.id),
    };
  }
  let weightedSum = 0, weightTotal = 0;
  for (const c of CRITERIA) {
    const ind = indicators[c.key];
    if (!ind) continue;
    const w = CRITERIA_WEIGHTS[c.key] || 1;
    weightedSum += ind.mean * w;
    weightTotal += w;
  }
  const headline = weightTotal ? R(weightedSum / weightTotal) : rawSummary.headline;
  const blockers = (rawSummary.blockers || []).map((b) => ({ ...b, criterion: b && b.criterion === 'hierarchy' ? 'layout' : (b ? b.criterion : b) }));
  const gaps = [...(rawSummary.gaps || [])];
  const patternGaps = [];
  for (const { seat, result } of ovDetails) {
    for (const b of result.blockers || []) blockers.push({ seat: seat.id, seatLabel: seat.label, kind: 'overall', criterion: b.criterion, title: b.title, where: b.where || '', why: b.why || '' });
    for (const g of result.gaps || []) gaps.push({ seat: seat.id, seatLabel: seat.label, kind: 'overall', text: g });
    for (const pg of result.patternGaps || []) {
      if (!pg || typeof pg !== 'object') continue;
      patternGaps.push({
        seat: seat.id, seatLabel: seat.label, kind: 'overall', patternId: String(pg.patternId || 'custom').trim() || 'custom',
        title: String(pg.title || '').trim(), status: String(pg.status || 'missing'), where: String(pg.where || '').trim(),
        why: String(pg.why || '').trim(), suggestion: String(pg.suggestion || '').trim(), severity: String(pg.severity || 'P2'),
        indicator: String(pg.indicator || OVERALL_KEY),
      });
    }
  }
  return {
    schema: 'oumara-ui-rating/summary@1', round,
    role: rawSummary.role || roundRole(round),
    mode: rawSummary.mode || config.mode || 'deep',
    ...(isQuick(config) ? { quickVariant: isSuperQuick(config) ? 'super' : 'standard' } : {}),
    legacy: true, legacyRubric: state.migration && state.migration.from ? state.migration.from : (state.rubricVersion || '2.0'),
    complete: true, pending: [], computedAt: nowIso(),
    headline, weights: CRITERIA_WEIGHTS, panels, indicators, seats: allSeats,
    blockers, gaps, patternGaps, compare: rawSummary.compare || null,
    ...(rawSummary.measured ? { measured: rawSummary.measured } : {}),
  };
}
function computeNoiseFromSummaries(config, a, b) {
  const R = (x) => roundFor(config, x);
  const deltas = [];
  let maxDelta = 0, rawMax = 0;
  const add = (seat, criterion, av, bv) => {
    if (typeof av !== 'number' || typeof bv !== 'number') return;
    const d = R(Math.abs(av - bv));
    deltas.push({ seat, criterion, a: av, b: bv, delta: d });
    if (d > maxDelta) maxDelta = d;
    if (Math.abs(av - bv) > rawMax) rawMax = Math.abs(av - bv);
  };
  for (const sa of a.seats || []) {
    const sb = (b.seats || []).find((s) => s.id === sa.id);
    if (!sb) continue;
    for (const k of sa.owns || []) add(sa.id, k, sa.criteria && sa.criteria[k], sb.criteria && sb.criteria[k]);
  }
  for (const c of CRITERIA) {
    const av = a.indicators && a.indicators[c.key] ? a.indicators[c.key].mean : undefined;
    const bv = b.indicators && b.indicators[c.key] ? b.indicators[c.key].mean : undefined;
    if (typeof av === 'number' && typeof bv === 'number' && !deltas.some((d) => d.criterion === c.key && d.seat === 'indicator')) add('indicator', c.key, av, bv);
  }
  return { maxDelta: R(rawMax), noise: R(Math.max(config.noiseFloor, rawMax)), deltas };
}
function buildMigrationBackfillPackage({ dir, config, round, seat, tokenDir }) {
  const rd = roundDir(dir, round);
  const evDir = pj(rd, 'evidence');
  const seatDir = pj(tokenDir, 'seats', seat.id);
  if (exists(seatDir)) fs.rmSync(seatDir, { recursive: true, force: true });
  const shotsDir = pj(seatDir, 'shots');
  ensureDir(shotsDir); ensureDir(pj(seatDir, 'out')); ensureDir(pj(seatDir, 'measured'));
  if (exists(evDir)) {
    for (const f of fs.readdirSync(evDir)) {
      if (fs.statSync(pj(evDir, f)).isFile()) copyFile(pj(evDir, f), pj(shotsDir, f));
    }
  }
  writeText(pj(seatDir, 'brief.md'), renderBrief(config));
  writeText(pj(seatDir, 'rubric.md'), readRef('rubric.md'));
  if (exists(pj(dir, 'inventory.json'))) copyFile(pj(dir, 'inventory.json'), pj(seatDir, 'project-inventory.json'));
  const mDir = pj(rd, 'measured');
  if (exists(mDir)) for (const f of fs.readdirSync(mDir).filter((x) => x.endsWith('.json'))) copyFile(pj(mDir, f), pj(seatDir, 'measured', f));
  copyPatternLibrary(seatDir, { councilDir: dir, config, keys: [...CRITERIA_KEYS] });
  const gatePath = pj(seatDir, 'impeccable', 'gate.json');
  const critiquePath = pj(seatDir, 'impeccable', 'critique.md');
  if (exists(pj(rd, 'gate', 'gate.json'))) {
    ensureDir(pj(seatDir, 'impeccable'));
    for (const f of fs.readdirSync(pj(rd, 'gate'))) {
      if (fs.statSync(pj(rd, 'gate', f)).isFile()) copyFile(pj(rd, 'gate', f), pj(seatDir, 'impeccable', f));
    }
  }
  const items = legacyRoundJudgeItems({ dir, config, round });
  const { markdown } = buildOverallFeedbackMarkdown({ config, round, items });
  writeText(pj(seatDir, 'other-indicators.md'), markdown);
  const taskPath = pj(seatDir, 'task.md');
  writeText(taskPath, renderOverallTask(seat, { pkgDir: seatDir, config, otherFeedback: markdown, gatePath, critiquePath }));
  return { seat: seat.id, label: seat.label, task: taskPath, output: pj(seatDir, 'out', 'result.json'), packageDir: seatDir, model: resolveJudgeModel(config, 'overall', seat) };
}
function cmdMigrate(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs migrate <councilDir> [--force]');
  const cfgPath = pj(dir, 'config.json');
  const statePath = pj(dir, 'state.json');
  if (!exists(cfgPath) || !exists(statePath)) fail('مفيش مجلس في المسار ده (لازم config.json و state.json).');
  const rawConfig = readJsonLoose(cfgPath);
  const rawState = readJsonLoose(statePath);
  if (!isLegacyState(rawState)) {
    console.log(JSON.stringify({
      ok: true, migrated: true, alreadyMigrated: true, dir, rubricVersion: rawState.rubricVersion,
      noise: rawState.noise, keptRound: rawState.keptRound || '00', migration: rawState.migration || null,
      note: 'المجلس ده مترقّي بالفعل لـ Rubric 3.0 — كمّل عادي من status <dir>.',
    }, null, 2));
    return;
  }
  const config = normalizeConfig(migrateConfigForV3(rawConfig));
  const errs = validateConfig(config);
  if (errs.length) fail('config.json فيه أخطاء بعد الترقية:\n- ' + errs.join('\n- '));
  ensureImpeccableForSkillPanel(config);
  const legacyVersion = rawState.rubricVersion || '2.0';
  const state = structuredClone(rawState);
  state.migration = {
    ...(state.migration || {}),
    from: (state.migration && state.migration.from) || legacyVersion,
    method: 'backfill',
    startedAt: (state.migration && state.migration.startedAt) || nowIso(),
    status: state.migration && state.migration.status ? state.migration.status : 'preparing',
  };
  // Backups are written once and never overwritten on resume.
  if (!exists(pj(dir, 'config.pre-v3.json'))) writeJson(pj(dir, 'config.pre-v3.json'), rawConfig);
  if (!exists(pj(dir, 'state.pre-v3.json'))) writeJson(pj(dir, 'state.pre-v3.json'), rawState);
  writeJson(cfgPath, config);

  const legacyRounds = [...new Set((state.rounds || []).map((r) => r.round))]
    .filter((rid) => rid && validRoundId(rid) && exists(pj(roundDir(dir, rid), 'summary.json')))
    .sort((a, b) => orderKey(a) - orderKey(b));
  if (!legacyRounds.length) fail('مفيش جولات مكتملة قديمة فيها summary.json عشان نعمل لها Backfill.');
  const ovSeats = overallSeats(config);
  const roundTasks = {}, roundMetas = {}, pendingTasks = [], errors = [], allTasks = [];
  for (const rid of legacyRounds) {
    const rd = roundDir(dir, rid);
    const backfillDir = pj(rd, 'backfill');
    const metaPath = pj(backfillDir, 'meta.json');
    let meta = exists(metaPath) ? readJsonLoose(metaPath) : null;
    const reusable = meta && meta.tasks && meta.tasks.length === ovSeats.length && !flags.force &&
      meta.tasks.every((t) => t && t.task && t.output && exists(t.task) && exists(pj(t.packageDir, 'patterns', 'ui-patterns-top.md')));
    if (!reusable) {
      const token = 'mig-' + crypto.randomBytes(4).toString('hex');
      const tokenDir = pj(dir, 'judging', token);
      ensureDir(tokenDir);
      const tasks = ovSeats.map((seat) => buildMigrationBackfillPackage({ dir, config, round: rid, seat, tokenDir }));
      meta = { schema: 'oumara-ui-rating/migrate-backfill@1', round: rid, legacyRubric: legacyVersion, generatedAt: nowIso(), tokenDir, tasks };
      writeJson(metaPath, meta);
    }
    roundMetas[rid] = meta;
    roundTasks[rid] = meta.tasks;
    allTasks.push(...meta.tasks.map((t) => ({ round: rid, ...t })));
    for (const t of meta.tasks) {
      const seat = ovSeats.find((s) => s.id === t.seat);
      if (!exists(t.output)) { pendingTasks.push({ round: rid, seat: t.seat, task: t.task, output: t.output, packageDir: t.packageDir, model: t.model, reason: 'لسه ما ردّش' }); continue; }
      try {
        const parsed = readJsonLoose(t.output);
        const v = validateScoreResult(parsed, seat);
        if (!v.ok) { errors.push(`${rid}/${t.seat}: ${v.errors.join(' | ')}`); pendingTasks.push({ round: rid, seat: t.seat, task: t.task, output: t.output, packageDir: t.packageDir, model: t.model, reason: v.errors.join(' | ') }); }
      } catch (e) {
        errors.push(`${rid}/${t.seat}: ${e.message}`);
        pendingTasks.push({ round: rid, seat: t.seat, task: t.task, output: t.output, packageDir: t.packageDir, model: t.model, reason: e.message });
      }
    }
  }
  if (pendingTasks.length) {
    state.migration = { ...state.migration, status: 'preparing', rounds: legacyRounds, pending: pendingTasks.length, updatedAt: nowIso() };
    writeJson(statePath, state);
    console.log(JSON.stringify({
      ok: true, migrated: false, stage: 'backfill-pending', dir, legacyRubric: legacyVersion, rounds: legacyRounds,
      tasks: allTasks, pendingTasks,
      ...(errors.length ? { errors } : {}),
      note: 'الترقية بدأت والإعدادات اتحفظت (Backup في config.pre-v3.json / state.pre-v3.json)؛ فاضل تشغيل حكام الشكل العام على أدلة الجولات القديمة. لكل عنصر في tasks: شغّل جلسة/نداء مستقل (read-only، impeccable فقط + مكتبة الأنماط) بنفس الـ task وmodel، يكتب JSON صالح في output — وبعدها شغّل migrate <dir> تاني عشان يتحقق ويكمّل الترقية والـ noise.',
    }, null, 2));
    return;
  }
  // All backfill results are valid → finalize normalized summaries + noise + state
  const normalized = [];
  for (const rid of legacyRounds) {
    const rd = roundDir(dir, rid);
    const rawSummary = readJsonLoose(pj(rd, 'summary.json'));
    const ovDetails = roundTasks[rid].map((t) => {
      const seat = ovSeats.find((s) => s.id === t.seat);
      const parsed = readJsonLoose(t.output);
      const v = validateScoreResult(parsed, seat);
      if (!v.ok) fail(`${rid}/${t.seat}: ${v.errors.join(' | ')}`);
      writeJson(pj(rd, 'judges', `${t.seat}.json`), v.value);
      return { seat, result: v.value };
    });
    const s3 = buildLegacyNormalizedSummary({ config, state, round: rid, rawSummary, ovDetails });
    writeJson(pj(rd, 'summary-v3.json'), s3);
    normalized.push({ round: rid, headline: s3.headline, overall_look: s3.indicators[OVERALL_KEY] ? s3.indicators[OVERALL_KEY].mean : null, seats: s3.seats.length });
  }
  // Noise from normalized 00 vs 00b (merged layout + backfilled overall_look included)
  let noiseOut = null;
  const s00 = readSummary(dir, '00'), s00b = readSummary(dir, '00b');
  if (s00 && s00b && s00.complete && s00b.complete) {
    const n = computeNoiseFromSummaries(config, s00, s00b);
    noiseOut = {
      schema: 'oumara-ui-rating/noise@1', mode: config.mode || 'deep',
      ...(isSuperQuick(config) ? { quickVariant: 'super' } : {}),
      computedAt: nowIso(), baselineA: '00', baselineB: '00b', maxDelta: n.maxDelta, noiseFloor: config.noiseFloor, noise: n.noise,
      deltas: n.deltas, backfilled: true,
    };
    writeJson(pj(dir, 'noise.json'), noiseOut);
    state.noise = noiseOut.noise;
  }
  state.rubricVersion = RUBRIC_VERSION;
  if (!state.keptRound) state.keptRound = '00';
  state.rounds = state.rounds || [];
  for (const [rid, kept] of [['00', true], ['00b', false]]) {
    if (!legacyRounds.includes(rid)) continue;
    let e = state.rounds.find((r) => r.round === rid);
    if (!e) { e = { round: rid, role: rid === '00' ? 'baseline' : 'baseline-check' }; state.rounds.push(e); }
    if (rid === '00') e.kept = true;
    e.complete = true;
  }
  state.rounds.sort((x, y) => orderKey(x.round) - orderKey(y.round));
  state.migration = {
    ...state.migration, from: (state.migration && state.migration.from) || legacyVersion,
    method: 'backfill', status: 'completed', completedAt: nowIso(), rounds: legacyRounds, pending: 0,
    noise: noiseOut ? noiseOut.noise : null, overallJudges: ovSeats.length,
  };
  state.updatedAt = nowIso();
  writeJson(statePath, state);
  console.log(JSON.stringify({
    ok: true, migrated: true, dir, from: state.migration.from, to: RUBRIC_VERSION,
    rounds: normalized, noise: noiseOut ? noiseOut.noise : null, maxDelta: noiseOut ? noiseOut.maxDelta : null,
    keptRound: state.keptRound, backups: ['config.pre-v3.json', 'state.pre-v3.json'],
    migration: state.migration,
    next: 'المجلس بقى Rubric 3.0 وكل الجولات القديمة اتحولت (layout مدموج + overall_look بـ Backfill + noise جديد). كمّل عادي: status <dir> → fixbrief/جولة جديدة/patterns/report.',
  }, null, 2));
}

function orderKey(round) {
  if (round === '00') return 0;
  if (round === '00b') return 0.5;
  const m = String(round).match(/^(\d+)(r?)$/);
  return Number(m[1]) + (m[2] ? 0.5 : 0);
}

// ---------------------------------------------------------------------------
// diff
// ---------------------------------------------------------------------------
function cmdDiff(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  const round = pos[2];
  if (!pos[1] || !validRoundId(round)) fail('استخدم: council.mjs diff <councilDir> <round> [--kept 00]');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  if (state.noise === null || state.noise === undefined) fail('مفيش ضوضاء محسوبة. شغّل noise الأول (baseline مزدوج).');
  const keptRound = flags.kept || state.keptRound;
  if (!keptRound) fail('مفيش kept round. شغّل noise الأول.');
  const cand = readSummary(dir, round), kept = readSummary(dir, keptRound);
  if (!cand || !cand.complete) fail(`summary الجولة ${round} مش موجود أو ناقص.`);
  if (!kept || !kept.complete) fail(`summary الجولة المحفوظة ${keptRound} مش موجود أو ناقص.`);
  const diff = computeDiff(config, cand, kept, state.noise, keptRound);
  writeJson(pj(roundDir(dir, round), 'diff.json'), diff);
  console.log(JSON.stringify({
    ok: true, round, keptRound, noise: state.noise,
    regressions: diff.regressions, withinNoiseDrops: diff.withinNoiseDrops,
    improvementsCount: diff.improvements.length, seatDeltas: diff.seatDeltas,
  }, null, 2));
}

// ---------------------------------------------------------------------------
// decide
// ---------------------------------------------------------------------------
function cmdDecide(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  const round = pos[2];
  if (!pos[1] || !validRoundId(round) || round === '00' || round === '00b') fail('استخدم: council.mjs decide <councilDir> <candidateRound> [--changes "…"] [--note "…"]');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  if (state.noise === null || state.noise === undefined) fail('مفيش ضوضاء محسوبة. شغّل noise الأول.');
  const keptRound = state.keptRound || '00';
  if (round === keptRound) fail('الجولة دي هي نفسها آخر جولة محفوظة.');
  if (keptRound === '00' && !readSummary(dir, '00')) fail('لازم الجولة 00 تكون اتقيّمت الأول.');

  const rd = roundDir(dir, round);
  const metaPath = pj(rd, 'round.json');
  if (!exists(metaPath)) fail(`الجولة ${round} مش متجهزة.`);
  const meta = readJsonLoose(metaPath);
  const cand = readSummary(dir, round);
  if (!cand || !cand.complete) fail(`نتيجة الجولة ${round} ناقصة/مش موجودة: ${JSON.stringify(cand ? cand.pending : [])}`);
  const kept = readSummary(dir, keptRound);
  if (!kept || !kept.complete) fail(`نتيجة الجولة المحفوظة ${keptRound} ناقصة.`);

  const keptMeta = readJsonLoose(pj(roundDir(dir, keptRound), 'round.json'));
  const sameEvidence = JSON.stringify((meta.evidenceHashes || []).map((h) => h.file + ':' + h.sha256)) === JSON.stringify((keptMeta.evidenceHashes || []).map((h) => h.file + ':' + h.sha256));
  if (sameEvidence) fail('الأدلة (الصور) مطابقة بالحرف لآخر نسخة محفوظة. لازم تعديل/تصوير جديد قبل ما نحكم على الجولة.');

  const diff = computeDiff(config, cand, kept, state.noise, keptRound);
  const seats = activeSeats(config);
  const hasImage = seats.some((s) => s.kind === 'image');
  const hasSkill = seats.some((s) => s.kind === 'skill');
  const comparers = seats.filter((s) => s.kind === 'image' && s.compare);
  const reasons = [];

  // 1) regressions beyond noise
  const regOk = diff.regressions.length === 0;
  reasons.push(regOk ? `✔ مفيش أي مؤشر نزل أكتر من هامش الضوضاء (${state.noise}).` : `✘ فيه ${diff.regressions.length} مؤشر نزل أكتر من هامش الضوضاء (${state.noise}): ${diff.regressions.map((r) => `${r.seat}/${r.criterion} (${r.delta})`).join('، ')}`);

  // 2) image positive condition
  let imageOk = true;
  if (hasImage) {
    if (comparers.length) {
      const cmp = cand.compare;
      if (!cmp || !cmp.complete) { imageOk = false; reasons.push('✘ المقارنة العمياء للجنة الصور ناقصة.'); }
      else {
        imageOk = cmp.majorityCandidate === true;
        reasons.push(cmp.majorityCandidate
          ? `✔ أغلبية لجنة الصور (${cmp.votesCandidate}/${cmp.total}) فضّلت النسخة الجديدة في المقارنة العمياء.`
          : `✘ لجنة الصور ما فضّلتش الجديدة بالأغلبية الصريحة (جديد ${cmp.votesCandidate}، قديم ${cmp.votesKept}، تعادل ${cmp.ties} من ${cmp.total}).`);
      }
    } else {
      const imgSeats = diff.seatDeltas.filter((s) => s.kind === 'image');
      const imgInds = (diff.indicatorDeltas || []).filter((d) => d.panelDelta && d.panelDelta.image !== null);
      const imgCovered = new Set(imgSeats.flatMap((s) => Object.keys(s.criteria || {})));
      const imgPartial = imgInds.some((d) => !imgCovered.has(d.criterion));
      let improved, total, basis;
      if (imgSeats.length && !imgPartial) {
        improved = imgSeats.filter((s) => s.delta > 0).length; total = imgSeats.length; basis = 'حكام الصور';
      } else {
        improved = imgInds.filter((d) => d.panelDelta.image > 0).length; total = imgInds.length; basis = 'مؤشرات الصور (جولة قديمة/مجموعات مختلفة)';
      }
      imageOk = total > 0 && improved > total / 2;
      reasons.push(imageOk ? `✔ أغلبية ${basis} (${improved}/${total}) تحسّنت.` : `✘ أغلبية ${basis} ما تحسّنتش (${improved}/${total}).`);
    }
  }

  // 3) skill positive condition
  let skillOk = true;
  if (hasSkill) {
    const skSeats = diff.seatDeltas.filter((s) => s.kind === 'skill');
    const skInds = (diff.indicatorDeltas || []).filter((d) => d.panelDelta && d.panelDelta.skill !== null);
    const skCovered = new Set(skSeats.flatMap((s) => Object.keys(s.criteria || {})));
    const skPartial = skInds.some((d) => !skCovered.has(d.criterion));
    let improved, total, detail = '', basis = 'حكام المهارات';
    if (skSeats.length && !skPartial) {
      improved = skSeats.filter((s) => s.delta > 0).length; total = skSeats.length;
      detail = total ? ': ' + skSeats.map((s) => `${s.seat} ${s.delta >= 0 ? '+' : ''}${s.delta}`).join('، ') : '';
    } else {
      improved = skInds.filter((d) => d.panelDelta.skill > 0).length; total = skInds.length;
      detail = total ? ': ' + skInds.map((d) => `${d.criterion} ${d.panelDelta.skill >= 0 ? '+' : ''}${d.panelDelta.skill}`).join('، ') : '';
      basis = 'مؤشرات المهارات (جولة قديمة/مجموعات مختلفة)';
    }
    skillOk = total > 0 && improved > total / 2;
    reasons.push(skillOk ? `✔ أغلبية ${basis} (${improved}/${total}) تحسّنت.` : `✘ أغلبية ${basis} ما تحسّنتش (${improved}/${total}${detail}).`);
  }

  const computed = regOk && imageOk && skillOk;
  let outcome = computed ? 'keep' : 'revert';
  let override = null;
  if (flags.override) {
    if (!['keep', 'revert'].includes(flags.override)) fail('--override لازم يكون keep أو revert.');
    if (!flags.reason) fail('--override محتاج --reason.');
    override = { outcome: flags.override, reason: String(flags.reason) };
    outcome = flags.override;
    reasons.push(`⚠ تجاوز يدوي: ${outcome} — ${flags.reason}`);
  }

  const decision = {
    schema: 'oumara-ui-rating/decision@1', round, keptRoundBefore: keptRound,
    outcome, computedOutcome: computed ? 'keep' : 'revert', override,
    decidedAt: nowIso(), noise: state.noise,
    conditions: { noRegressionBeyondNoise: regOk, imageMajority: hasImage ? imageOk : null, skillMajority: hasSkill ? skillOk : null },
    reasons,
    changes: flags.changes ? String(flags.changes) : '',
    note: flags.note ? String(flags.note) : '',
    diff, compare: cand.compare || null,
  };
  writeJson(pj(rd, 'decision.json'), decision);

  state.rounds = state.rounds || [];
  let entry = state.rounds.find((r) => r.round === round);
  if (!entry) { entry = { round, role: 'candidate' }; state.rounds.push(entry); }
  entry.role = 'candidate';
  entry.decided = true;
  entry.complete = true;
  entry.kept = outcome === 'keep';
  entry.outcome = outcome;
  entry.headline = cand.headline;
  entry.changes = decision.changes;
  entry.note = decision.note;
  entry.decidedAt = decision.decidedAt;
  entry.delta = roundFor(config, cand.headline - kept.headline);
  state.rounds.sort((x, y) => orderKey(x.round) - orderKey(y.round));
  if (outcome === 'keep') { state.keptRound = round; state.consecutiveLosses = 0; }
  else state.consecutiveLosses = (state.consecutiveLosses || 0) + 1;
  state.status = 'active'; // a fresh decision invalidates any earlier achieved/stopped status until target re-checks
  state.updatedAt = nowIso();
  writeJson(pj(dir, 'state.json'), state);

  console.log(JSON.stringify({
    ok: true, round, outcome, computedOutcome: decision.computedOutcome, override,
    reasons, headline: { kept: kept.headline, candidate: cand.headline, delta: roundFor(config, cand.headline - kept.headline) },
    keptRound: state.keptRound, consecutiveLosses: state.consecutiveLosses,
    next: outcome === 'keep'
      ? 'اعمل behavior pass للجولة دي (behavior command)، وبعدين إما target (لو الهدف اتحقق) أو جولة جديدة. وحدّث التقرير: report <dir> — ولو report.autoOpen شغال افتحه/اعمل reload تلقائيًا.'
      : (state.consecutiveLosses >= config.pauseAfterLosses ? '⚠ وقفة إجبارية: جولتين ورا بعض من غير قبول. اشرح للمستخدم واقترح خطة جديدة واستناه.' : 'رجّع التغييرات (revert) بالـ commits، ومتصلّحش فوق الخسارة. وحدّث التقرير: report <dir> — ولو report.autoOpen شغال افتحه/اعمل reload تلقائيًا.'),
  }, null, 2));
}

// ---------------------------------------------------------------------------
// behavior / dismiss / target / status
// ---------------------------------------------------------------------------
function cmdBehavior(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  const round = pos[2];
  if (!pos[1] || !validRoundId(round)) fail('استخدم: council.mjs behavior <councilDir> <round> --file <checks.json>');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  if (!flags.file) fail('محتاج --file <checks.json>.');
  const file = path.resolve(String(flags.file));
  if (!exists(file)) fail(`الملف مش موجود: ${file}`);
  const data = readJsonLoose(file);
  const errs = [];
  if (!Array.isArray(data.checks) || !data.checks.length) errs.push('checks لازم array غير فاضي.');
  else for (const [i, c] of data.checks.entries()) {
    if (!c || typeof c !== 'object') { errs.push(`checks[${i}] لازم object.`); continue; }
    if (!c.area || !c.item) errs.push(`checks[${i}] محتاج area و item.`);
    if (!['pass', 'fail', 'na'].includes(c.result)) errs.push(`checks[${i}].result لازم pass|fail|na.`);
  }
  if (data.status !== undefined && !['pass', 'fail'].includes(data.status)) errs.push('status لازم pass|fail.');
  if (errs.length) fail('ملف behavior pass فيه أخطاء:\n- ' + errs.join('\n- '));
  const derived = data.status || (data.checks.some((c) => c.result === 'fail') ? 'fail' : 'pass');
  const out = { schema: 'oumara-ui-rating/behavior-pass@1', round, status: derived, checkedAt: data.checkedAt || nowIso(), by: data.by || 'agent', summary: data.summary || '', checks: data.checks };
  writeJson(pj(roundDir(dir, round), 'behavior-pass.json'), out);
  state.rounds = state.rounds || [];
  let entry = state.rounds.find((r) => r.round === round);
  if (!entry) { entry = { round, role: roundRole(round) }; state.rounds.push(entry); state.rounds.sort((x, y) => orderKey(x.round) - orderKey(y.round)); }
  entry.behaviorPass = derived;
  state.updatedAt = nowIso();
  writeJson(pj(dir, 'state.json'), state);
  console.log(JSON.stringify({ ok: true, round, status: derived, failCount: out.checks.filter((c) => c.result === 'fail').length, total: out.checks.length }, null, 2));
}

function deriveMeasuredSummary(kind, data, explicit) {
  if (explicit) return String(explicit);
  if (data && typeof data.summary === 'string' && data.summary.trim()) return data.summary.trim();
  if (data && Array.isArray(data.checks)) {
    const c = { pass: 0, fail: 0, warn: 0, na: 0 };
    for (const x of data.checks) { const r = x && x.result; if (r in c) c[r]++; }
    const parts = [];
    if (c.pass) parts.push(`${c.pass} ناجح`);
    if (c.fail) parts.push(`${c.fail} فاشل`);
    if (c.warn) parts.push(`${c.warn} تحذير`);
    if (c.na) parts.push(`${c.na} غير مطبق`);
    if (parts.length) return `فحوصات: ${parts.join('، ')}`;
  }
  if (data && Array.isArray(data.measurements)) return `قياسات: ${data.measurements.length}`;
  return '';
}

function cmdMeasure(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  const round = pos[2];
  if (!pos[1] || !validRoundId(round)) fail('استخدم: council.mjs measure <councilDir> <round> --kind a11y|behavior --file <file.json> [--source "…"] [--summary "…"]');
  const kind = flags.kind;
  if (!['a11y', 'behavior'].includes(kind)) fail('--kind لازم يكون a11y أو behavior.');
  if (!flags.file) fail('محتاج --file <file.json> (نتيجة الأداة أو الأدلة المقاسة كـ JSON object).');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  if (round === '00b') fail('الجولة 00b لازم تكون نفس أدلة 00 بالحرف (بما فيها measured). اعمل measure للجولة 00 قبل prepare 00b — بيتنسخ تلقائياً.');
  const rd = roundDir(dir, round);
  const metaPath = pj(rd, 'round.json');
  if (!exists(metaPath)) fail(`الجولة ${round} مش متجهزة. اعمل prepare الأول، بعدين measure، وبعدين شغّل الحكام.`);
  const src = path.resolve(String(flags.file));
  if (!exists(src)) fail(`الملف مش موجود: ${src}`);
  const data = readJsonLoose(src);
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail('ملف القياس لازم يكون JSON object.');
  const meta = readJsonLoose(metaPath);
  const tokenDir = meta.tokenDir && exists(pj(meta.tokenDir, 'out')) ? meta.tokenDir : pj(dir, 'judging', meta.token);
  const envelope = {
    schema: 'oumara-ui-rating/measured@1', kind, round,
    source: flags.source ? String(flags.source) : (typeof data.source === 'string' ? data.source : path.basename(src)),
    summary: deriveMeasuredSummary(kind, data, flags.summary ? String(flags.summary) : ''),
    attachedAt: nowIso(), data,
  };
  const stored = pj(rd, 'measured', `${kind}.json`);
  writeJson(stored, envelope);
  // Copy into skill seats' isolated packages only (never into image seats).
  const copied = syncMeasuredToSkillSeats(rd, meta, config).concat(syncQuickMeasured(rd, meta, config));
  if (isQuick(config)) syncQuickMeasuredMeta(rd, meta);
  writeJson(metaPath, meta);
  const intoSkillSeats = copied.filter((c) => c.kind === kind).map((c) => ({ seat: c.seat, ...(c.skill ? { skill: c.skill } : {}), file: c.file }));
  console.log(JSON.stringify({
    ok: true, round, kind, file: stored, source: envelope.source, summary: envelope.summary,
    inJudgePackages: intoSkillSeats,
    note: intoSkillSeats.length
      ? 'الملف اتنسخ لحزم حكام المهارات بس (كل حاكم في مجلده المعزول). حكام الصور مش بيشوفوه.'
      : 'مفيش كراسي مهارات نشطة في المجلس — الدليل محفوظ للتقرير/Behavior pass بس، ومش بيوصل لحزم حكام الصور.',
  }, null, 2));
}

function cmdGate(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  const round = pos[2];
  if (!pos[1] || !validRoundId(round)) fail('استخدم: council.mjs gate <councilDir> <round> --file <gate.json> [--critique-md <file.md>]');
  if (!flags.file) fail('محتاج --file <gate.json> (نتيجة البوابة الكاملة: detect + audit + critique).');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  ensureImpeccableForSkillPanel(config);
  const rd = roundDir(dir, round);
  const metaPath = pj(rd, 'round.json');
  if (!exists(metaPath)) fail(`الجولة ${round} مش متجهزة. شغّل prepare الأول.`);
  const src = path.resolve(String(flags.file));
  if (!exists(src)) fail(`ملف البوابة مش موجود: ${src}`);
  const raw = readJsonLoose(src);
  const v = validateGate(raw);
  if (!v.ok) fail('ملف البوابة فيه أخطاء:\n- ' + v.errors.join('\n- '));
  const imp = findImpeccable();
  const gate = {
    ...v.value,
    impeccableVersion: v.value.impeccableVersion || imp.version || '',
    engineVersion: v.value.engineVersion || imp.engine || '',
  };
  const gDir = pj(rd, 'gate');
  ensureDir(gDir);
  writeJson(pj(gDir, 'gate.json'), gate);
  if (flags['critique-md']) {
    const md = path.resolve(String(flags['critique-md']));
    if (!exists(md)) fail(`ملف critique-md مش موجود: ${md}`);
    copyFile(md, pj(gDir, 'critique.md'));
  } else if (typeof raw.critiqueMarkdown === 'string' && raw.critiqueMarkdown.trim()) {
    writeText(pj(gDir, 'critique.md'), raw.critiqueMarkdown);
  }
  if (flags['detect-raw']) {
    const dr = path.resolve(String(flags['detect-raw']));
    if (exists(dr)) copyFile(dr, pj(gDir, 'detect.raw.json'));
  }
  const meta = readJsonLoose(metaPath);
  const copied = isStandardQuick(config) ? syncGateToQuickPackages(rd, meta, config) : syncGateToSkillSeats(rd, meta, config);
  writeJson(metaPath, meta);
  const findings = gateAllFindings(gate);
  const cnt = (sev) => findings.filter((f) => f.severity === sev && f.overridden !== true).length;
  const blockers = activeGateBlockers(gate, state.dismissedGateFindings || [], round);
  console.log(JSON.stringify({
    ok: true, round, gateFile: pj(gDir, 'gate.json'),
    critiqueFile: exists(pj(gDir, 'critique.md')) ? pj(gDir, 'critique.md') : null,
    auditScore: `${gate.audit.score}/20`, critiqueScore: `${gate.critique.score}/40`,
    counts: { P0: cnt('P0'), P1: cnt('P1'), P2: cnt('P2'), P3: cnt('P3') },
    gateBlockers: blockers.map((f) => ({ id: f.id, severity: f.severity, source: f.source, what: f.what })),
    copiedTo: copied,
    note: 'البوابة المشتركة اتسجلت واتنسخت لحزم حكام المهارات. أي P0/P1 (غير المستبعدة بالتجاوزات) بتمنع تحقيق الهدف لحد الحل أو dismiss --gate.',
  }, null, 2));
}

function cmdInventory(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs inventory <councilDir> [--root <projectRoot>]');
  const { config } = loadCouncil(dir);
  const rootRaw = flags.root || config.project.root;
  if (!rootRaw) fail('مفيش project.root في config ومفيش --root. حدد مسار المشروع.');
  const root = path.resolve(String(rootRaw));
  const invScript = pj(SCRIPT_DIR, 'inventory.mjs');
  if (!exists(invScript)) fail('scripts/inventory.mjs مش موجود في المهارة.');
  const r = spawnSync(process.execPath, [invScript, root, '--json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) fail('فشل فحص المشروع: ' + String(r.stderr || r.stdout || '').trim());
  let inv;
  try { inv = JSON.parse(r.stdout); } catch { fail('مخرجات inventory.mjs مش JSON صالح.'); }
  writeJson(pj(dir, 'inventory.json'), inv);
  const comp = inv.components || {};
  const compCount = Object.values(comp).reduce((n, a) => n + (Array.isArray(a) ? a.length : 0), 0);
  console.log(JSON.stringify({
    ok: true, file: pj(dir, 'inventory.json'), root: inv.root,
    stack: inv.stack, packageManager: inv.packageManager, scripts: inv.scripts,
    counts: { routes: (inv.routes || []).length, components: compCount, tokenFiles: (inv.tokenFiles || []).length, suggestedSurfaces: (inv.suggestedSurfaces || []).length },
    suggestedSurfaces: (inv.suggestedSurfaces || []).slice(0, 40),
    warnings: inv.warnings || [],
    note: 'الملف ده هيتنسخ تلقائياً لحزم حكام المهارات في prepare (project-inventory.json). راجع suggestedSurfaces مع المستخدم قبل ما تبني config.',
  }, null, 2));
}

function cmdDismiss(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs dismiss <councilDir> --round 02 --seat img-a --criterion copy_rtl --title "…" --reason "…"  |  dismiss <dir> --round 02 --gate A1 --reason "…"');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  const round = flags.round || state.keptRound;
  if (!round) fail('حدد --round.');
  if (!validRoundId(round)) fail(`--round غير صالح: "${round}" (الأشكال المسموحة: 00، 00b، 01، 02r…).`);
  if (flags.gate) {
    if (!flags.reason) fail('dismiss --gate محتاج --reason موثّق.');
    const gate = readGate(roundDir(dir, round));
    if (!gate) fail(`مفيش بوابة مسجلة للجولة ${round}.`);
    const finding = gateAllFindings(gate).find((f) => norm(f.id) === norm(flags.gate));
    if (!finding) fail(`finding "${flags.gate}" مش موجود في بوابة الجولة ${round}.`);
    state.dismissedGateFindings = state.dismissedGateFindings || [];
    const entry = { round: String(round), id: finding.id, severity: finding.severity, source: finding.source, what: finding.what, reason: String(flags.reason), at: nowIso() };
    state.dismissedGateFindings.push(entry);
    state.updatedAt = nowIso();
    writeJson(pj(dir, 'state.json'), state);
    console.log(JSON.stringify({ ok: true, dismissedGate: entry }, null, 2));
    return;
  }
  if (!flags.seat || !flags.criterion || !flags.title || !flags.reason) fail('محتاج --seat --criterion --title --reason.');
  if (!CRITERIA_KEYS.includes(flags.criterion)) fail('criterion غير معروف.');
  state.dismissedBlockers = state.dismissedBlockers || [];
  state.dismissedBlockers.push({ round: String(round), seat: String(flags.seat), criterion: String(flags.criterion), title: String(flags.title), reason: String(flags.reason), at: nowIso() });
  state.updatedAt = nowIso();
  writeJson(pj(dir, 'state.json'), state);
  console.log(JSON.stringify({ ok: true, dismissed: state.dismissedBlockers[state.dismissedBlockers.length - 1] }, null, 2));
}

function cmdTarget(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs target <councilDir> [--round 03]');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  const round = flags.round || (config.runType === 'review' ? '00' : state.keptRound);
  if (!round) fail('مفيش جولة محفوظة. شغّل noise الأول أو حدد --round.');
  if (!validRoundId(round)) fail(`--round غير صالح: "${round}" (الأشكال المسموحة: 00، 00b، 01، 02r…).`);
  if (config.runType === 'climb' && (state.noise === null || state.noise === undefined) && flags.round !== '00') {
    // allow checking any round only when noise exists (noise = baseline done)
    fail('مفيش ضوضاء محسوبة — شغّل noise الأول.');
  }
  const res = evaluateTarget({ config, state, dir, round });
  writeJson(pj(roundDir(dir, round), 'target.json'), res);
  if (res.achieved) state.status = 'achieved';
  else if (state.status === 'achieved') state.status = 'active';
  if (!res.achieved && config.runType === 'climb' && res.budgetExhausted) {
    const decidedAll = (state.rounds || []).filter((r) => r.role === 'candidate' && r.decided);
    if (decidedAll.length && res.roundsUsed >= config.maxRounds) state.status = 'stopped-budget';
  }
  state.updatedAt = nowIso();
  writeJson(pj(dir, 'state.json'), state);
  console.log(JSON.stringify({ ok: true, ...res, next: res.achieved ? 'الهدف اتحقق! اعمل التقرير النهائي (report).' : res.paused ? '⚠ وقفة إجبارية (جولتين خسارة). اقفل مع المستخدم.' : res.budgetExhausted ? 'السقف خلص. قول للمستخدم إيه اللي لسه ناقص واسأله يكمل ولا لأ.' : 'اشتغل على أضعف المؤشرات في الجولة الجاية.' }, null, 2));
}

function readBehaviorPass(dir, round) {
  const p = pj(roundDir(dir, round), 'behavior-pass.json');
  if (!exists(p)) return null;
  try { return readJsonLoose(p); } catch { return null; }
}

function buildStatus(dir) {
  const { config, state, legacy } = loadCouncil(dir, { allowLegacy: true });
  requireState(state);
  const out = {
    slug: config.slug, title: config.title, runType: config.runType, panel: config.panel, mode: config.mode || 'deep',
    ...(config.mode === 'quick' ? { quickVariant: config.quickVariant } : {}),
    ...(isSuperQuick(config) ? { superQuickJudges: config.superQuickJudges, superQuickSkills: config.superQuickSkills } : {}),
    target: config.target, floor: round1(config.target - config.floorOffset), noise: state.noise,
    workerModel: config.workerModel || null, workerModels: config.workerModels || [],
    captureModel: config.captureModel || null, captureModels: config.captureModels || [],
    keptRound: state.keptRound, consecutiveLosses: state.consecutiveLosses, status: state.status,
    maxRounds: config.maxRounds, roundsUsed: (state.rounds || []).filter((r) => r.role === 'candidate' && r.decided).length,
    rounds: (state.rounds || []).map((r) => ({ round: r.round, role: r.role, complete: !!r.complete, decided: !!r.decided, kept: !!r.kept, outcome: r.outcome || null, headline: r.headline ?? null, delta: r.delta ?? null, behaviorPass: r.behaviorPass || null })),
    dismissedBlockers: state.dismissedBlockers || [],
    report: state.report ? { autoOpen: !!state.report.autoOpen, generatedAt: state.report.generatedAt || null, lastRound: state.report.lastRound || null, path: state.report.path || '' } : null,
    achieved: state.status === 'achieved',
    stage: null, next: null, inProgress: null,
  };
  const finish = (stage, next, extra = {}) => { out.stage = stage; out.next = next; Object.assign(out, extra); return out; };
  if (legacy) {
    out.legacy = true;
    out.legacyRubric = state.rubricVersion || '2.0';
    return finish(
      'legacy-upgrade-needed',
      `المجلس ده قديم (rubric ${out.legacyRubric}). شغّل: council.mjs migrate "${dir}" — ترقية في نفس المكان لـ Rubric 3.0 (Backup للإعدادات/الحالة + Backfill لحكام الشكل العام على أدلة الجولات القديمة بدون إعادة تصوير) وبعدها كمّل عادي من status/report/fixbrief.`,
      { migration: state.migration || null },
    );
  }
  const pendingFromSummary = (sum) => (sum && Array.isArray(sum.pending) && sum.pending.length)
    ? sum.pending.map((p) => `${p.label || p.seat}${p.reason ? ` (${p.reason})` : ''}`).join('، ')
    : '';
  const progressInfo = (round, prog) => ({
    round, phase: prog.phase || 'judging', mode: prog.mode || 'deep',
    ...(prog.quickVariant ? { quickVariant: prog.quickVariant } : {}),
    scores: { done: prog.scores.done, total: prog.scores.total, pending: prog.scores.pending.map((p) => ({ seat: p.seat, label: p.label, reason: p.reason })) },
    compare: { done: prog.compare.done, total: prog.compare.total, pending: prog.compare.pending.map((p) => ({ seat: p.seat, label: p.label })) },
    ...(prog.mode === 'quick' && prog.quickVariant !== 'super' ? { choices: prog.choices, skills: prog.skills, image: prog.image, ...(prog.overall ? { overall: prog.overall } : {}) } : {}),
  });
  const pendingBits = (prog) => {
    const bits = [];
    if (prog.mode === 'quick' && prog.quickVariant !== 'super') {
      if (prog.phase === 'choice') bits.push(`اختيار المهارات لكل مؤشر (مرة واحدة في الجولة): ${prog.choices.pending.map((p) => `${p.label} (${p.reason})`).join('، ')} — وبعد ما يخلصوا شغّل expand`);
      else if (prog.phase === 'expand') bits.push('الاختيارات جاهزة — شغّل expand لتوليد طلبات المهارات المستقلة');
      if (prog.skills.pending.length) bits.push(`طلبات المهارات المستقلة: ${prog.skills.pending.map((p) => `${p.label} (${p.reason})`).join('، ')}`);
      if (prog.image.pending.length) bits.push(`حكام الصور لكل مؤشر: ${prog.image.pending.map((p) => `${p.label} (${p.reason})`).join('، ')}`);
      if (prog.overall && prog.overall.pending.length) bits.push(`حكام الشكل العام: ${prog.overall.pending.map((p) => `${p.label} (${p.reason})`).join('، ')}`);
      return bits.join(' | ');
    }
    if (prog.scores.pending.length) bits.push(`${prog.mode === 'quick' ? 'حكام Super Quick' : 'score'}: ${prog.scores.pending.map((p) => `${p.label} (${p.reason})`).join('، ')}`);
    if (prog.compare.pending.length) bits.push(`${prog.mode === 'quick' ? 'مقارنة A/B (ضمن نفس الطلب)' : 'مقارنة عمياء'}: ${prog.compare.pending.map((p) => p.label).join('، ')}`);
    return bits.join(' | ');
  };

  if (config.runType === 'review') {
    const s00 = readSummary(dir, '00');
    const prog = roundProgress(dir, config, '00');
    if (!s00 && !prog) return finish('review-not-started', 'prepare 00 --evidence <capture> (ثم measure لو فيه أدلة) → شغّل الحكام → ingest 00.');
    if (!s00) {
      const bits = pendingBits(prog);
      return finish('review-judging', `جولة 00 متجهزة وحكامها لسه: كمّل الحكام الناقصين${bits ? ` (${bits})` : ''} وبعدين ingest 00.`, { inProgress: progressInfo('00', prog) });
    }
    if (!s00.complete) {
      const progNow = roundProgress(dir, config, '00') || prog;
      const bits = progNow ? pendingBits(progNow) : '';
      const pend = pendingFromSummary(s00);
      return finish('review-judging', `نتيجة 00 ناقصة: كمّل الحكام الناقصين${bits ? ` (${bits})` : (pend ? ` (${pend})` : '')} واعمل ingest 00 تاني.`, { inProgress: progNow ? progressInfo('00', progNow) : { round: '00', phase: 'judging', summaryPending: s00.pending || [] } });
    }
    const bp = readBehaviorPass(dir, '00');
    if (config.requireBehaviorPass !== false && (!bp || bp.status !== 'pass')) {
      if (!bp) return finish('review-behavior', 'سجّل behavior 00 --file checks.json (أو اضبط requireBehaviorPass:false) وبعدها report.');
      return finish('review-behavior-failed', 'Behavior pass للجولة 00 نتيجته fail — صلّح العيب وسجّله تاني، وبعدها report.');
    }
    try { out.achieved = !!evaluateTarget({ config, state, dir, round: '00' }).achieved; } catch { /* ignore */ }
    return finish('review-report', 'اعمل report وبلّغ المستخدم بالنتائج (وضع مراجعة — بدون تعديل كود).');
  }

  // climb — baseline phase
  if (state.noise === null || state.noise === undefined) {
    const s00 = readSummary(dir, '00');
    if (!s00) {
      const prog = roundProgress(dir, config, '00');
      if (!prog) return finish('baseline-00-not-started', 'صوّر أدلة الأساس ثم prepare 00 --evidence <capture/r00> → شغّل الحكام → ingest 00.');
      const bits = pendingBits(prog);
      return finish('baseline-00-judging', `الأساس 00 متجهز وحكامه لسه: كمّل شغّل الحكام${bits ? ` (${bits})` : ''} ثم ingest 00.`, { inProgress: progressInfo('00', prog) });
    }
    if (!s00.complete) {
      const progNow = roundProgress(dir, config, '00');
      const bits = progNow ? pendingBits(progNow) : '';
      const pend = pendingFromSummary(s00);
      return finish('baseline-00-judging', `نتيجة الأساس 00 ناقصة: كمّل الحكام الناقصين${bits ? ` (${bits})` : (pend ? ` (${pend})` : '')} واعمل ingest 00 تاني.`, { inProgress: progNow ? progressInfo('00', progNow) : { round: '00', phase: 'judging', summaryPending: s00.pending || [] } });
    }
    const s00b = readSummary(dir, '00b');
    if (!s00b) {
      const progB = roundProgress(dir, config, '00b');
      if (!progB) return finish('baseline-00b-not-started', 'شغّل prepare 00b (نفس أدلة 00 بالحرف، بدون --evidence) → جلسات حكام جديدة → ingest 00b → noise.');
      const bits = pendingBits(progB);
      return finish('baseline-00b-judging', `الأساس 00b متجهز وحكامه لسه: كمّل شغّل الحكام${bits ? ` (${bits})` : ''} ثم ingest 00b ثم noise.`, { inProgress: progressInfo('00b', progB) });
    }
    if (!s00b.complete) {
      const progNow = roundProgress(dir, config, '00b');
      const bits = progNow ? pendingBits(progNow) : '';
      const pend = pendingFromSummary(s00b);
      return finish('baseline-00b-judging', `نتيجة 00b ناقصة: كمّل الحكام الناقصين${bits ? ` (${bits})` : (pend ? ` (${pend})` : '')} واعمل ingest 00b ثم noise.`, { inProgress: progNow ? progressInfo('00b', progNow) : { round: '00b', phase: 'judging', summaryPending: s00b.pending || [] } });
    }
    return finish('noise-pending', 'الأساس 00 و 00b كاملين — شغّل noise <dir> لحساب هامش الضوضاء.');
  }

  // climb — noise ready: resume any prepared candidate round that was not decided yet
  const roundsDir = pj(dir, 'rounds');
  const diskCandidates = exists(roundsDir)
    ? fs.readdirSync(roundsDir).map((n) => { const m = n.match(/^round-(.+)$/); return m ? m[1] : null; })
      .filter((r) => r && validRoundId(r) && r !== '00' && r !== '00b')
    : [];
  const inflight = diskCandidates
    .filter((r) => exists(pj(roundDir(dir, r), 'round.json')) && !exists(pj(roundDir(dir, r), 'decision.json')))
    .sort((a, b) => orderKey(b) - orderKey(a))[0] || null;
  if (inflight) {
    const r = inflight;
    const prog = roundProgress(dir, config, r);
    const summary = readSummary(dir, r);
    if (prog) {
      const bits = pendingBits(prog);
      if (bits) {
        return finish('candidate-judging', `الجولة ${r} لسه ناقصة: كمّل الحكام الناقصين (${bits}) وبعدين ingest ${r}.`, { inProgress: progressInfo(r, prog) });
      }
    }
    if (!summary || !summary.complete) {
      const pend = pendingFromSummary(summary);
      return finish('candidate-ingest', `ردود الجولة ${r} جاهزة — اعمل ingest ${r}${pend ? ` (ناقص: ${pend})` : ''} ثم decide ${r}.`, { inProgress: prog ? progressInfo(r, prog) : { round: r, phase: 'ingest' } });
    }
    return finish('candidate-decide', `الجولة ${r} نتايجها كاملة — اعمل decide ${r} --changes "…" (ثم behavior/target).`, { inProgress: { round: r, phase: 'decide' } });
  }

  // climb — nothing in flight: inspect the kept round and remaining budget
  const keptRound = state.keptRound || '00';
  const keptSum = readSummary(dir, keptRound);
  if (!keptSum || !keptSum.complete) return finish('kept-summary-missing', `summary الجولة المحفوظة ${keptRound} مش موجود/ناقص — راجع المجلد أو أعد ingest ${keptRound}.`);
  let t = null;
  try { t = evaluateTarget({ config, state, dir, round: keptRound }); } catch { /* ignore */ }
  out.achieved = !!(t && t.achieved);
  if (t && t.achieved) return finish('achieved', 'الهدف متحقق — اعمل report وبلّغ المستخدم (أو أعد توليد التقرير لو موجود).');
  if (t && t.paused) return finish('paused', '⚠ وقفة إجبارية: جولتين خسارة. اقفل مع المستخدم واقترح خطة جديدة.');
  if (t && t.budgetExhausted) return finish('budget-exhausted', 'السقف خلص من غير تحقيق الهدف — اعمل report نهائي وقول اللي فاضل.');
  const bp = readBehaviorPass(dir, keptRound);
  // Baseline 00 is never "kept" by a candidate decision, so its Behavior pass isn't required to start round 01.
  if (keptRound !== '00' && config.requireBehaviorPass !== false && (!bp || bp.status !== 'pass')) {
    if (!bp) return finish('behavior-pending', `سجّل Behavior pass للجولة المحفوظة ${keptRound}: behavior <dir> ${keptRound} --file checks.json ثم target <dir>، وبعدها report لو الهدف اتحقق.`);
    return finish('behavior-failed', `Behavior pass للجولة ${keptRound} نتيجته ${bp.status} — لازم يتعالج (إصلاح في الجولة الجاية أو revert موثّق) قبل ما الهدف يتحقق.`);
  }
  const nextR = String(out.roundsUsed + 1).padStart(2, '0');
  const superTail = isSuperQuick(config)
    ? `شغّل حكام Super Quick (نداء لكل حاكم شامل — ${activeSeats(config).length} نداء${activeSeats(config).length === 1 ? '' : ' لكل تقييم'}، والصور بتقارن A/B جوه نفس الطلب)`
    : 'شغّل الحكام (score + compare)';
  return finish('next-round', `ولّد worker prompt: fixbrief <dir> ${keptRound} --worker <label> (ابعته كامل للـ worker) → نفّذ الإصلاحات وتحقق من معايير القبول → صوّر النسخة الجديدة للجولة ${nextR} ثم prepare <dir> ${nextR} --evidence <capture> → ${superTail} → ingest ${nextR} → decide ${nextR}.`);
}

function cmdStatus(pos) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs status <councilDir>');
  console.log(JSON.stringify(buildStatus(dir), null, 2));
}

function cmdCouncils(pos) {
  const rootArg = path.resolve(pos[1] || process.cwd());
  let councilsRoot = pj(rootArg, '.oumara', 'ui-rating');
  if (!exists(councilsRoot) && exists(pj(rootArg, 'config.json'))) councilsRoot = path.dirname(rootArg);
  const councils = [];
  if (exists(councilsRoot)) {
    for (const entry of fs.readdirSync(councilsRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const d = pj(councilsRoot, entry.name);
      if (!exists(pj(d, 'state.json')) && !exists(pj(d, 'config.json'))) continue;
      try {
        const st = buildStatus(d);
        const stRaw = readJsonLoose(pj(d, 'state.json'));
        const reportPath = pj(d, 'report', 'index.html');
        councils.push({
          dir: d, slug: st.slug, title: st.title, runType: st.runType, panel: st.panel,
          status: st.status, achieved: !!st.achieved, stage: st.stage, keptRound: st.keptRound,
          roundsUsed: st.roundsUsed, maxRounds: st.maxRounds, noise: st.noise,
          updatedAt: stRaw.updatedAt || null, createdAt: stRaw.createdAt || null,
          hasReport: exists(reportPath), report: exists(reportPath) ? reportPath : null,
          ...(st.legacy ? { legacy: true, legacyRubric: st.legacyRubric || '2.0' } : {}),
          inProgress: st.inProgress || null, next: st.next,
        });
      } catch (e) {
        councils.push({ dir: d, error: (e && e.message) || String(e) });
      }
    }
  }
  councils.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  console.log(JSON.stringify({
    ok: true, projectRoot: rootArg, councilsRoot, count: councils.length, councils,
    question: councils.length
      ? 'لقيت شغل قديم للمشروع ده. اسأل المستخدم قبل أي حاجة: «عايز تكمّل على القديم، ولا تمسح القديم وتبدأ من الأول، ولا تسيب القديم وتعمل نسخة جديدة؟» لو اختار يكمل: شغّل status <dir> وكمّل من next بالظبط. لو مسح: بعد موافقة صريحة استخدم reset <dir> --yes أو init <dir> --config <file> --force. لو نسخة جديدة: استخدم init <dir> --config <file> --new-copy. ممنوع تمسح أو تعيد التهيئة من غير رد صريح.'
      : null,
  }, null, 2));
}

function cmdReset(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs reset <councilDir> --yes');
  if (!exists(dir)) fail(`المجلد مش موجود: ${dir}`);
  const looksCouncil = exists(pj(dir, 'state.json'));
  if (!looksCouncil) fail('المجلد ده مش مجلس (مفيش state.json) — مش هيتحذف.');
  const stats = dirStats(dir);
  if (flags.yes !== true) fail(`إعادة التهيئة من الأول بتمسح المجلس كله (${stats.files} ملف — ${fmtBytes(stats.bytes)}) في ${dir}: الإعدادات والجولات والحكام والتقرير والصور. محتاج موافقة صريحة من المستخدم: استخدم reset <dir> --yes. اعرض عليه الحجم والمكان والعدد قبل ما يسأل.`);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(JSON.stringify({
    ok: true, removed: { dir, files: stats.files, bytes: stats.bytes, human: fmtBytes(stats.bytes) },
    note: 'اتمسح المجلس بالكامل. جهّز الإعدادات وابدأ من الأول بـ init.',
  }, null, 2));
}

// ---------------------------------------------------------------------------
// doctor
// ---------------------------------------------------------------------------
function cmdDoctor(pos, flags) {
  const home = process.env.USERPROFILE || process.env.HOME || '';
  const skillRoots = [
    pj(home, '.claude', 'skills'), pj(home, '.agents', 'skills'), pj(home, '.codex', 'skills'),
    pj(home, '.opencode', 'skills'), pj(home, '.config', 'opencode', 'skills'),
  ];
  const installed = {};
  for (const root of skillRoots) {
    if (!exists(root)) continue;
    for (const name of fs.readdirSync(root)) {
      if (exists(pj(root, name, 'SKILL.md'))) (installed[name] = installed[name] || []).push(root);
    }
  }
  const available = BENCH_SKILLS.filter((s) => installed[s]);
  const missing = BENCH_SKILLS.filter((s) => !installed[s]);
  const templateMissing = ['brief-template.md', 'compare-brief-template.md', 'judge-score-image.md', 'judge-score-skill.md', 'judge-compare-image.md', 'judge-quick-choice.md', 'judge-quick-skill.md', 'judge-super-image.md', 'judge-overall.md']
    .filter((f) => !exists(pj(ASSETS_DIR, f)));
  const reportDistOk = exists(pj(SKILL_DIR, 'report-app', 'dist', 'index.html'));
  const seatRecommended = {
    craft: ['ui-polish', 'design-tokens', 'ui-ux-pro-max', 'unslop', 'impeccable'],
    behavior: ['ux-check', 'ui-ux-active', 'ui-ux-passive', 'motion', 'review-animations'],
    arabic: ['arabic-ui', 'rtl-ui', 'dualkit-rtl-layout', 'dualkit-type-pairing', 'ux-writing', 'dualkit-bilingual-copy', 'taste-copywriting'],
    access: ['mobile-native', 'web-design-guidelines', 'allyward', 'break-ui', 'ui-ux-pro-max'],
  };
  const suggested = {}, suggestedMissing = {};
  for (const [seat, list] of Object.entries(seatRecommended)) {
    suggested[seat] = list.filter((s) => installed[s]);
    suggestedMissing[seat] = list.filter((s) => !installed[s]);
  }
  const referenceSkills = ['oumara-visual-references', 'awesome-design-md', 'diagram-design', 'find-skills', 'icons8', 'ouch', 'asset-check'].filter((s) => installed[s]);
  const workflowAvailable = WORKFLOW_SKILLS.filter((s) => installed[s]);
  const workflowMissing = WORKFLOW_SKILLS.filter((s) => !installed[s]);
  const imp = findImpeccable();
  const out = {
    node: process.version, nodeOk: Number(process.versions.node.split('.')[0]) >= 18,
    skillDir: SKILL_DIR, templatesMissing: templateMissing, reportDistOk,
    requiredSkills: {
      impeccable: {
        required: true, minVersion: IMPECCABLE_MIN_VERSION, installed: imp.installed, version: imp.version,
        engine: imp.engine, path: imp.path, ok: imp.ok,
        ...(imp.ok ? {} : { hint: imp.installed ? 'شغّل npx impeccable update للوصول للحد الأدنى (بعد موافقة المستخدم).' : 'ثبّت impeccable بالأمر الرسمي npx impeccable install (بعد موافقة المستخدم).' }),
      },
    },
    impeccableOk: imp.ok,
    benchAvailable: available, benchMissing: missing,
    suggestedSeats: suggested,
    suggestedSeatsMissing: suggestedMissing,
    referenceSkills,
    workflowSkills: workflowAvailable,
    workflowMissing,
    installHint: 'ممنوع تثبيت أي حاجة من غير موافقة صريحة. impeccable إجبارية لأي مجلس فيه لجنة مهارات (الحد الأدنى ' + IMPECCABLE_MIN_VERSION + '). لو المستخدم وافق: استخدم find-skills أو الأمر الرسمي npx impeccable install/update، وبعدها أعد doctor. لو رفض، كمّل بلجنة صور فقط أو استخدم مهارة متاحة بديلة.',
  };
  console.log(JSON.stringify(out, null, 2));
}

// ---------------------------------------------------------------------------
// fixbrief — compile a complete, self-contained worker execution prompt from a judged round.
// Why: workers are the ones who actually move scores. A hand-written summary drops judge notes,
// measurable failures, gate findings and past attempts, so rounds look flat. This command embeds
// every relevant note/suggestion/evidence/acceptance hint into the worker prompt itself.
// ---------------------------------------------------------------------------
const FIX_SKILL_ROUTE = {
  overall_look: ['impeccable'],
  layout: ['ui-polish', 'design-tokens', 'ui-ux-pro-max', 'unslop', 'awesome-design-md', 'no-ui-slop', 'impeccable'],
  typography: ['ui-polish', 'ui-ux-pro-max', 'dualkit-type-pairing', 'unslop', 'awesome-design-md', 'no-ui-slop', 'impeccable'],
  color_theme: ['ui-polish', 'design-tokens', 'ui-ux-pro-max', 'unslop', 'awesome-design-md', 'no-ui-slop', 'impeccable'],
  consistency: ['ui-polish', 'design-tokens', 'ui-ux-pro-max', 'unslop', 'awesome-design-md', 'no-ui-slop', 'impeccable'],
  behavior: ['ux-check', 'ui-ux-active', 'ui-ux-passive', 'motion', 'break-ui', 'impeccable'],
  affordance: ['ux-check', 'ui-ux-active', 'impeccable'],
  copy_rtl: ['arabic-ui', 'rtl-ui', 'ux-writing', 'taste-copywriting', 'unslop', 'dualkit-rtl-layout', 'dualkit-bilingual-copy', 'dualkit-type-pairing', 'impeccable'],
  a11y: ['allyward', 'allyward-browser-audit', 'web-design-guidelines', 'mobile-native', 'impeccable'],
  responsive: ['mobile-native', 'break-ui', 'impeccable'],
};
const FIX_ACCEPTANCE_HINTS = {
  overall_look: 'ديزاين سيستم متماسك على الصفحات الكاملة: التوكنز والثيمات والعناصر المشتركة (هيدر/تنقل/فوتر/أزرار/حقول/كروت/حوارات) متسقة عبر الصفحات والمقاسات والثيمات؛ راجع لقطات كاملة + كود؛ متخصمش عيب عنصر واحد مرتين.',
  layout: 'تخطيط وتسلسل بصري واضحان: أولوية بصرية وعنصر مسيطر لكل شاشة/حالة، محاذاة وإيقاع مسافات متسق، مفيش تراكب/قص/زحمة، وتخطيط سليم عبر كل المقاسات المذكورة في النطاق (راجع anchors في الـ rubric).',
  typography: 'سلم أحجام/أوزان واضح، قراءة عربي مريحة، line-height مناسب، مفيش قص/overflow للنص الطويل أو الإنجليزي، وأصغر خط ≥ 12px.',
  color_theme: 'قِس التباين فعليًا: نص عادي ≥ 4.5:1، نص كبير/رسوم وحدود بصرية ≥ 3:1، في كل الثيمات المذكورة؛ ومفيش ألوان hard-coded متجاهلة التوكنز.',
  consistency: 'نفس العنصر بنفس الشكل/السلوك عبر الشاشات؛ توكنز بدل قيم متفرقة؛ `detect` قبل/بعد يوضح انخفاض المخالفات.',
  behavior: 'اختبر التفاعلات فعليًا (hover/press/focus/disabled، تأكيد/Undo/فشل/retry، حركة/انقطاع، نصوص طويلة/empty/error) مش بالقراءة بس.',
  affordance: 'كل إجراء قابل للضغط شكله/تسميته/دوره واضح؛ التنقل/الإغلاق/Escape/focus-visible شغالين؛ مفيش خطوات أو خيارات غامضة.',
  copy_rtl: 'RTL/LTR مضبوطين في كل العناصر مش النصوص بس (الهيكل/السايدبار/الهيدر، التنقل والـ tabs، الأزرار والأيقونات الاتجاهية، الفورمز بكل أنواعها، الجداول وترتيب الأعمدة ومحاذاة الأرقام، الطبقات وتموضعها، الشارتات، السلايدر/CompareSlider/الكيبورد، المحتوى المختلط bidi والـ chips dir=auto، logical CSS بدل left/right، والحالات/المقاسات/الثيمات + parity RTL↔LTR)، ومفيش تسريب لغة/نص مقصوص/ترجمة ناقصة. راجع references/rtl-audit.md واختبر فعليًا (DOM/هندسة/كيبورد/لقطات).',
  a11y: 'تحقق فعلي/آلي: تباين، اسم لكل عنصر تحكم، ترتيب عناوين منطقي، focus visible وترتيب tab، aria للعناصر المخصصة، أهداف لمس ≥ 44px، ومفيش scroll أفقي على الموبايل.',
  responsive: 'اختبر كل المقاسات في النطاق وإعادة تدفق 200% للنص: صفر overflow أفقي على مستوى الصفحة، والجداول/الخرائط تفضل مقروءة وقابلة للتفاعل.',
};
function rubricByCriterion() {
  const text = readRef('rubric.md');
  const out = {};
  let cur = null, buf = [];
  const close = () => { if (cur) { out[cur] = buf.join('\n').trim(); cur = null; buf = []; } };
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^##\s+\d+\)\s+`([a-z_]+)`/);
    if (m) { close(); cur = m[1]; continue; }
    if (cur && /^---\s*$/.test(line.trim())) { close(); continue; }
    if (cur) buf.push(line);
  }
  close();
  return out;
}
function collectRoundFeedback({ dir, config, state, round }) {
  const rd = roundDir(dir, round);
  const roundMeta = exists(pj(rd, 'round.json')) ? readJsonLoose(pj(rd, 'round.json')) : null;
  const summary = readSummary(dir, round);
  if (!summary) fail(`مفيش summary للجولة ${round}. اعمل ingest الأول.`);
  const target = config.target;
  const floor = round1(config.target - config.floorOffset);
  const rubricMap = rubricByCriterion();
  const indicators = summary.indicators || {};
  const crits = {};
  for (const c of CRITERIA) {
    const ind = indicators[c.key] || {};
    crits[c.key] = {
      key: c.key, name: c.ar, rubric: rubricMap[c.key] || '',
      mean: ind.mean ?? null, min: ind.min ?? null, max: ind.max ?? null, spread: ind.spread ?? null,
      notes: [], notesSeen: new Set(), suggestions: [], suggMap: new Map(),
      evidence: new Set(), blockers: [], scorers: 0,
    };
  }
  const globalTopFixes = new Map();
  const patternGaps = [];
  for (const b of summary.blockers || []) {
    const cd = crits[b.criterion];
    if (cd) cd.blockers.push({ title: b.title || '', where: b.where || '', why: b.why || '' });
  }
  const jd = pj(rd, 'judges');
  if (exists(jd)) {
    for (const f of fs.readdirSync(jd).filter((x) => x.endsWith('.json')).sort()) {
      let d;
      try { d = readJsonLoose(pj(jd, f)); } catch { continue; }
      d = normalizeLegacyJudgeDetail(d, config);
      for (const fx of d.topFixes || []) {
        const text = String(fx || '').trim();
        const nk = normAr(text);
        if (text && nk && !globalTopFixes.has(nk)) globalTopFixes.set(nk, text);
      }
      for (const pg of d.patternGaps || []) {
        if (!pg || typeof pg !== 'object') continue;
        patternGaps.push({
          seat: d.seat || '', patternId: String(pg.patternId || 'custom').trim(), title: String(pg.title || '').trim(),
          status: String(pg.status || 'missing'), where: String(pg.where || '').trim(), why: String(pg.why || '').trim(),
          suggestion: String(pg.suggestion || '').trim(), severity: String(pg.severity || 'P2'), indicator: String(pg.indicator || 'overall_look'),
        });
      }
      for (const [k, entry] of Object.entries(d.scores || {})) {
        const cd = crits[k];
        if (!cd || !entry || typeof entry !== 'object') continue;
        const parts = Array.isArray(entry.bySkill) && entry.bySkill.length ? entry.bySkill : [entry];
        for (const p of parts) {
          if (!p || typeof p !== 'object') continue;
          if (typeof p.score === 'number') cd.scorers++;
          const note = String(p.note || '').trim();
          const sug = String(p.suggestion || '').trim();
          const ev = Array.isArray(p.evidence) ? p.evidence.map((x) => String(x).trim()).filter(Boolean) : [];
          if (note) {
            const nk = normAr(note);
            const found = cd.notes.find((n) => normAr(n.text) === nk);
            if (found) {
              found.times++;
              found.evidence = [...new Set([...found.evidence, ...ev])];
            } else {
              cd.notesSeen.add(nk);
              cd.notes.push({ text: note, score: p.score ?? null, confidence: p.confidence || '', evidence: ev, times: 1 });
            }
          }
          if (sug) {
            const sk = normAr(sug);
            if (sk) {
              if (cd.suggMap.has(sk)) {
                const s = cd.suggMap.get(sk);
                s.count++;
                s.evidence = [...new Set([...s.evidence, ...ev])];
              } else {
                cd.suggMap.set(sk, { text: sug, count: 1, evidence: [...new Set(ev)] });
              }
            }
          }
          for (const e of ev) cd.evidence.add(e);
        }
      }
    }
  }
  for (const c of CRITERIA) {
    const cd = crits[c.key];
    cd.suggestions = [...cd.suggMap.values()].sort((a, b) => b.count - a.count || b.text.length - a.text.length);
    delete cd.suggMap;
    delete cd.notesSeen;
  }
  // Gate
  const gateRaw = readGate(rd);
  let gate = null;
  if (gateRaw) {
    const all = gateAllFindings(gateRaw).map((f) => ({
      id: f.id, severity: f.severity, source: f.source,
      ...(f.heuristic !== undefined ? { heuristic: f.heuristic } : {}),
      ...(f.dimension !== undefined ? { dimension: f.dimension } : {}),
      where: f.where || '', what: f.what || '', fix: f.fix || '', overridden: f.overridden === true,
    }));
    gate = {
      auditScore: gateRaw.audit ? gateRaw.audit.score : null,
      critiqueScore: gateRaw.critique ? gateRaw.critique.score : null,
      dimensions: (gateRaw.audit && gateRaw.audit.dimensions) || [],
      heuristics: (gateRaw.critique && gateRaw.critique.heuristics) || [],
      findings: all.filter((f) => !f.overridden),
      overridden: all.filter((f) => f.overridden),
      detect: gateRaw.detect || null,
    };
  }
  // Measured evidence (failures/warnings first; keep raw data out of the prompt)
  const measured = [];
  const mdDir = pj(rd, 'measured');
  if (exists(mdDir)) {
    for (const f of fs.readdirSync(mdDir).filter((x) => x.endsWith('.json')).sort()) {
      try {
        const env = readJsonLoose(pj(mdDir, f));
        const data = env.data && typeof env.data === 'object' ? env.data : {};
        measured.push({
          kind: env.kind || f.replace(/\.json$/, ''),
          source: env.source || data.source || '',
          summary: env.summary || data.summary || '',
          checks: Array.isArray(data.checks) ? data.checks : [],
          measurements: Array.isArray(data.measurements) ? data.measurements : [],
          file: `rounds/round-${round}/measured/${f}`,
        });
      } catch { /* ignore unreadable */ }
    }
  }
  const behaviorPass = readBehaviorPass(dir, round);
  // Previous decided candidate rounds (so workers don't repeat reverted attempts)
  const prevRounds = [];
  for (const r of state.rounds || []) {
    if (r.role !== 'candidate' || !r.decided) continue;
    if (orderKey(r.round) >= orderKey(round)) continue;
    const decPath = pj(roundDir(dir, r.round), 'decision.json');
    const dec = exists(decPath) ? readJsonLoose(decPath) : null;
    prevRounds.push({
      round: r.round, outcome: r.outcome || (r.kept ? 'keep' : 'revert'),
      changes: r.changes || (dec && dec.changes) || '', note: r.note || (dec && dec.note) || '',
      delta: r.delta ?? null, reasons: (dec && dec.reasons) || [],
    });
  }
  // Inventory + project scripts
  let inventory = null;
  if (exists(pj(dir, 'inventory.json'))) { try { inventory = readJsonLoose(pj(dir, 'inventory.json')); } catch { inventory = null; } }
  let scripts = inventory && inventory.scripts && typeof inventory.scripts === 'object' ? inventory.scripts : null;
  const root = (config.project && config.project.root) || '';
  if ((!scripts || !Object.keys(scripts).length) && root && exists(pj(root, 'package.json'))) {
    try {
      const pkg = readJsonLoose(pj(root, 'package.json'));
      if (pkg.scripts && typeof pkg.scripts === 'object') scripts = pkg.scripts;
    } catch { /* ignore */ }
  }
  return {
    round, role: (roundMeta && roundMeta.role) || summary.role,
    mode: config.mode || 'deep', quickVariant: config.quickVariant || null, panel: config.panel,
    title: config.title || '', productBrief: config.productBrief || '',
    target, floor, noise: state.noise, headline: summary.headline, panels: summary.panels,
    complete: summary.complete, criteria: crits, topFixes: [...globalTopFixes.values()].slice(0, 12),
    patternGaps, blockers: summary.blockers || [], gaps: summary.gaps || [],
    gate, measured, behaviorPass, prevRounds, inventory, scripts: scripts || {}, projectRoot: root,
    packageManager: (inventory && inventory.packageManager) || '',
    scope: config.scope || {}, protected: config.protected || [], overrides: config.overrides || [],
  };
}
function buildFixbriefPrompt({ feedback, criteriaKeys, workerLabel, round, commitPolicy, role, patternDecisions }) {
  const fb = feedback;
  const isLead = role === 'overall-lead';
  const patt = patternDecisions || { approved: [], pending: [], rejected: [] };
  const relevantPattern = (p) => isLead || criteriaKeys.includes(p.indicator);
  const approvedPatterns = (patt.approved || []).filter(relevantPattern);
  const pendingPatterns = (patt.pending || []).filter(relevantPattern);
  const allRows = CRITERIA_KEYS.map((k) => fb.criteria[k]).filter(Boolean);
  const rankedAll = allRows.slice().sort((a, b) => (a.mean ?? 99) - (b.mean ?? 99));
  const rankOf = (k) => rankedAll.findIndex((c) => c.key === k) + 1;
  const rows = criteriaKeys.map((k) => fb.criteria[k]).filter(Boolean).sort((a, b) => {
    if (isLead) {
      if (a.key === OVERALL_KEY && b.key !== OVERALL_KEY) return -1;
      if (b.key === OVERALL_KEY && a.key !== OVERALL_KEY) return 1;
    }
    return (a.mean ?? 99) - (b.mean ?? 99) || criteriaKeys.indexOf(a.key) - criteriaKeys.indexOf(b.key);
  });
  const strong = allRows.filter((c) => c.mean !== null).sort((a, b) => b.mean - a.mean).slice(0, 3);
  const modeLabel = fb.mode === 'quick' ? (fb.quickVariant === 'super' ? 'Super Quick' : 'Quick') : 'Deep';
  const fmtScore = (v) => (v === null || v === undefined ? '—' : String(round1(v)).replace(/\.0$/, '.0'));
  const L = [];
  const push = (...lines) => { for (const x of lines) L.push(x); };
  const scope = fb.scope || {};
  const fixLabel = `جولة ${round} — ${workerLabel}`;

  push(isLead
    ? `# 🎯 Overall Look Lead — Worker Execution Prompt (${fixLabel})`
    : `# 🎯 Worker Execution Prompt — OUMARA UI & UX Rating (${fixLabel})`, '');
  push('## 🎯 الهدف (Goal)');
  if (isLead) {
    push(`أنت **Overall Look Lead** — مرحلة التنفيذ النهائية **بعد الـ workers العاديين** في مرحلة إصلاح جولة ${round} على المشروع \`${fb.projectRoot || '(project root)'}\`. مهمتك مراجعة شاملة أخيرة بمنظور **الشكل العام (overall_look — الوزن ×2)**:`, '');
    push('1. راجع تعديلات الـ workers الحالية الأول (`git status` / `git diff` / آخر commits) وحافظ على الشغل الناجح منهم ومتكررهوش.');
    push('2. استخدم **impeccable فقط** (مفيش مهارات تخصصية تانية) + صور الصفحات الكاملة + دراسة كود عميقة + ملاحظات كل المؤشرات تحت.');
    push('3. افتح التطبيق الشغال (أو شغّله) وتصفح **الصفحات الأساسية كاملة** والعناصر المشتركة في النطاق، وصوّر بنفسك (full-page + عناصر مشتركة) قبل/بعد؛ **أي حاجة ظاهرة في الصورة/الصفحة دوّر عليها في الكود وصلّحها**.');
    push('4. ركّز على: تماسك الديزاين سيستم والعناصر المشتركة (هيدر/تنقل/فوتر/أزرار/حقول/كروت/حوارات/جداول/أيقونات/شارات)، التوكنز والثيمات، التماسك البصري الشامل بين الصفحات والحالات، واللمسة النهائية؛ ونفّذ إصلاحات `overall_look` + اللي يخلي باقي المؤشرات متفقة بصريًا.');
    push('5. احترم `protected`/`overrides` والنطاق، واعمل commits محلية مستقلة لكل إصلاح، وحقّق كل إصلاح فعليًا (لقطة/قياس/فحص) قبل التسليم.');
    push('6. سلّم جدول (إصلاح → ملفات → commit → تحقق) + Checklist Done/Not done + ملخص اللقطات/الفحوصات اللي عملتها. **متعتبرش نفسك خلصت قبل ما كل بند يبقى Done أو Not done + السبب.**', '');
  } else {
    push(`نفّذ كل الإصلاحات المطلوبة في البرومت ده على المشروع \`${fb.projectRoot || '(project root)'}\` على الأسطح المصرّح بها، بحيث:`, '');
    push('1. كل بند في «الأولويات القصوى» و«المهام لكل مؤشر» يتنفذ بالكامل — مش ملخص ولا جزء منه.');
    push('2. كل معيار قبول يتحقق فعليًا بفحص مباشر (DOM/Computed style/قياس/سلوك/اختبار/لقطة) — مش تقدير.');
    push('3. أوامر التحقق المتاحة (build/typecheck/lint/test) تنجح بعد التعديل.');
    push('4. مفيش regression في المؤشرات القوية المذكورة تحت، وممنوع لمس `protected`/`overrides` أو أي حاجة برّه النطاق.');
    push('5. سلّم جدول (إصلاح → ملفات → commit → تحقق) + Checklist Done/Not done في آخر ردك. **متعتبرش نفسك خلصت قبل ما كل بند يبقى Done أو مكتوب صراحةً Not done + السبب.**', '');
  }

  // 0) top priorities
  push('## 0) الأولويات القصوى — ابدأ من هنا');
  const topGate = (fb.gate ? fb.gate.findings : []).slice().sort((a, b) => String(a.severity).localeCompare(String(b.severity)) || String(a.id).localeCompare(String(b.id)));
  const gateP0P1 = topGate.filter((f) => ['P0', 'P1'].includes(f.severity));
  let pr = 0;
  if (gateP0P1.length) {
    push('### بوابة الجودة — P0/P1 (لازم تتحل أو تُستبعد بسبب موثّق):');
    for (const f of gateP0P1) {
      pr++;
      push(`- [ ] ${pr}. **[${f.severity} ${f.id} — ${f.source}]** ${f.what}${f.where ? ` — where: \`${f.where}\`` : ''}${f.fix ? ` — fix: ${f.fix}` : ''}`);
    }
    push('');
  }
  if ((fb.blockers || []).length) {
    push('### Blockers من الحكام (مشاكل حرجة — التفاصيل الكاملة تحت مع كل مؤشر):');
    for (const b of fb.blockers) {
      if (!criteriaKeys.includes(b.criterion)) continue;
      pr++;
      push(`- [ ] ${pr}. **[blocker — ${b.criterion}]** ${b.title}${b.where ? ` — where: \`${b.where}\`` : ''}`);
    }
    push('');
  }
  if (!pr) push(isLead
    ? 'مفيش P0/P1 ولا blockers في الجولة دي — نفّذ مراجعة الشكل العام الشاملة تحت (overall_look أولاً) ثم الباقي.'
    : 'مفيش P0/P1 ولا blockers في الجولة دي — نفّذ مهام المؤشرات تحت بالترتيب من الأضعف للأقوى.', '');
  push((isLead ? '**ترتيب المؤشرات (الشكل العام أولاً ثم الباقي من الأضعف للأقوى):** ' : '**ترتيب المؤشرات في نطاقك (من الأضعف للأقوى):** ') + rows.map((c) => `\`${c.key}\` ${fmtScore(c.mean)}${c.key === OVERALL_KEY ? ' (×2)' : ''}`).join(' → '));
  if (strong.length) push(`**مؤشرات قوية — حافظ عليها ومتكسرش حاجة فيها:** ` + strong.map((c) => `\`${c.key}\` ${fmtScore(c.mean)}`).join('، '));
  push('');

  // 0b) user-approved UI pattern library fixes (from Grilling decisions)
  if (approvedPatterns.length) {
    push('## 0ب) إصلاحات مكتبة الأنماط المعتمدة من المستخدم — نفّذها في الجولة دي');
    push('> دي مقترحات من مراجعة **مكتبة أنماط الواجهات** (أماكن متعارف عليها/سلوكيات قياسية) ووافق عليها المستخدم في جولة Grilling. نفّذها بالكامل ضمن النطاق.');
    for (const p of approvedPatterns) {
      push(`- [ ] **${p.title}** — \`${p.patternId}\` (${p.status}, ${p.severity}, مؤشر: \`${p.indicator}\`)${p.where ? ` — where: \`${p.where}\`` : ''}${p.why ? ` — why: ${p.why}` : ''}${p.suggestion ? ` — المطلوب: ${p.suggestion}` : ''}`);
    }
    push('');
  }
  if (pendingPatterns.length) {
    push('## 0ج) مقترحات مكتبة أنماط لسه بانتظار موافقة المستخدم — ممنوع تنفيذها في الجولة دي');
    for (const p of pendingPatterns) push(`- ${p.title} (\`${p.patternId}\`${p.indicator ? ` · ${p.indicator}` : ''}) — بانتظار قرار المستخدم`);
    push('');
  }

  // 1) project & scope
  push('## 1) المشروع والنطاق (اقرأه قبل أي تعديل)');
  push(`- **PROJECT_ROOT:** \`${fb.projectRoot || ''}\``);
  push(`- **COUNCIL_DIR (للأدلة read-only فقط):** \`${fb.councilDir || ''}\``);
  push(`- **العنوان/المنتج:** ${fb.title} — ${fb.productBrief}`);
  const stackBits = [];
  if (fb.inventory && fb.inventory.stack) for (const [k, v] of Object.entries(fb.inventory.stack)) if (Array.isArray(v) && v.length) stackBits.push(`${k}: ${v.join(', ')}`);
  if (stackBits.length) push(`- **الستاك:** ${stackBits.join(' · ')}`);
  if (fb.inventory && fb.inventory.tokenFiles && fb.inventory.tokenFiles.length) push(`- **ملفات التوكنز/الثيم:** ${fb.inventory.tokenFiles.map((x) => '`' + x + '`').join('، ')}`);
  const surfaceList = (scope.surfaces || []).map((s) => `${s.name} (\`${s.id}\`${s.kind ? ', ' + s.kind : ''})`).join(' · ');
  if (surfaceList) push(`- **الأسطح المصرّح بها:** ${surfaceList}`);
  push(`- **النطاق:** مقاسات: ${(scope.viewports || []).join(', ')} | ثيمات: ${(scope.themes || []).join(', ')} | حالات: ${(scope.states || []).join(', ')} | لغات: ${(scope.locales || []).join(', ')}`);
  push(`- **الوضع الحالي:** ${modeLabel} | الهدف: ${fmtScore(fb.target)} / 10 | الأرضية الفردية: ${fmtScore(fb.floor)} | الضوضاء: ${fmtScore(fb.noise)}`);
  push(`- **أدلة الجولة (لقطات + manifest):** \`rounds/round-${round}/evidence/\` (ملف \`manifest.json\` فيه وصف كل صورة/شريط سلوك) — افتح الصور المرتبطة بأي ملاحظة قبل ما تعدّل.`);
  push('- **protected (ممنوع لمسها — قرارات محسومة):**');
  if ((fb.protected || []).length) for (const x of fb.protected) push(`  - ${x}`);
  else push('  - لا يوجد');
  push('- **overrides (تجاوزات المالك — متعالجهاش كعيوب ومتخصمش عليها):**');
  if ((fb.overrides || []).length) for (const x of fb.overrides) push(`  - ${x}`);
  else push('  - لا يوجد');
  push('- **`.oumara/` ممنوع يتعدّل أو يدخل أي commit؛ ممنوع حزم/MCP/هوك جديدة؛ ممنوع git init.**', '');

  // 2) criteria details
  push('## 2) الملاحظات الكاملة والمهام لكل مؤشر');
  push('> المؤشرات مرتبة من الأضعف للأقوى. الملاحظات منقولة من الحكام (من غير أسماء حكام) ومنقّاة من التكرار الحرفي فقط؛ **اقرأ الملاحظات كلها قبل التعديل** ونفّذ كل الاقتراحات.');
  push('');
  rows.forEach((c, idx) => {
    const mean = c.mean;
    const gapTarget = mean !== null && mean !== undefined ? round1(fb.target - mean) : null;
    push(`### 2.${idx + 1} \`${c.key}\` — ${c.name} | الحالية: ${fmtScore(mean)}/10 | الهدف: ${fmtScore(fb.target)} | الأرضية: ${fmtScore(fb.floor)} | الفجوة للهدف: ${gapTarget === null ? '—' : '+' + gapTarget} | الترتيب: #${rankOf(c.key)} من ${allRows.length} (1 = الأضعف)`);
    if (c.rubric) {
      push('', '**الـ rubric (اللي الحكام بيقيسوه):**', '');
      for (const line of c.rubric.split(/\r?\n/)) push(line.replace(/^##\s+/, '#### '));
    }
    if (c.blockers.length) {
      push('', '**Blockers على المؤشر ده (لازم تتحل):**');
      for (const b of c.blockers) push(`- ${b.title} — ${b.why}${b.where ? ` — where: \`${b.where}\`` : ''}`);
    }
    push('', `**المهام (اقتراحات الحكام — نفّذها كلها) [${c.suggestions.length}]:**`);
    if (c.suggestions.length) {
      for (const s of c.suggestions) {
        push(`- [ ] ${s.text}${s.count > 1 ? ` — _تكرر من ${s.count} مصادر_` : ''}${s.evidence.length ? ` — أدلة: ${s.evidence.map((e) => '`' + e + '`').join('، ')}` : ''}`);
      }
    } else push('- (مفيش اقتراحات مسجلة لهذا المؤشر — اعتمد على الملاحظات والـ rubric)');
    push('', `**ملاحظات الحكام الكاملة (اقرأها كلها) [${c.notes.length}]:**`);
    if (c.notes.length) {
      for (const n of c.notes) {
        const meta = [];
        if (n.score !== null && n.score !== undefined) meta.push(`درجة الحاكم: ${n.score}`);
        if (n.confidence) meta.push(`ثقة: ${n.confidence}`);
        if (n.times > 1) meta.push(`تكررت ${n.times} مرة`);
        if (n.evidence.length) meta.push(`أدلة: ${n.evidence.map((e) => '`' + e + '`').join('، ')}`);
        push(`- ${n.text}${meta.length ? ` — _(${meta.join(' · ')})_` : ''}`);
      }
    } else push('- (مفيش ملاحظات مسجلة)');
    if (c.evidence.size) push('', `**أدلة مرجعية للمؤشر:** ${[...c.evidence].map((e) => '`' + e + '`').join('، ')}`);
    push('');
  });
  if (fb.topFixes.length) {
    push('### أهم الإصلاحات المجمعة من الحكام (topFixes)');
    for (const fx of fb.topFixes) push(`- ${fx}`);
    push('');
  }
  if ((fb.gaps || []).length) {
    push('### فجوات الأدلة (gaps) من الحكام');
    push('> لو الفجوة سببها مشكلة في الكود/الواجهة تقدر تحلها؛ لو محتاجة تصوير/قياس/دليل من الأوركسترا اكتبها في التسليم كـ «Not code-fix».');
    for (const g of fb.gaps) push(`- ${g.text || g}`);
    push('');
  }

  // 3) gate
  push('## 3) بوابة الجودة المشتركة (impeccable gate) — نفس اللي الحكام شايفينه');
  if (!fb.gate) {
    push('(مفيش بوابة مسجلة للجولة دي — ركّز على ملاحظات الحكام والـ rubric فوق.)', '');
  } else {
    const detectSum = fb.gate.detect && fb.gate.detect.summary ? fb.gate.detect.summary : null;
    push(`- **Audit:** ${fb.gate.auditScore}/20 | **Critique:** ${fb.gate.critiqueScore}/40${detectSum ? ` | **Detect:** ${JSON.stringify(detectSum)}` : ''}`);
    if (fb.gate.dimensions.length) {
      push('- **أبعاد الـ Audit:**');
      for (const d of fb.gate.dimensions) push(`  - ${d.name}: ${d.score}/4 — ${d.keyFinding || '—'}`);
    }
    if (fb.gate.heuristics.length) {
      push('- **Heuristics الـ Critique:**');
      for (const h of fb.gate.heuristics) push(`  - ${h.n}. ${h.name}: ${h.score}/4 — ${h.keyIssue || '—'}`);
    }
    const detectFindings = (fb.gate.detect && Array.isArray(fb.gate.detect.findings)) ? fb.gate.detect.findings : [];
    if (detectFindings.length) {
      const byRule = new Map();
      for (const d of detectFindings) {
        const key = `${d.rule || 'rule'}::${d.severity || ''}`;
        if (!byRule.has(key)) byRule.set(key, { rule: d.rule || 'rule', severity: d.severity || '', count: 0, sample: d });
        byRule.get(key).count++;
      }
      push('- **قواعد الـ Detector (warnings/advisories):**');
      for (const x of byRule.values()) {
        const s = x.sample || {};
        push(`  - [${x.severity}] \`${x.rule}\` ×${x.count}${s.snippet ? ` — ${s.snippet}` : ''}${s.where ? ` — where: ${s.where}` : ''}${s.description ? ` — ${String(s.description).slice(0, 260)}` : ''}`);
      }
    }
    push(`- **Findings مفتوحة (P0→P3) [${fb.gate.findings.length}] — عالج P0/P1 بالكامل، وP2/P3 ضمن النطاق:**`);
    for (const f of topGate) {
      const tag = [f.severity, f.id, f.source].filter(Boolean).join(' ');
      const extra = f.heuristic !== undefined ? ` (heuristic ${f.heuristic})` : f.dimension !== undefined ? ` (${f.dimension})` : '';
      push(`  - [ ] **${tag}**${extra}${f.where ? ` — where: \`${f.where}\`` : ''}`);
      push(`    - what: ${f.what}`);
      if (f.fix) push(`    - fix: ${f.fix}`);
    }
    if (fb.gate.overridden.length) push(`- Findings مستبعدة بتجاوزات المالك (متتصلحش إلا لو سهلة ومش متعارضة): ${fb.gate.overridden.map((f) => f.id).join('، ')}`);
    push('');
  }

  // 4) measured & behavior
  push('## 4) الأدلة المقاسة الآلية والسلوك (نفس اللي الحكام شافوه)');
  if (!fb.measured.length && !fb.behaviorPass) push('(مفيش أدلة مقاسة آلية أو Behavior pass مسجل للجولة دي.)', '');
  for (const m of fb.measured) {
    const badChecks = m.checks.filter((c) => !['pass', 'na'].includes(String(c.result || '').toLowerCase()));
    const passCount = m.checks.filter((c) => String(c.result || '').toLowerCase() === 'pass').length;
    const naCount = m.checks.filter((c) => String(c.result || '').toLowerCase() === 'na').length;
    const badMeas = m.measurements.filter((x) => x.pass === false);
    push(`### ${m.kind} — ${m.source || 'measured'}${m.summary ? `: ${m.summary}` : ''}`);
    if (badChecks.length) {
      push('**فحوصات فاشلة/تحذير (لازم تتحل أو تتحقق منها):**');
      for (const c of badChecks) push(`- [${c.result}] ${c.area ? c.area + ' — ' : ''}${c.item || ''}${c.evidence ? ` — evidence: ${c.evidence}` : ''}${c.note ? ` — ${c.note}` : ''}`);
    }
    if (badMeas.length) {
      push('**قياسات فاشلة:**');
      for (const x of badMeas) push(`- ${x.name || 'measure'} = ${x.value} ${x.unit || ''}${x.selector ? ` — selector: \`${x.selector}\`` : ''}${x.note ? ` — ${x.note}` : ''}`);
    }
    if (!badChecks.length && !badMeas.length) push('مفيش فشل/تحذير في الملف ده — حافظ على الناجح.');
    push(`_فحوصات: ${passCount} pass، ${naCount} na، ${badChecks.length} تحتاج انتباه. الملف الكامل: \`rounds/round-${round}/measured/${m.kind}.json\`_`, '');
  }
  if (fb.behaviorPass) {
    const bp = fb.behaviorPass;
    const bad = (bp.checks || []).filter((c) => String(c.result || '').toLowerCase() !== 'pass');
    push(`### Behavior pass — status: ${bp.status || '—'}${bp.summary ? ` — ${bp.summary}` : ''}`);
    if (bad.length) for (const c of bad) push(`- [${c.result}] ${c.area || ''} — ${c.item || ''}${c.evidence ? ` — ${c.evidence}` : ''}`);
    else push('- كل فحوصات Behavior pass ناجحة — حافظ عليها.');
    push('');
  }

  // 5) history
  push('## 5) سجل الجولات السابقة (متكررش محاولة مرتجعة)');
  if (!fb.prevRounds.length) push('(دي أول جولة تنفيذ — مفيش محاولات سابقة.)', '');
  else {
    for (const r of fb.prevRounds) {
      push(`- **جولة ${r.round} — ${r.outcome === 'keep' ? 'مقبولة/keep' : 'مرتجعة/revert'}**${r.delta !== null && r.delta !== undefined ? ` | الفرق: ${r.delta > 0 ? '+' : ''}${r.delta}` : ''}${r.changes ? ` | التغييرات: ${r.changes}` : ''}${r.note ? ` | ملاحظة: ${r.note}` : ''}`);
      if (r.outcome !== 'keep') push('  - ⚠ الجولة دي اتارجعت — **متعيدش نفس المقاربة**؛ غيّر الخطة أو اقرأ الأسباب: ' + (r.reasons || []).slice(0, 4).join(' | '));
      else if (r.reasons && r.reasons.length) push('  - أسباب القرار: ' + r.reasons.slice(0, 3).join(' | '));
    }
    push('');
  }

  // 6) skills
  push('## 6) المهارات المطلوبة (حمّلها واقرأها قبل أي تعديل)');
  const imp = findImpeccable();
  push('**impeccable (إلزامية فوق أي مهارة — >= ' + IMPECCABLE_MIN_VERSION + '):** ' + (imp && imp.path ? '`' + pj(imp.path, 'SKILL.md') + '`' : 'ثبتها/استخدم أداة skill') + ' — اقرأ `SKILL.md` وطبّق الأوامر المناسبة لمؤشراتك، وشغّل `impeccable detect` قبل/بعد على الملفات المعدّلة وسجّل النتيجة.');
  push(`- **craft-floor:** \`${pj(SKILL_DIR, 'references', 'craft-floor.md')}\` — اقرأه قبل التعديل.`);
  if (isLead) {
    push('- **أنت Overall Look Lead: مسموح لك بـ `impeccable` فقط — ممنوع تحميل مهارات تخصصية تانية.**');
    push('- **الأوامر المرتبطة بالشكل العام (لازم تستخدم/تطبق المناسب منها):**');
    for (const line of impeccableGuideForKeys([OVERALL_KEY]).split('\n')) push(`  ${line}`);
  } else {
    push('- **الأوامر المرتبطة بمؤشراتك (لازم تستخدم/تطبق المناسب لكل مؤشر):**');
    for (const line of impeccableGuideForKeys(criteriaKeys).split('\n')) push(`  ${line}`);
    const specialist = [];
    for (const k of criteriaKeys) for (const sk of FIX_SKILL_ROUTE[k] || []) if (sk !== 'impeccable' && !specialist.includes(sk)) specialist.push(sk);
    push('- **مهارات تخصصية مقترحة لمؤشراتك (اقرأ `SKILL.md` لكل مهارة متاحة قبل التعديل):**');
    for (const sk of specialist) {
      const dirs = findSkillDirs(sk);
      if (dirs.length) push(`  - \`${sk}\` → \`${pj(dirs[0], 'SKILL.md')}\``);
      else push(`  - \`${sk}\` → غير مثبتة (متثبتش حاجة بنفسك؛ كمّل بالمتاح)`);
    }
    push('- **قاعدة الأولوية:** `protected`/`overrides`/هذا البرومت > impeccable > باقي المهارات. ممنوع تكتب `PRODUCT.md`/`DESIGN.md` أو تثبّت hooks.');
  }
  if (isLead) push('- ممنوع تكتب `PRODUCT.md`/`DESIGN.md` أو تثبّت hooks.');
  push('');

  // 7) verification
  push('## 7) أوامر وفخاخ التحقق (إلزامية قبل التسليم)');
  const scriptKeys = Object.keys(fb.scripts || {});
  if (scriptKeys.length) {
    push('**أوامر المشروع المتاحة (شغّل المناسب من جذر المشروع):**');
    for (const k of scriptKeys) push(`- \`${k}\`: \`${fb.scripts[k]}\``);
  } else push('(مفيش scripts متاحة — استخدم أدوات الفحص المتاحة عندك واذكرها)');
  const pm = fb.packageManager || '';
  if (pm) push(`- مدير الحزم: \`${pm}\` (مثلاً \`${pm} run build\`).`);
  push('', '**فحوصات القبول حسب المؤشر (نفّذ الفحص الفعلي مش قراءة كود بس):**');
  for (const k of criteriaKeys) push(`- \`${k}\`: ${FIX_ACCEPTANCE_HINTS[k] || 'تحقق فعلي من معايير القبول.'}`);
  push('', '- لكل بند في «المهام»/«الأولويات»: اعمل فحص مباشر يثبت الإصلاح (DOM/Computed style/تباين محسوب/أحجام/كيبورد/سكرول/Playwright/Node script/grep) وسجّل الأمر/النتيجة.');
  push('- لو بند فشل في التحقق: صلّحه وأعد الفحص قبل أي commit أو تسليم. لو مش قادر تتحقق منه، اكتب «Not verified» والسبب — ممنوع تدّعي نجاح مش مقيس.');
  push('- متكتبش درجات ومتقيّمش نفسك — الحكام هما اللي بيقيّموا.', '');

  // 8) rules
  push('## 8) قواعد صارمة');
  push('1. نفّذ الإصلاحات دي بس على الأسطح/المقاسات/الثيمات/الحالات اللي في النطاق فوق. ماتخرجش على ملف/سطح/حالة برّا النطاق.');
  push('2. ماتلمسش `protected` ولا `overrides` ولا الشغل غير المتعلق بالإصلاحات، وماتعملش revert لملفات برّه الجولة.');
  push('3. ماتضيفش حزمة أو MCP أو هوك، وماتعملش `git init`.');
  if (commitPolicy === 'worktree') {
    push('4. **ممنوع git commit** في التشغيل ده — سيب التعديلات في working tree والأوركسترا هتراجعها وتعمل commit.');
  } else {
    push('4. اعمل **commit محلي مستقل لكل إصلاح قابل للعزل** (مسارات محددة صراحةً فقط؛ ممنوع `git add .` أو `git add -A`؛ تأكد إن `.oumara/` مش داخلة أي commit). لو إصلاحان مرتبطين في نفس الملف لدرجة ما يتفصلوش → commit واحد واذكر السبب.');
  }
  push('5. سيب `.oumara/` من غير أي تعديل (بيانات المجلس والأدلة للقراءة فقط).');
  push('6. ماتكتبش تقرير اجتماعي ولا مقدمات طويلة — التسليم جدول + checklist + النتائج.');
  if (isLead) push('7. مسموح لك تشغّل التطبيق (dev server) وتستخدم أدوات المتصفح/Playwright/سطر الأوامر للتصوير والتحقق؛ احفظ أي لقطات تحقق في مجلد مؤقت خارج المشروع (مش جوه الريبو ولا `.oumara/`). راجع `git status`/`git diff`/آخر commits للـ workers قبل التعديل، حافظ على إصلاحاتهم الناجحة، ومتكررهاش.');
  push('');

  // 9) delivery
  push('## 9) التسليم (في آخر ردك)');
  push('1. **جدول الإصلاحات:** `| إصلاح | المؤشر | ملفات | commit | نتيجة التحقق (أمر/نتيجة) |`');
  push('2. **Checklist Done/Not done:** انسخ كل بند من «الأولويات القصوى» و«المهام» لكل مؤشر (وfindings P0/P1/P2/P3 ضمن نطاقك) وحط `Done` أو `Not done + السبب` — واقصد بند واحد = سطر واحد.');
  push('3. نتيجة `impeccable detect` قبل/بعد (counts + أهم المخالفات اللي اتقفلت/اتبقّت) + أوامر impeccable اللي استخدمتها.');
  push('4. سطر: «اللي ماتعملش وليه» + أي بند «Not verified» وسببه.');
  return L.join('\n') + '\n';
}
// ---------------------------------------------------------------------------
// patterns — UI pattern-library proposals from judges' patternGaps, plus user decisions
// (Grilling approvals) used by fixbrief in the next execution round.
// ---------------------------------------------------------------------------
function patternDecisionKey(p) {
  return `${norm(p.patternId || 'custom')}__${norm(p.title || '')}__${norm(p.where || '')}`;
}
function buildPatternProposals(dir, round, opts = {}) {
  const priorRejected = opts.priorRejected instanceof Set ? opts.priorRejected : new Set();
  const rd = roundDir(dir, round);
  const jd = pj(rd, 'judges');
  const raw = [];
  if (exists(jd)) {
    for (const f of fs.readdirSync(jd).filter((x) => x.endsWith('.json')).sort()) {
      let d;
      try { d = readJsonLoose(pj(jd, f)); } catch { continue; }
      for (const pg of d.patternGaps || []) {
        if (!pg || typeof pg !== 'object') continue;
        const title = String(pg.title || '').trim();
        if (!title) continue;
        raw.push({
          patternId: String(pg.patternId || 'custom').trim() || 'custom',
          title,
          status: String(pg.status || 'missing'),
          severity: ['P1', 'P2', 'P3'].includes(pg.severity) ? pg.severity : 'P2',
          indicator: CRITERIA_KEYS.includes(pg.indicator) ? pg.indicator : OVERALL_KEY,
          where: String(pg.where || '').trim(),
          why: String(pg.why || '').trim(),
          suggestion: String(pg.suggestion || '').trim(),
          sourceSeat: d.seat || '',
        });
      }
    }
  }
  const merged = new Map();
  for (const p of raw) {
    const key = patternDecisionKey(p);
    if (!merged.has(key)) merged.set(key, { ...p, sources: [p.sourceSeat].filter(Boolean), occurrences: 1 });
    else {
      const m = merged.get(key);
      m.occurrences++;
      if (p.sourceSeat && !m.sources.includes(p.sourceSeat)) m.sources.push(p.sourceSeat);
      if (!m.why && p.why) m.why = p.why;
      if (!m.suggestion && p.suggestion) m.suggestion = p.suggestion;
    }
  }
  const sevRank = { P1: 0, P2: 1, P3: 2 };
  const proposals = [...merged.values()]
    .sort((a, b) => (sevRank[a.severity] ?? 9) - (sevRank[b.severity] ?? 9) || a.title.localeCompare(b.title, 'ar'))
    .map((p, i) => {
      const decisionKey = patternDecisionKey(p);
      const wasRejected = priorRejected.has(decisionKey);
      return {
        id: `PG${i + 1}`, ...p,
        decisionKey,
        recommended: wasRejected ? false : (p.severity === 'P1' || ['missing', 'misplaced', 'wrong-behavior'].includes(p.status)),
        ...(wasRejected ? { previouslyRejected: true } : {}),
        whyRecommended: wasRejected
          ? 'المقترح ده اترفض في جولة سابقة — مش مرشّح تاني إلا لو المستخدم طلب صراحةً.'
          : 'مقترح من مكتبة الأنماط لأن ده مكان/سلوك متعارف عليه؛ غيابه أو وضعه الغلط بيأثر على الفهم والاستخدام وبرضه على مؤشر ' + p.indicator + '.',
      };
    });
  return proposals;
}
function loadPatternState(dir, round) {
  const p = pj(roundDir(dir, round), 'pattern-proposals.json');
  if (!exists(p)) return null;
  try { return readJsonLoose(p); } catch { return null; }
}
function patternDecisionsFor(dir, round) {
  const st = loadPatternState(dir, round);
  if (!st || !Array.isArray(st.proposals)) return { approved: [], pending: [], rejected: [], proposals: [] };
  const decisions = st.decisions || {};
  const withDecision = st.proposals.map((p) => ({ ...p, decision: (decisions[p.decisionKey] && decisions[p.decisionKey].decision) || 'pending' }));
  return {
    proposals: withDecision,
    approved: withDecision.filter((p) => p.decision === 'approve'),
    rejected: withDecision.filter((p) => p.decision === 'reject'),
    pending: withDecision.filter((p) => p.decision === 'pending'),
  };
}
function cmdPatterns(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs patterns <councilDir> [round] [--approve PG1,PG2] [--reject PG3] [--note "..."] [--add-local <file>] [--import-review <review.json>]');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  if (flags['add-local']) {
    const file = path.resolve(String(flags['add-local']));
    if (!exists(file)) fail(`ملف الأنماط المحلية مش موجود: ${file}`);
    let raw;
    try { raw = readJsonLoose(file); } catch (e) { fail(e.message); }
    let list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.patterns) ? raw.patterns : (raw && raw.pattern ? [raw.pattern] : null));
    if (!list) fail('ملف الأنماط المحلية لازم array أو object فيه patterns[].');
    if (flags.append) {
      const byId = new Map(rawLocalPatterns(dir, config).filter((p) => p && p.id).map((p) => [String(p.id), p]));
      for (const p of list) if (p && p.id) byId.set(String(p.id), p);
      list = [...byId.values()];
    }
    const glob = readGlobalPatternLibrary();
    const knownIds = new Set(((glob && glob.patterns) || []).map((p) => p.id));
    const v = validateLocalPatterns({ patterns: list }, { knownIds, allowedIndicators: CRITERIA_KEYS });
    if (!v.ok) fail('أنماط محلية غير صالحة:\n- ' + v.errors.join('\n- '));
    const outFile = pj(dir, 'patterns.local.json');
    writeJson(outFile, { schema: 'oumara-ui-rating/local-patterns@1', updatedAt: nowIso(), patterns: v.patterns });
    console.log(JSON.stringify({
      ok: true, file: outFile, count: v.patterns.length,
      ids: v.patterns.map((p) => p.id),
      overrides: v.patterns.filter((p) => p.overrides).map((p) => p.id),
      note: 'الأنماط المحلية هتتقسم مع حزم الحكام الجاية وتغلب المكتبة العامة عند نفس الـ id لو overrides:true. لو الحزم الحالية اتجهزت قبل كده شغّل prepare --force عشان تاخدها.',
    }, null, 2));
    return;
  }
  if (flags['import-review']) {
    const file = path.resolve(String(flags['import-review']));
    if (!exists(file)) fail(`ملف المراجعة مش موجود: ${file}`);
    const rev = readJsonLoose(file);
    const rawDecisions = Array.isArray(rev.patternDecisions) ? rev.patternDecisions : [];
    if (!rawDecisions.length) fail('مفيش patternDecisions في ملف المراجعة.');
    const byRound = new Map();
    for (const d of rawDecisions) {
      if (!d || !['approve', 'reject'].includes(d.decision)) continue;
      const round = String(d.round || pos[2] || state.keptRound || '00');
      if (!validRoundId(round)) continue;
      if (!byRound.has(round)) byRound.set(round, []);
      byRound.get(round).push(d);
    }
    if (!byRound.size) fail('مفيش قرارات أنماط صالحة في ملف المراجعة (approve/reject).');
    const updated = [];
    for (const [round, items] of byRound) {
      const existing = loadPatternState(dir, round);
      if (!existing || !Array.isArray(existing.proposals) || !existing.proposals.length) fail(`مفيش مقترحات مكتبة أنماط محفوظة للجولة ${round}. شغّل patterns <dir> ${round} الأول.`);
      const decisions = existing.decisions || {};
      for (const d of items) {
        const prop = existing.proposals.find((p) => p.id === d.id)
          || existing.proposals.find((p) => d.patternId && p.patternId === d.patternId && (!d.title || norm(p.title) === norm(d.title)))
          || existing.proposals.find((p) => d.patternId && p.patternId === d.patternId && d.decisionKey && p.decisionKey === d.decisionKey);
        if (!prop) continue;
        decisions[prop.decisionKey] = {
          decision: d.decision, note: d.note !== undefined ? String(d.note) : '', decidedAt: nowIso(), id: prop.id, source: 'report-review',
        };
        updated.push({ round, id: prop.id, patternId: prop.patternId, title: prop.title, decision: d.decision, note: d.note || '' });
      }
      existing.decisions = decisions;
      existing.updatedAt = nowIso();
      writeJson(pj(roundDir(dir, round), 'pattern-proposals.json'), existing);
    }
    console.log(JSON.stringify({
      ok: true, imported: updated.length, rounds: [...byRound.keys()], updated,
      note: updated.length ? 'قرارات المراجعة اتحفظت — شغّل fixbrief عشان المعتمد يدخل البرومت.' : 'مفيش قرارات اتطابقت مع المقترحات المحفوظة.',
    }, null, 2));
    return;
  }
  const round = pos[2] || state.keptRound || '00';
  if (!validRoundId(round)) fail('round غير صالح (مثل 00 أو 01).');
  const rd = roundDir(dir, round);
  if (!exists(pj(rd, 'summary.json'))) fail(`مفيش summary للجولة ${round}. اعمل ingest الأول.`);
  const pPath = pj(rd, 'pattern-proposals.json');
  if (flags.approve || flags.reject !== undefined) {
    const existing = loadPatternState(dir, round);
    if (!existing || !Array.isArray(existing.proposals) || !existing.proposals.length) fail(`مفيش مقترحات مكتبة أنماط محفوظة للجولة ${round}. شغّل patterns <dir> ${round} الأول.`);
    const idsFor = (v) => {
      if (v === undefined || v === null || v === true) return [];
      const list = String(v).split(/[,\s]+/).map((x) => x.trim()).filter(Boolean);
      if (list.includes('all')) return existing.proposals.filter((p) => !((existing.decisions || {})[p.decisionKey])).map((p) => p.id);
      return list;
    };
    const approveIds = idsFor(flags.approve);
    const rejectIds = idsFor(flags.reject);
    const overlap = approveIds.find((id) => rejectIds.includes(id));
    if (overlap) fail(`المقترح ${overlap} متكرر في approve وreject — اختار قرار واحد.`);
    const decisions = existing.decisions || {};
    const touched = [];
    for (const [ids, decision] of [[approveIds, 'approve'], [rejectIds, 'reject']]) {
      for (const id of ids) {
        const p = existing.proposals.find((x) => x.id === id || x.patternId === id);
        if (!p) fail(`مقترح غير موجود: ${id}`);
        decisions[p.decisionKey] = { decision, note: flags.note ? String(flags.note) : '', decidedAt: nowIso(), id: p.id };
        touched.push({ id: p.id, title: p.title, decision });
      }
    }
    existing.decisions = decisions;
    existing.updatedAt = nowIso();
    writeJson(pPath, existing);
    const after = patternDecisionsFor(dir, round);
    console.log(JSON.stringify({
      ok: true, round, updated: touched,
      counts: { total: after.proposals.length, approved: after.approved.length, rejected: after.rejected.length, pending: after.pending.length },
      approved: after.approved.map((p) => ({ id: p.id, title: p.title, indicator: p.indicator })),
      pending: after.pending.map((p) => ({ id: p.id, title: p.title, indicator: p.indicator })),
      next: after.pending.length ? 'لسه فيه مقترحات محتاجة قرار المستخدم — كمّل Grilling وسجّل القرارات.' : 'كل المقترحات اتحسمت — شغّل fixbrief (worker ثم overall-lead) والمعتمد هيدخل في البرومت.',
    }, null, 2));
    return;
  }
  // Feedback loop: proposals rejected in an earlier round are not recommended again unless asked.
  const priorRejected = new Set();
  for (const sr of state.rounds || []) {
    if (String(sr.round) === String(round)) continue;
    const ps = loadPatternState(dir, sr.round);
    if (!ps || !ps.decisions) continue;
    for (const [k, d] of Object.entries(ps.decisions)) if (d && d.decision === 'reject') priorRejected.add(k);
  }
  const proposals = buildPatternProposals(dir, round, { priorRejected });
  const existing = loadPatternState(dir, round);
  const decisions = (existing && existing.decisions) || {};
  const glob = readGlobalPatternLibrary() || {};
  const locals = rawLocalPatterns(dir, config);
  const out = {
    schema: 'oumara-ui-rating/pattern-proposals@1', round, generatedAt: nowIso(),
    library: { file: 'references/ui-pattern-library.json', version: glob.version || '1.0.0', localPatterns: locals.length, localIds: locals.map((p) => p.id) },
    proposals, decisions,
  };
  writeJson(pPath, out);
  const after = patternDecisionsFor(dir, round);
  console.log(JSON.stringify({
    ok: true, round, file: pPath,
    counts: { total: after.proposals.length, approved: after.approved.length, rejected: after.rejected.length, pending: after.pending.length },
    localPatterns: { count: locals.length, ids: locals.map((p) => p.id) },
    proposals: after.proposals.map((p) => ({
      id: p.id, patternId: p.patternId, title: p.title, status: p.status, severity: p.severity,
      indicator: p.indicator, where: p.where, why: p.why, suggestion: p.suggestion,
      recommended: p.recommended, whyRecommended: p.whyRecommended, decision: p.decision,
      ...(p.previouslyRejected ? { previouslyRejected: true } : {}),
    })),
    grillingHint: 'اعرض كل مقترح pending على المستخدم في جولة Grilling — سؤال واحد ورا التاني بأداة الاختيار native: «نعمل التعديل ده؟ (موصى به/لا)» مع سبب الترشيح وأثره على الاستخدام والمؤشرات، وبعد كل رد سجّل القرار بـ: council.mjs patterns <dir> <round> --approve PGx --reject PGy --note "سبب المستخدم".',
  }, null, 2));
}

function cmdFixbrief(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs fixbrief <councilDir> [round] [--role worker|overall-lead] [--criteria a,b,c] [--worker label] [--out file] [--no-commits]');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  const role = flags.role ? String(flags.role).trim() : 'worker';
  if (!['worker', 'overall-lead'].includes(role)) fail('--role لازم worker أو overall-lead.');
  const round = pos[2] || state.keptRound || '00';
  if (!validRoundId(round)) fail('round غير صالح (مثال: 00 أو 01 أو 01r).');
  const rd = roundDir(dir, round);
  if (!exists(pj(rd, 'summary.json'))) fail(`مفيش summary للجولة ${round}. اعمل ingest الأول.`);
  let criteriaKeys = role === 'overall-lead' ? [...CRITERIA_KEYS] : [...PANEL_CRITERIA_KEYS];
  if (flags.criteria) {
    const list = String(flags.criteria).split(/[,\s]+/).map((x) => x.trim()).filter(Boolean);
    for (const k of list) if (!CRITERIA_KEYS.includes(k)) fail(`مؤشر غير معروف في --criteria: ${k}`);
    criteriaKeys = [...new Set(list)];
    if (!criteriaKeys.length) fail('--criteria لازم فيه مؤشر واحد على الأقل.');
  }
  const workerLabel = flags.worker ? String(flags.worker).trim() : (role === 'overall-lead' ? 'overall-lead' : 'all');
  const feedback = collectRoundFeedback({ dir, config, state, round });
  feedback.councilDir = dir;
  const patternDecisions = patternDecisionsFor(dir, round);
  let prompt = buildFixbriefPrompt({ feedback, criteriaKeys, workerLabel, round, commitPolicy: flags['no-commits'] ? 'worktree' : 'commit', role, patternDecisions });
  // v4: issue IDs lifecycle + optional worktree/verify instructions appended without touching the base prompt.
  let issueBlock = '';
  let openIssueCount = 0;
  try {
    const ledger = computeLedgerForCouncil(dir, config, state);
    // Pattern proposals have their own approved/pending pipeline; issue tracking here covers blockers/gaps/gate.
    const openIssues = ledger.items.filter((i) => i.type !== 'pattern' && ['open', 'regressed', 'in_fix'].includes(i.status));
    openIssueCount = openIssues.length;
    if (openIssues.length) {
      issueBlock += '\n## 10) تتبع الملاحظات — Issue IDs\n';
      issueBlock += 'الملاحظات دي مفتوحة في سجل المجلس (issues.json). لو صلّحت أي واحدة منها، اذكر رقم `IS-…` بتاعها في جدول التسليم عشان التتبع يثبت الإغلاق في الجولة الجاية:\n';
      for (const i of openIssues.slice(0, 60)) {
        issueBlock += `- **${i.id}** [${i.type}${i.severity ? ' ' + i.severity : ''}${i.status === 'regressed' ? ' — رجعت تاني' : ''}] ${i.title}${i.criterion ? ` — ${i.criterion}` : ''}${i.patternId && i.patternId !== 'custom' ? ` — pattern: ${i.patternId}` : ''}\n`;
      }
      issueBlock += '\n';
    }
  } catch { /* issue ledger is additive */ }
  const activeWts = readWorktrees(dir).entries.filter((w) => w.status === 'active');
  if (activeWts.length) {
    issueBlock += '\n## 11) Worktrees شغالة\n';
    for (const w of activeWts) issueBlock += `- \`${w.label}\`: اعمل جوه \`${w.path}\` على branch \`${w.branch}\` (متعدّلش في المجلد الرئيسي).\n`;
    issueBlock += '\n';
  }
  if (config.verify && Array.isArray(config.verify.commands) && config.verify.commands.length) {
    issueBlock += '\n## 12) أوامر تحقق إضافية (config.verify)\n';
    for (const c of config.verify.commands) issueBlock += `- \`${c}\`\n`;
    issueBlock += 'شغّلها بعد الإصلاح قبل التسليم؛ الأوركسترا هيسجلها بـ `council.mjs verify <dir> ' + round + '`.\n';
  }
  if (issueBlock) prompt += issueBlock;
  const fixesDir = pj(dir, 'fixes', `round-${round}`);
  ensureDir(fixesDir);
  const safeLabel = workerLabel.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'all';
  const promptFile = flags.out ? path.resolve(String(flags.out)) : pj(fixesDir, `exec-prompt-${safeLabel}.md`);
  ensureDir(path.dirname(promptFile));
  writeText(promptFile, prompt);
  const feedbackFile = pj(fixesDir, 'feedback.json');
  const criteriaJson = Object.fromEntries(Object.entries(feedback.criteria).map(([k, v]) => [k, { ...v, evidence: [...v.evidence] }]));
  writeJson(feedbackFile, { schema: 'oumara-ui-rating/fix-feedback@1', generatedAt: nowIso(), round, role, worker: workerLabel, criteria: criteriaKeys, ...feedback, criteria: criteriaJson });
  const counts = {
    criteria: criteriaKeys.length,
    notes: criteriaKeys.reduce((n, k) => n + (feedback.criteria[k] ? feedback.criteria[k].notes.length : 0), 0),
    suggestions: criteriaKeys.reduce((n, k) => n + (feedback.criteria[k] ? feedback.criteria[k].suggestions.length : 0), 0),
    blockers: feedback.blockers.filter((b) => criteriaKeys.includes(b.criterion)).length,
    gateOpen: feedback.gate ? feedback.gate.findings.length : 0,
    gateP0P1: feedback.gate ? feedback.gate.findings.filter((f) => ['P0', 'P1'].includes(f.severity)).length : 0,
    measuredIssues: feedback.measured.reduce((n, m) => n + m.checks.filter((c) => !['pass', 'na'].includes(String(c.result || '').toLowerCase())).length + m.measurements.filter((x) => x.pass === false).length, 0),
    gaps: feedback.gaps.length, prevRounds: feedback.prevRounds.length,
    openIssues: openIssueCount, worktrees: activeWts.length,
  };
  console.log(JSON.stringify({
    ok: true, round, role, worker: workerLabel, criteria: criteriaKeys, promptFile, feedbackFile,
    chars: prompt.length, counts,
    recommendedModel: role === 'overall-lead' ? resolveOverallLeadModel(config) : '',
    note: role === 'overall-lead'
      ? 'اقرأ promptFile كامل وابعته كنص الـ prompt للـ Overall Look Lead **بعد ما الـ workers العاديين يخلصوا** (في مرحلة الإصلاح). الـ Lead يستخدم impeccable فقط + صور كاملة + كود + كل الملاحظات، يعدّل، يصور ويتحقق، ويعمل commits مستقلة.'
      : 'اقرأ promptFile كامل وابعته كنص الـ prompt للـ worker (مش ملخص ومش «اقرأ الملف» بس) — الملاحظات الكاملة والـ rubric والبوابة والقياسات وسجل الجولات جواه. لو هتشغّل أكتر من worker وزّع المؤشرات بـ --worker و--criteria على ملفات غير متداخلة. بعد الـ workers شغّل fixbrief --role overall-lead للـ Lead.',
  }, null, 2));
}

// ---------------------------------------------------------------------------
// report
// ---------------------------------------------------------------------------
function cleanDetail(raw) {
  const o = { schema: raw.schema, seat: raw.seat, verdict: raw.verdict, scores: {}, topFixes: raw.topFixes || [], blockers: raw.blockers || [], gaps: raw.gaps || [] };
  if (Array.isArray(raw.patternGaps) && raw.patternGaps.length) o.patternGaps = raw.patternGaps;
  if (raw.impeccable && typeof raw.impeccable === 'object') o.impeccable = raw.impeccable;
  for (const [k, v] of Object.entries(raw.scores || {})) {
    o.scores[k] = { score: v.score, note: v.note, suggestion: v.suggestion, evidence: v.evidence || [], confidence: v.confidence || 'medium' };
    if (Array.isArray(v.bySkill)) {
      o.scores[k].bySkill = v.bySkill.map((s) => ({
        skill: s.skill, score: s.score, note: s.note, suggestion: s.suggestion,
        evidence: s.evidence || [], confidence: s.confidence || 'medium',
      }));
    }
    if (Array.isArray(v.mergedSuggestions)) {
      o.scores[k].mergedSuggestions = v.mergedSuggestions.map((m) => ({ text: m.text, sources: m.sources || [] }));
    }
  }
  return o;
}

function buildReport(dir) {
  const { config, state } = loadCouncil(dir);
  requireState(state);
  const seatList = isStandardQuick(config) ? [...quickSeatMeta(config), ...overallSeats(config)] : activeSeats(config);
  const seats = seatList.map((s) => ({ id: s.id, kind: s.kind, label: s.label, labelEn: s.labelEn || undefined, model: s.model, maker: s.maker, connector: s.connector, skills: s.skills, owns: s.owns, compare: s.compare }));
  const candidates = (state.rounds || []).filter((r) => r.role === 'candidate' && r.decided && validRoundId(r.round));
  const lastRound = validRoundId(state.keptRound) ? state.keptRound : '00';
  const keptRounds = ['00', ...candidates.filter((r) => r.kept).map((r) => r.round)].filter((r, i, a) => a.indexOf(r) === i);
  if (!keptRounds.includes(lastRound)) keptRounds.push(lastRound);
  const reportRounds = ['00', ...candidates.map((r) => r.round)].filter((r, i, a) => a.indexOf(r) === i);

  // -------- target on last round --------
  let targetInfo = null;
  try { targetInfo = evaluateTarget({ config, state, dir, round: lastRound }); } catch { targetInfo = null; }

  // -------- rounds data --------
  const roundsData = [];
  for (const r of reportRounds) {
    const rd = roundDir(dir, r);
    const summary = readSummary(dir, r);
    if (!summary) continue;
    const legacyQuick = !!(summary.legacy && summary.mode === 'quick' && Array.isArray(summary.seats) && summary.seats.length);
    const roundSeats = legacyQuick
      ? summary.seats.map((s) => ({ id: s.id, kind: s.kind, label: s.label, model: '', maker: '', connector: 'subagent', skills: s.skills || [], owns: s.owns || [], compare: false }))
      : seats;
    const details = {};
    for (const s of roundSeats) {
      const p = pj(rd, 'judges', `${s.id}.json`);
      if (exists(p)) {
        try {
          let raw = readJsonLoose(p);
          if (summary.legacy) raw = normalizeLegacyJudgeDetail(raw, config);
          details[s.id] = cleanDetail(raw);
        } catch { /* skip */ }
      }
    }
    const compareDetails = {};
    for (const s of roundSeats.filter((x) => x.kind === 'image')) {
      const p = pj(rd, 'compare', `${s.id}.json`);
      if (exists(p)) { try { compareDetails[s.id] = readJsonLoose(p); } catch { /* skip */ } }
    }
    const decision = exists(pj(rd, 'decision.json')) ? readJsonLoose(pj(rd, 'decision.json')) : null;
    const behavior = exists(pj(rd, 'behavior-pass.json')) ? readJsonLoose(pj(rd, 'behavior-pass.json')) : null;
    const measured = {};
    const measuredDir = pj(rd, 'measured');
    if (exists(measuredDir)) {
      for (const f of fs.readdirSync(measuredDir).filter((x) => x.endsWith('.json'))) {
        try { const env = readJsonLoose(pj(measuredDir, f)); measured[env.kind || f.replace(/\.json$/, '')] = env; } catch { /* skip */ }
      }
    }
    const st = (state.rounds || []).find((x) => x.round === r);
    const gate = readGate(rd);
    let gateMarkdown = null;
    if (exists(pj(rd, 'gate', 'critique.md'))) { try { gateMarkdown = readText(pj(rd, 'gate', 'critique.md')).slice(0, 60000); } catch { /* ignore */ } }
    const safeRead = (p) => { if (!exists(p)) return null; try { return readJsonLoose(p); } catch { return null; } };
    const coverage = safeRead(pj(rd, 'coverage.json'));
    const visualDiff = safeRead(pj(rd, 'visual-diff.json'));
    const verifyRaw = safeRead(pj(rd, 'verify.json'));
    // Verify tails can contain secrets from command output; keep them in verify.json only,
    // never in the shareable report data.
    const verify = verifyRaw && Array.isArray(verifyRaw.commands)
      ? { ...verifyRaw, commands: verifyRaw.commands.map(({ stdoutTail, stderrTail, ...rest }) => ({ ...rest, ...(stdoutTail || stderrTail ? { outputOmitted: true } : {}) })) }
      : verifyRaw;
    let patternProposals = null;
    {
      const ps = loadPatternState(dir, r);
      if (ps && Array.isArray(ps.proposals)) {
        const after = patternDecisionsFor(dir, r);
        patternProposals = {
          proposals: after.proposals, decisions: ps.decisions || {},
          counts: { total: after.proposals.length, approved: after.approved.length, rejected: after.rejected.length, pending: after.pending.length },
        };
      }
    }
    roundsData.push({
      round: r, label: roundLabel(r), role: st ? st.role : roundRole(r), kept: r === '00' || !!(st && st.kept),
      decided: r === '00' ? true : !!(st && st.decided), headline: summary.headline,
      complete: summary.complete, summary, details, compareDetails,
      ...(legacyQuick ? { legacySeats: roundSeats } : {}),
      ...(summary.legacy ? { legacy: true, legacyRubric: summary.legacyRubric || '2.0' } : {}),
      decision, behavior,
      measured: Object.keys(measured).length ? measured : null,
      gate, gateMarkdown,
      coverage, visualDiff, verify, patternProposals,
      changes: st && st.changes ? st.changes : (decision ? decision.changes : ''),
      note: st && st.note ? st.note : (decision ? decision.note : ''),
    });
  }

  // -------- v4 systems data --------
  const issuesLedger = computeLedgerForCouncil(dir, config, state);
  writeJson(pj(dir, 'issues.json'), issuesLedger);
  for (const rd of roundsData) {
    rd.issues = issuesLedger.items.filter((it) => it.rounds.includes(rd.round)).map((it) => it.id);
  }
  const calibration = computeCalibration({
    config,
    rounds: roundsData.map((r) => ({ round: r.round, summary: r.summary, details: r.details })),
  });
  writeJson(pj(dir, 'calibration.json'), calibration);
  const budgetReport = budgetForCouncil(dir, config);
  const localPatternsRaw = rawLocalPatterns(dir, config);

  // -------- gallery --------
  const reportDir = pj(dir, 'report');
  const assetsRoundsDir = pj(reportDir, 'assets', 'rounds');
  if (exists(assetsRoundsDir)) fs.rmSync(assetsRoundsDir, { recursive: true, force: true });
  const surfaceNames = Object.fromEntries(config.scope.surfaces.map((s) => [s.id, s.name]));
  const slotSeries = new Map();
  const slotInfo = new Map();
  let copiedFiles = 0;
  for (const r of keptRounds) {
    const evDir = pj(roundDir(dir, r), 'evidence');
    const manPath = pj(evDir, 'manifest.json');
    if (!exists(manPath)) continue;
    const man = readJsonLoose(manPath);
    for (const item of man.items || []) {
      if (!slotSeries.has(item.id)) slotSeries.set(item.id, []);
      const files = [];
      for (const f of item.files || []) {
        if (typeof f !== 'string' || !f || f === '.' || f === '..' || f !== path.basename(f) || /[\\/\0]/.test(f)) continue;
        const srcFile = path.resolve(evDir, f);
        if (path.dirname(srcFile) !== path.resolve(evDir) || !exists(srcFile)) continue;
        try { if (fs.lstatSync(srcFile).isSymbolicLink()) continue; } catch { continue; }
        copyFile(srcFile, pj(assetsRoundsDir, r, f));
        copiedFiles++;
        files.push(`assets/rounds/${r}/${f}`);
      }
      if (!files.length) continue;
      slotSeries.get(item.id).push({ round: r, label: roundLabel(r), kept: r === '00' || isKept(state, r), files });
      slotInfo.set(item.id, {
        id: item.id, kind: item.kind || 'screen', surface: item.surface || '', surfaceName: surfaceNames[item.surface] || item.surface || '',
        label: item.label || item.id, viewport: item.viewport || '', theme: item.theme || '', state: item.state || '',
        description: item.description || '', trigger: item.trigger || '',
      });
    }
  }
  const slots = [...slotSeries.keys()].map((id) => ({ ...slotInfo.get(id), series: slotSeries.get(id) }));

  // -------- changelog --------
  const changelog = candidates.map((st) => {
    const rd = roundDir(dir, st.round);
    const dec = exists(pj(rd, 'decision.json')) ? readJsonLoose(pj(rd, 'decision.json')) : null;
    return {
      round: st.round, label: roundLabel(st.round), kept: !!st.kept, outcome: st.outcome || (st.kept ? 'keep' : 'revert'),
      changes: st.changes || '', note: st.note || '', reasons: dec ? dec.reasons : [], override: dec ? dec.override : null,
      headline: st.headline ?? null, delta: st.delta ?? null,
    };
  });

  const data = {
    schema: 'oumara-ui-rating/report@1', generatedAt: nowIso(),
    meta: {
      title: config.title, slug: config.slug, productBrief: config.productBrief,
      panel: config.panel, runType: config.runType, mode: config.mode || 'deep', language: config.language,
      ...(config.mode === 'quick' ? { quickVariant: isSuperQuick(config) ? 'super' : 'standard' } : {}),
      ...(isSuperQuick(config) ? { superQuick: { judges: config.superQuickJudges, skills: config.superQuickSkills } } : {}),
      overallJudges: config.overallJudges, weights: CRITERIA_WEIGHTS,
      rubricVersion: RUBRIC_VERSION, impeccableMinVersion: IMPECCABLE_MIN_VERSION,
      target: config.target, floor: round1(config.target - config.floorOffset), floorOffset: config.floorOffset,
      targetRule: config.panel === 'dual' ? config.targetRule : 'combined', maxRounds: config.maxRounds,
      noise: state.noise, keptRound: lastRound, firstRound: '00',
      roundsUsed: (state.rounds || []).filter((r) => r.role === 'candidate' && r.decided).length,
      achieved: !!(targetInfo && targetInfo.achieved), status: state.status,
      consecutiveLosses: state.consecutiveLosses, requireBehaviorPass: config.requireBehaviorPass,
      createdAt: state.createdAt,
    },
    criteria: CRITERIA, seats, scope: config.scope, project: { root: config.project.root || '', baseUrl: config.project.baseUrl || '' },
    protected: config.protected || [], overrides: config.overrides || [],
    targetInfo, rounds: roundsData, firstRound: '00', lastRound, gallery: { slots }, changelog,
    noise: exists(pj(dir, 'noise.json')) ? readJsonLoose(pj(dir, 'noise.json')) : null,
    dismissedBlockers: state.dismissedBlockers || [],
    dismissedGateFindings: state.dismissedGateFindings || [],
    issues: issuesLedger,
    calibration,
    budget: { ...budgetReport, entries: (budgetReport.entries || []).slice(-100) },
    localPatterns: { count: localPatternsRaw.length, ids: localPatternsRaw.map((p) => String(p.id)) },
  };
  return { data, reportDir, copiedFiles };
}

function isKept(state, round) {
  const e = (state.rounds || []).find((r) => r.round === round);
  return !!(e && e.kept);
}

function cmdCleanupInfo(pos) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs cleanup-info <councilDir>');
  if (!exists(pj(dir, 'config.json'))) fail(`مفيش config.json في ${dir}.`);
  const plan = cleanupPlan(dir);
  console.log(JSON.stringify({
    ok: true, ...plan,
    question: 'في الآخر خالص: اسأل المستخدم: «نمسح الصور والملفات المؤقتة اللي مش محتاجينها تاني؟» واعرض عليه الحجم والمكان والعدد من الناتج ده. متمسحش حاجة غير بعد موافقته الصريحة (cleanup --scope temp|evidence|all --yes).',
  }, null, 2));
}

function cmdCleanup(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs cleanup <councilDir> --scope temp|evidence|all --yes');
  if (!exists(pj(dir, 'config.json'))) fail(`مفيش config.json في ${dir}.`);
  if (flags.yes !== true) fail('المسح محتاج موافقة صريحة من المستخدم: استخدم --yes بعد ما يسأل ويوافق. اعرض عليه cleanup-info الأول (الحجم/المكان/العدد).');
  const scope = String(flags.scope || 'temp');
  if (!['temp', 'evidence', 'all'].includes(scope)) fail('--scope لازم temp أو evidence أو all.');
  const plan = cleanupPlan(dir);
  const targets = [];
  if (scope === 'temp' || scope === 'all') targets.push(...plan.categories.temp.paths);
  if (scope === 'evidence' || scope === 'all') targets.push(...plan.categories.evidence.paths);
  let removedFiles = 0, removedBytes = 0;
  for (const t of targets) {
    if (!exists(t)) continue;
    const s = dirStats(t);
    fs.rmSync(t, { recursive: true, force: true });
    removedFiles += s.files; removedBytes += s.bytes;
  }
  const after = cleanupPlan(dir);
  console.log(JSON.stringify({
    ok: true, scope, removed: { paths: targets, files: removedFiles, bytes: removedBytes, human: fmtBytes(removedBytes) },
    remaining: { reclaimable: after.reclaimable, reportAssetsKept: after.categories.reportAssets },
    note: 'التقرير النهائي وصوره (report/assets) والملخصات والقرارات لسه موجودين.',
  }, null, 2));
}

function copyDir(src, dst, skipNames = new Set()) {
  ensureDir(dst);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (skipNames.has(entry.name)) continue;
    const s = pj(src, entry.name);
    const d = pj(dst, entry.name);
    if (entry.isDirectory()) copyDir(s, d, skipNames);
    else if (entry.isFile()) copyFile(s, d);
  }
}

function cmdReport(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs report <councilDir> [--open | --no-auto-open]');
  const distDir = pj(SKILL_DIR, 'report-app', 'dist');
  if (!exists(pj(distDir, 'index.html'))) fail('نسخة الواجهة المبنية مش موجودة (report-app/dist). شغّل npm run build جوه report-app الأول.');
  const { data, reportDir, copiedFiles } = buildReport(dir);
  ensureDir(reportDir);
  // Refresh the built Vue app files on every run, keeping report/assets/rounds intact.
  for (const name of ['index.html', 'report-data.js', 'report-data.json', 'favicon.svg', 'app']) {
    const target = pj(reportDir, name);
    if (exists(target)) fs.rmSync(target, { recursive: true, force: true });
  }
  // Never copy any demo "assets" folder from dist — real images were already copied into report/assets/rounds.
  copyDir(distDir, reportDir, new Set(['assets']));
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  writeText(pj(reportDir, 'report-data.js'), `window.__OUMARA_REPORT__ = ${json};\n`);
  writeJson(pj(reportDir, 'report-data.json'), data);

  // Track whether the report was opened before, so the skill can refresh and reopen it after every round.
  const reportPath = pj(reportDir, 'index.html');
  const reportUrl = 'file:///' + reportPath.replace(/\\/g, '/');
  const statePath = pj(dir, 'state.json');
  const stateNow = exists(statePath) ? readJsonLoose(statePath) : null;
  const prevAuto = !!(stateNow && stateNow.report && stateNow.report.autoOpen);
  const autoOpen = flags.open ? true : (flags['no-auto-open'] || flags.close) ? false : prevAuto;
  if (stateNow) {
    stateNow.report = {
      ...(stateNow.report || {}),
      path: reportPath, url: reportUrl, autoOpen,
      generatedAt: nowIso(), lastRound: data.lastRound, lastKeptRound: data.meta.keptRound,
    };
    if (flags.open) stateNow.report.openedAt = nowIso();
    stateNow.updatedAt = nowIso();
    writeJson(statePath, stateNow);
  }
  try { syncMemory(dir, { write: true }); } catch { /* project memory is best-effort */ }
  console.log(JSON.stringify({
    ok: true, report: reportPath, reportUrl, autoOpen, shouldReopen: autoOpen, engine: 'vue', copiedFiles,
    achieved: data.meta.achieved, keptRound: data.meta.keptRound, rounds: data.rounds.map((r) => r.round),
    gallerySlots: data.gallery.slots.length,
    systems: { issues: data.issues ? data.issues.summary : null, calibrationWarnings: data.calibration ? data.calibration.warnings.length : null, budget: data.budget ? data.budget.status : null, localPatterns: data.localPatterns ? data.localPatterns.count : 0 },
  }, null, 2));
}

// ---------------------------------------------------------------------------
// v4 systems: task runner, budget ledger, issues, coverage/visual diff,
// calibration, worktrees, verify, integrity, compare, memory
// ---------------------------------------------------------------------------
function usagePath(dir) { return pj(dir, 'usage.jsonl'); }
function readUsageEntries(dir) {
  const p = usagePath(dir);
  if (!exists(p)) return [];
  const out = [];
  for (const line of readText(p).split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    try { const e = JSON.parse(t); if (e && typeof e === 'object') out.push(e); } catch { /* ignore partial line */ }
  }
  return out;
}
function appendUsage(dir, raw, config) {
  const entry = normalizeUsageEntry(raw, config);
  ensureDir(dir);
  fs.appendFileSync(usagePath(dir), JSON.stringify(entry) + '\n', 'utf8');
  return entry;
}
function budgetBrief(summary) {
  const { entries, ...rest } = summary;
  return rest;
}
function budgetForCouncil(dir, config) { return summarizeBudget(config, readUsageEntries(dir)); }
function recordGateUsage(dir, round, config) {
  const entries = readUsageEntries(dir);
  const taskId = `gate:${round}`;
  if (entries.some((e) => e.kind === 'gate' && e.taskId === taskId)) return null;
  return appendUsage(dir, { kind: 'gate', calls: 3, model: 'gate', round: String(round), taskId, note: 'detect + audit + critique (A/B)' }, config);
}

function cmdBudget(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs budget <councilDir> [--json]  |  budget <councilDir> add --kind judge --model <m> [--tokens-in N --tokens-out N --cost X --duration-ms N --round R --task ID --note "..."]');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  if (pos[2] === 'add' || flags.add === true) {
    const kind = flags.kind ? String(flags.kind) : 'judge';
    if (!USAGE_KINDS.includes(kind)) fail(`--kind لازم واحد من: ${USAGE_KINDS.join(', ')}`);
    const entry = appendUsage(dir, {
      kind, calls: flags.calls, model: flags.model || '', round: flags.round || '',
      taskId: flags.task || flags['task-id'] || '',
      tokensIn: flags['tokens-in'], tokensOut: flags['tokens-out'],
      cost: flags.cost !== undefined && flags.cost !== true && flags.cost !== '' ? Number(flags.cost) : null,
      durationMs: flags['duration-ms'], status: flags.status || 'ok', note: flags.note || '',
    }, config);
    const sum = budgetForCouncil(dir, config);
    console.log(JSON.stringify({
      ok: true, added: entry, budget: budgetBrief(sum), usageFile: usagePath(dir),
      note: sum.exhausted ? '⚠ الميزانية خلصت — لازم موافقة المستخدم قبل أي نداء جديد.' : 'اتسجلت في usage.jsonl.',
    }, null, 2));
    return;
  }
  const sum = budgetForCouncil(dir, config);
  console.log(JSON.stringify({
    ok: true, ...sum, usageFile: usagePath(dir),
    note: sum.configured ? (sum.exhausted ? '⚠ الميزانية خلصت.' : sum.warnings.length ? '⚠ قربت من حد الميزانية.' : 'الميزانية في الحدود.') : 'مفيش budget في config — السجل شغال بس بدون حدود. استخدم budget add لتسجيل الاستهلاك.',
  }, null, 2));
}

// ---- task runner ----
function collectRoundTasks(dir, config, state, round) {
  const rd = roundDir(dir, round);
  const metaPath = pj(rd, 'round.json');
  if (!exists(metaPath)) fail(`الجولة ${round} مش متجهزة. شغّل prepare الأول.`);
  const meta = readJsonLoose(metaPath);
  const tasks = [];
  const add = (t) => {
    const task = {
      taskId: t.taskId, kind: t.kind, seat: t.seat || null, label: t.label || t.seat || t.taskId,
      group: t.group || null, criteria: t.criteria || null, skill: t.skill || null,
      model: t.model || null, packageDir: t.packageDir || '', taskPath: t.taskPath || '', outputPath: t.outputPath || '',
      validate: t.validate,
    };
    let status = 'pending', errors = [];
    if (task.outputPath && exists(task.outputPath)) {
      try {
        const parsed = readJsonLoose(task.outputPath);
        const v = task.validate(parsed);
        if (v && v.ok) status = 'complete';
        else { status = 'invalid'; errors = (v && v.errors) || ['رد غير صالح']; }
      } catch (e) { status = 'invalid'; errors = [e.message]; }
    }
    tasks.push({ ...task, status, ...(errors.length ? { errors } : {}) });
  };
  const overallTask = (seat) => {
    const pkg = meta.packages && meta.packages[seat.id];
    if (!pkg || !pkg.task || !pkg.output) return;
    add({
      taskId: `overall:${seat.id}`, kind: 'overall', seat: seat.id, label: seat.label,
      model: resolveJudgeModel(config, 'overall', seat), packageDir: pkg.dir, taskPath: pkg.task, outputPath: pkg.output,
      validate: (parsed) => validateScoreResult(parsed, seat),
    });
  };
  let waitingOverall = !(meta.overall && meta.overall.generated);
  if (isSuperQuick(config)) {
    const seats = activeSeats(config);
    for (const seat of seats) {
      const pkg = meta.packages && meta.packages[seat.id];
      if (!pkg || !pkg.task || !pkg.output) continue;
      if (seat.kind === 'overall') {
        add({
          taskId: `overall:${seat.id}`, kind: 'overall', seat: seat.id, label: seat.label,
          model: resolveJudgeModel(config, 'overall', seat), packageDir: pkg.dir, taskPath: pkg.task, outputPath: pkg.output,
          validate: (parsed) => validateScoreResult(parsed, seat),
        });
      } else {
        const needsCompare = !!(pkg.compare && seat.kind === 'image');
        add({
          taskId: `score:${seat.id}`, kind: 'score', seat: seat.id, label: seat.label,
          criteria: seat.owns, model: resolveJudgeModel(config, seat.kind, seat), packageDir: pkg.dir, taskPath: pkg.task, outputPath: pkg.output,
          validate: seat.kind === 'image' ? (parsed) => validateSuperImageResult(parsed, seat, needsCompare) : (parsed) => validateScoreResult(parsed, seat),
        });
      }
    }
  } else if (isQuick(config)) {
    const groupsById = new Map(quickGroupDefs(config).map((g) => [g.suffix, g]));
    const quick = meta.quick || { groups: {} };
    for (const [suffix, qc] of Object.entries(quick.groups || {})) {
      const g = groupsById.get(suffix);
      if (!g) continue;
      if (qc.choice && qc.choice.task && qc.choice.output) {
        add({
          taskId: `choice:${suffix}`, kind: 'choice', group: suffix, criteria: g.keys, label: `${g.labelAr} — اختيار المهارات`,
          model: modelRef(config.judgeModel), packageDir: qc.choice.dir, taskPath: qc.choice.task, outputPath: qc.choice.output,
          validate: (parsed) => validateChoiceResult(parsed, g, qc.pool || g.pool || []),
        });
      }
      for (const [skill, pkg] of Object.entries(qc.skills || {})) {
        if (!pkg || !pkg.task || !pkg.output) continue;
        add({
          taskId: `skill:${suffix}:${skill}`, kind: 'skill', group: suffix, criteria: g.keys, skill, label: `${g.labelAr} — ${skill}`,
          model: modelRef(config.judgeModel), packageDir: pkg.dir, taskPath: pkg.task, outputPath: pkg.output,
          validate: (parsed) => validateQuickSkillResult(parsed, g, skill),
        });
      }
      if (qc.image && qc.image.task && qc.image.output) {
        add({
          taskId: `image:${suffix}`, kind: 'image', group: suffix, criteria: g.keys, label: `${g.labelAr} — صور`,
          model: resolveJudgeModel(config, 'image', null), packageDir: qc.image.dir, taskPath: qc.image.task, outputPath: qc.image.output,
          validate: (parsed) => validateScoreResult(parsed, qc.image.seat),
        });
      }
    }
    for (const seat of overallSeats(config)) overallTask(seat);
  } else {
    for (const seat of regularPanelSeats(config)) {
      const pkg = meta.packages && meta.packages[seat.id];
      if (!pkg || !pkg.task || !pkg.output) continue;
      add({
        taskId: `score:${seat.id}`, kind: 'score', seat: seat.id, label: seat.label, criteria: seat.owns,
        model: resolveJudgeModel(config, seat.kind, seat), packageDir: pkg.dir, taskPath: pkg.task, outputPath: pkg.output,
        validate: (parsed) => validateScoreResult(parsed, seat),
      });
      if (pkg.compare && pkg.compare.task && pkg.compare.output) {
        add({
          taskId: `compare:${seat.id}`, kind: 'compare', seat: seat.id, label: `${seat.label} — مقارنة عمياء`,
          model: resolveJudgeModel(config, seat.kind, seat), packageDir: pkg.compare.dir, taskPath: pkg.compare.task, outputPath: pkg.compare.output,
          validate: (parsed) => validateCompareResult(parsed, seat),
        });
      }
    }
    for (const seat of overallSeats(config)) overallTask(seat);
  }
  return { round, roundDir: rd, meta, tasks, waitingOverall };
}

function cmdTasks(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs tasks <councilDir> [round] [--json]');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  const round = pos[2] || state.keptRound || '00';
  if (!validRoundId(round)) fail('round غير صالح (مثل 00 أو 01).');
  const collected = collectRoundTasks(dir, config, state, round);
  const pending = collected.tasks.filter((t) => t.status === 'pending' || t.status === 'invalid');
  const counts = {
    total: collected.tasks.length,
    complete: collected.tasks.filter((t) => t.status === 'complete').length,
    pending: collected.tasks.filter((t) => t.status === 'pending').length,
    invalid: collected.tasks.filter((t) => t.status === 'invalid').length,
  };
  console.log(JSON.stringify({
    ok: true, round, mode: config.mode || 'deep',
    waitingOverall: collected.waitingOverall,
    counts, nextTask: pending[0] || null,
    budget: budgetBrief(budgetForCouncil(dir, config)),
    tasks: collected.tasks,
    note: 'شغّل كل مهمة في جلسة مستقلة ثم سلّم الناتج بـ: council.mjs submit <dir> <round> --task <taskId> --file <result.json> [--tokens-in N --tokens-out N --duration-ms N]. الـ submit بيتحقق من الـ schema ويسجّل الاستهلاك تلقائيًا.',
  }, null, 2));
}

function cmdSubmit(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  const round = pos[2];
  if (!pos[1] || !validRoundId(round)) fail('استخدم: council.mjs submit <councilDir> <round> --task <taskId> --file <result.json> [--tokens-in N --tokens-out N --cost X --duration-ms N]');
  if (!flags.task) fail('محتاج --task <taskId> (شوف tasks <dir> <round>).');
  if (!flags.file) fail('محتاج --file <result.json>.');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  const collected = collectRoundTasks(dir, config, state, round);
  const task = collected.tasks.find((t) => t.taskId === String(flags.task));
  if (!task) fail(`مهمة غير معروفة: ${flags.task}. شوف tasks <dir> ${round}.`);
  const filePath = path.resolve(String(flags.file));
  if (!exists(filePath)) fail(`ملف النتيجة مش موجود: ${filePath}`);
  let parsed;
  try { parsed = readJsonLoose(filePath); } catch (e) { fail(e.message); }
  const usageKind = task.kind === 'overall' ? 'overall' : task.kind === 'compare' ? 'compare' : 'judge';
  const tokensIn = Number(flags['tokens-in'] || 0), tokensOut = Number(flags['tokens-out'] || 0), durationMs = Number(flags['duration-ms'] || 0);
  const model = flags.model ? String(flags.model) : (task.model || '');
  const usageRaw = {
    kind: usageKind, calls: 1, model, round: String(round), taskId: task.taskId,
    tokensIn, tokensOut, cost: flags.cost !== undefined && flags.cost !== true && flags.cost !== '' ? Number(flags.cost) : null,
    durationMs, note: flags.note ? String(flags.note) : '',
  };
  if (config.budget && !flags['allow-over-budget']) {
    const chk = checkBudgetForAddition(config, readUsageEntries(dir), usageRaw);
    if (!chk.ok) {
      console.log(JSON.stringify({ ok: false, code: 'BUDGET_EXHAUSTED', taskId: task.taskId, message: chk.message, over: chk.over || [], budget: budgetBrief(budgetForCouncil(dir, config)) }, null, 2));
      process.exitCode = 2;
      return;
    }
  }
  let v;
  try { v = task.validate(parsed); } catch (e) { v = { ok: false, errors: [e.message] }; }
  if (!v || !v.ok) {
    const entry = appendUsage(dir, { ...usageRaw, status: 'invalid', note: flags.note || `validation failed: ${((v && v.errors) || []).slice(0, 2).join(' | ')}` }, config);
    console.log(JSON.stringify({
      ok: false, code: 'VALIDATION_FAILED', taskId: task.taskId, errors: (v && v.errors) || ['رد غير صالح'],
      attempt: entry, budget: budgetBrief(budgetForCouncil(dir, config)),
      retry: 'صلّح الرد في جلسة الحاكم نفسه (نفس الحزمة) وسلّمه تاني — الـ attempts كلها مسجلة في usage.jsonl.',
    }, null, 2));
    process.exitCode = 2;
    return;
  }
  writeJson(task.outputPath, parsed);
  const entry = appendUsage(dir, { ...usageRaw, status: 'ok' }, config);
  const after = collectRoundTasks(dir, config, state, round);
  const nextTask = after.tasks.find((t) => t.status === 'pending' || t.status === 'invalid') || null;
  console.log(JSON.stringify({
    ok: true, taskId: task.taskId, kind: task.kind, status: 'complete', output: task.outputPath,
    usage: entry, budget: budgetBrief(budgetForCouncil(dir, config)), nextTask,
    next: nextTask ? 'كمّل المهام الباقية أو اعمل ingest لو خلصت.' : (after.waitingOverall ? 'شغّل overall <dir> <round> لتوليد مهام حكام الشكل العام ثم كمّلها.' : 'كل المهام خلصت — اعمل ingest <dir> <round>.'),
  }, null, 2));
}

// ---- issues lifecycle ----
function manualIssuesPath(dir) { return pj(dir, 'issues-manual.json'); }
function readManualIssues(dir) {
  const p = manualIssuesPath(dir);
  if (!exists(p)) return { schema: 'oumara-ui-rating/issues-manual@1', updatedAt: null, entries: {} };
  try {
    const d = readJsonLoose(p);
    return { schema: 'oumara-ui-rating/issues-manual@1', updatedAt: d.updatedAt || null, entries: d.entries && typeof d.entries === 'object' ? d.entries : {} };
  } catch { return { schema: 'oumara-ui-rating/issues-manual@1', updatedAt: null, entries: {} }; }
}
function writeManualIssues(dir, doc) {
  doc.schema = 'oumara-ui-rating/issues-manual@1';
  doc.updatedAt = nowIso();
  writeJson(manualIssuesPath(dir), doc);
}

function buildIssueObservations(dir, config, state) {
  const rounds = [];
  for (const sr of (state.rounds || [])) {
    const round = sr.round;
    if (round === '00b') continue;
    const summary = readSummary(dir, round);
    if (!summary || !summary.complete) continue;
    const rd = roundDir(dir, round);
    const findings = [];
    for (const b of summary.blockers || []) {
      findings.push({ key: issueKey('blocker', b), type: 'blocker', severity: 'blocker', title: b.title || '', criterion: b.criterion || '', seat: b.seat || '', where: b.where || '', why: b.why || '', suggestion: '' });
    }
    for (const g of summary.gaps || []) {
      findings.push({ key: issueKey('gap', { seat: g.seat || '', criterion: g.criterion || '', text: g.text || '' }), type: 'gap', severity: 'gap', title: g.text || '', text: g.text || '', criterion: g.criterion || '', seat: g.seat || '' });
    }
    for (const pg of summary.patternGaps || []) {
      findings.push({
        key: issueKey('pattern', { patternId: pg.patternId || 'custom', title: pg.title || '' }), type: 'pattern', severity: pg.severity || 'P2',
        title: pg.title || '', criterion: pg.indicator || '', patternId: pg.patternId || 'custom', seat: pg.seat || '',
        where: pg.where || '', why: pg.why || '', suggestion: pg.suggestion || '',
      });
    }
    const gate = readGate(rd);
    if (gate) {
      for (const f of gateAllFindings(gate)) {
        if (f.overridden === true) continue;
        findings.push({
          key: issueKey('gate', { gateId: f.id }), type: 'gate', severity: f.severity, title: f.what || f.id, gateId: f.id,
          criterion: '', seat: f.source || '', where: f.where || '', why: f.what || '', suggestion: f.fix || '',
        });
      }
    }
    const isBaseline = round === '00';
    const keep = isBaseline || !!sr.kept;
    const currentCandidate = !isBaseline && sr.role === 'candidate' && !sr.decided && summary.complete;
    rounds.push({ round, role: sr.role || roundRole(round), effective: keep || currentCandidate, findings });
  }
  return rounds;
}

function computeLedgerForCouncil(dir, config, state) {
  const manual = readManualIssues(dir).entries || {};
  return computeIssueLedger({
    rounds: buildIssueObservations(dir, config, state),
    dismissedBlockers: state.dismissedBlockers || [],
    dismissedGateFindings: state.dismissedGateFindings || [],
    manual,
  });
}
function syncIssuesFile(dir, config, state) {
  const ledger = computeLedgerForCouncil(dir, config, state);
  writeJson(pj(dir, 'issues.json'), ledger);
  return ledger;
}

function cmdIssues(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs issues <councilDir> [--json] [--set IS-1=accepted-debt --note "…"] [--import-review <review.json>]');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  const manualDoc = readManualIssues(dir);
  let ledger = computeLedgerForCouncil(dir, config, state);
  const updated = [];
  const ALLOWED_MANUAL = ['open', 'in_fix', 'accepted-debt', 'dismissed'];
  if (flags.set) {
    for (const part of String(flags.set).split(',').map((x) => x.trim()).filter(Boolean)) {
      const [id, st] = part.split('=');
      if (!id || !st) fail('استخدم --set IS-1=accepted-debt (open|in_fix|accepted-debt|dismissed).');
      if (!ALLOWED_MANUAL.includes(st)) fail(`حالة غير مسموحة "${st}" — استخدم: ${ALLOWED_MANUAL.join(' | ')}.`);
      const item = ledger.items.find((x) => x.id === id);
      if (!item) fail(`Issue غير موجود: ${id}`);
      const prev = manualDoc.entries[item.key] || {};
      manualDoc.entries[item.key] = {
        ...prev, status: st,
        note: flags.note !== undefined ? String(flags.note) : (prev.note || ''),
        updatedAt: nowIso(),
      };
      updated.push({ id: item.id, key: item.key, status: st, title: item.title });
    }
    writeManualIssues(dir, manualDoc);
    ledger = computeLedgerForCouncil(dir, config, state);
  } else if (flags['import-review']) {
    const file = path.resolve(String(flags['import-review']));
    if (!exists(file)) fail(`ملف المراجعة مش موجود: ${file}`);
    const rev = readJsonLoose(file);
    const notes = Array.isArray(rev.issueNotes) ? rev.issueNotes : [];
    const byId = new Map(ledger.items.map((x) => [x.id, x]));
    for (const n of notes) {
      const item = n && byId.get(String(n.id));
      if (!item) continue;
      const hasStatus = !!(n.status && ALLOWED_MANUAL.includes(n.status));
      const hasNote = n.note !== undefined;
      if (!hasStatus && !hasNote) continue;
      const prev = manualDoc.entries[item.key] || {};
      manualDoc.entries[item.key] = {
        ...prev,
        ...(hasStatus ? { status: n.status } : {}),
        ...(hasNote ? { note: String(n.note) } : {}),
        updatedAt: nowIso(),
      };
      updated.push({ id: item.id, status: hasStatus ? n.status : (prev.status || null), note: hasNote ? n.note : prev.note });
    }
    writeManualIssues(dir, manualDoc);
    ledger = computeLedgerForCouncil(dir, config, state);
  }
  writeJson(pj(dir, 'issues.json'), ledger);
  console.log(JSON.stringify({
    ok: true, ...ledger, manualFile: manualIssuesPath(dir),
    ...(updated.length ? { updated } : {}),
    note: ledger.summary.open || ledger.summary.regressed ? 'فيه ملاحظات لسه مفتوحة/راجعة — دخّلها في fixbrief واتأكد إنها اتقفلت.' : 'مفيش ملاحظات مفتوحة.',
  }, null, 2));
}

// ---- calibration ----
function loadCalibrationRounds(dir, config, state) {
  const rounds = [];
  for (const sr of (state.rounds || [])) {
    const round = sr.round;
    if (round === '00b') continue;
    const summary = readSummary(dir, round);
    if (!summary) continue;
    const rd = roundDir(dir, round);
    const details = {};
    const jd = pj(rd, 'judges');
    if (exists(jd)) {
      for (const f of fs.readdirSync(jd).filter((x) => x.endsWith('.json')).sort()) {
        const id = f.replace(/\.json$/, '');
        try {
          let raw = readJsonLoose(pj(jd, f));
          if (summary.legacy) raw = normalizeLegacyJudgeDetail(raw, config);
          details[id] = cleanDetail(raw);
        } catch { /* skip unreadable */ }
      }
    }
    rounds.push({ round, summary, details });
  }
  return rounds;
}
function refreshCalibration(dir, config, state) {
  const cal = computeCalibration({ config, rounds: loadCalibrationRounds(dir, config, state) });
  writeJson(pj(dir, 'calibration.json'), cal);
  return cal;
}
function cmdCalibration(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs calibration <councilDir> [--json]');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  const cal = refreshCalibration(dir, config, state);
  console.log(JSON.stringify({
    ok: true, ...cal, file: pj(dir, 'calibration.json'),
    note: cal.warnings.length ? '⚠ فيه حكام محتاجين مراجعة/معايرة — التفاصيل في warnings.' : 'الحكام متسقين مع اللجنة في حدود العتبات.',
    privacy: 'المعايرة للعرض والقرار بس — ممنوع تتضاف الـ calibration أو الانحياز في حزم الحكام.',
  }, null, 2));
}

// ---- coverage + shot-diff ----
function cmdCoverage(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  const round = pos[2];
  if (!pos[1] || !validRoundId(round)) fail('استخدم: council.mjs coverage <councilDir> <round> [--recompute] [--save]');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  const rd = roundDir(dir, round);
  let cov = null, source = 'stored';
  if (!flags.recompute && exists(pj(rd, 'coverage.json'))) {
    try { cov = readJsonLoose(pj(rd, 'coverage.json')); } catch { cov = null; }
  }
  if (!cov) {
    const manPath = pj(rd, 'evidence', 'manifest.json');
    if (!exists(manPath)) fail(`مفيش evidence manifest للجولة ${round}.`);
    cov = computeCoverage(config, readJsonLoose(manPath));
    source = 'computed';
    if (flags.save || exists(pj(rd, 'round.json'))) writeJson(pj(rd, 'coverage.json'), cov);
  }
  console.log(JSON.stringify({
    ok: true, round, source, ...cov, file: pj(rd, 'coverage.json'),
    note: cov.ok ? 'تغطية الأدلة كاملة حسب النطاق.' : 'فيه نواقص تغطية — كمّلها قبل التحكيم أو سجّل gaps.',
  }, null, 2));
}

function cmdShotDiff(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs shot-diff <councilDir> [round] [--base <round>] [--threshold 0.02] [--no-save]');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  const round = pos[2] || state.keptRound;
  if (!validRoundId(round)) fail('round غير صالح (مثل 01 أو 02).');
  let base = flags.base ? String(flags.base) : null;
  if (base && !/^00b?$|^\d+r?$/.test(base)) fail('--base لازم round صالح (مثل 00 أو 01).');
  if (!base) {
    const kept = ['00', ...(state.rounds || []).filter((r) => r.role === 'candidate' && r.kept).map((r) => r.round)].filter((r) => r !== round);
    base = kept[kept.length - 1] || '00';
  }
  if (base === round) fail('مش ممكن تقارن الجولة بنفسها — حدد --base مختلف.');
  const baseDir = pj(roundDir(dir, base), 'evidence');
  const candDir = pj(roundDir(dir, round), 'evidence');
  if (!exists(pj(baseDir, 'manifest.json'))) fail(`مفيش أدلة للجولة الأساس ${base}.`);
  if (!exists(pj(candDir, 'manifest.json'))) fail(`مفيش أدلة للجولة ${round}.`);
  const threshold = flags.threshold !== undefined ? Number(flags.threshold) : config.visualDiff.threshold;
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) fail('--threshold لازم من 0 لـ 1.');
  const diff = buildVisualDiff({ baseDir, candDir, round, baseRound: base, threshold });
  const outFile = pj(roundDir(dir, round), 'visual-diff.json');
  if (!flags['no-save']) writeJson(outFile, diff);
  console.log(JSON.stringify({
    ok: true, ...diff, file: flags['no-save'] ? null : outFile,
    files: diff.files.map(({ grid, ...rest }) => rest),
    note: diff.identical ? 'مفيش تغيير بصري عن الجولة الأساس.' : `فيه ${diff.changedFiles} ملف متغير — راجع الخريطة في visual-diff.json.`,
  }, null, 2));
}

// ---- fix verification (commands) ----
function tailText(s, n = 4000) {
  const t = String(s || '');
  return t.length > n ? t.slice(t.length - n) : t;
}
function cmdVerify(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  const round = pos[2];
  if (!pos[1] || !validRoundId(round)) fail('استخدم: council.mjs verify <councilDir> <round> [--file verify.json | --commands "npm test"] [--cwd path] [--timeout ms]');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  let cmds = [];
  let cmdSource = '';
  if (flags.file) {
    const f = path.resolve(String(flags.file));
    if (!exists(f)) fail(`ملف التحقق مش موجود: ${f}`);
    const doc = readJsonLoose(f);
    cmdSource = 'file';
    if (Array.isArray(doc)) cmds = doc;
    else if (Array.isArray(doc.commands)) cmds = doc.commands;
    else if (typeof doc.command === 'string') cmds = [doc.command];
  } else if (flags.commands) {
    const raw = String(flags.commands);
    cmdSource = 'flags';
    if (raw.trim().startsWith('[')) {
      try { cmds = JSON.parse(raw); } catch { cmds = [raw]; }
    } else cmds = [raw];
  } else if (config.verify && Array.isArray(config.verify.commands) && config.verify.commands.length) {
    if (flags['allow-config-verify'] !== true) {
      fail('أوامر verify جاية من config.verify — التشغيل التلقائي محتاج flag صريح: --allow-config-verify (أو استخدم --commands "…" / --file verify.json). راجع الأوامر قبل السماح.');
    }
    cmdSource = 'config';
    cmds = config.verify.commands.slice();
  }
  cmds = (Array.isArray(cmds) ? cmds : []).map((x) => (typeof x === 'string' ? x.trim() : (x && typeof x.command === 'string' ? x.command.trim() : ''))).filter(Boolean);
  if (!cmds.length) fail('مفيش أوامر تحقق — استخدم --file verify.json أو --commands "…" أو حط verify.commands في config وشغّل بـ --allow-config-verify.');
  const cwd = flags.cwd ? path.resolve(String(flags.cwd)) : (config.project.root && exists(config.project.root) ? config.project.root : path.dirname(dir));
  if (!exists(cwd)) fail(`cwd مش موجود: ${cwd}`);
  const timeout = Number(flags.timeout) > 0 ? Number(flags.timeout) : 300000;
  const results = [];
  for (const command of cmds) {
    const started = Date.now();
    const r = spawnSync(command, { cwd, shell: true, encoding: 'utf8', timeout, maxBuffer: 20 * 1024 * 1024 });
    const exitCode = typeof r.status === 'number' ? r.status : 1;
    const ok = exitCode === 0 && !r.error;
    results.push({
      command, exitCode, ok, durationMs: Date.now() - started,
      ...(r.error ? { error: String(r.error.message || r.error) } : {}),
      stdoutTail: tailText(r.stdout), stderrTail: tailText(r.stderr),
    });
  }
  const status = results.every((r) => r.ok) ? 'pass' : 'fail';
  const doc = { schema: 'oumara-ui-rating/verify@1', round, ranAt: nowIso(), cwd, timeoutMs: timeout, status, source: cmdSource, commands: results };
  const file = pj(roundDir(dir, round), 'verify.json');
  writeJson(file, doc);
  console.log(JSON.stringify({
    ok: true, round, status, file,
    passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length,
    commands: results.map(({ command, exitCode, ok, durationMs, error }) => ({ command, exitCode, ok, durationMs, ...(error ? { error } : {}) })),
    note: status === 'pass' ? 'كل أوامر التحقق نجحت — اتسجلت في verify.json.' : '⚠ فيه أمر فشل — صلّحه وأعد verify قبل target (فشل verify بيمنع achieved).',
  }, null, 2));
}

// ---- worktrees (isolated fix transactions) ----
function worktreesPath(dir) { return pj(dir, 'worktrees.json'); }
function readWorktrees(dir) {
  const p = worktreesPath(dir);
  if (!exists(p)) return { schema: 'oumara-ui-rating/worktrees@1', entries: [] };
  try { const d = readJsonLoose(p); return { schema: 'oumara-ui-rating/worktrees@1', entries: Array.isArray(d.entries) ? d.entries : [] }; }
  catch { return { schema: 'oumara-ui-rating/worktrees@1', entries: [] }; }
}
function writeWorktrees(dir, doc) { doc.updatedAt = nowIso(); writeJson(worktreesPath(dir), doc); }
function gitRun(root, args) {
  return spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
}
function cmdWorktrees(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs worktrees <councilDir> [--list] [--create <label>] [--merge <label>] [--discard <label> --yes]');
  const { config, state } = loadCouncil(dir);
  requireState(state);
  const doc = readWorktrees(dir);
  const ctx = findGitContext(dir);
  if (!ctx) fail('المشروع مش git repo — worktrees محتاجة git. كمّل بدونها أو اعمل git init بعد موافقة المستخدم.');
  const labelArg = flags.create || flags.merge || flags.discard;
  if (flags.create) {
    const label = String(flags.create).trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-_]{1,40}$/.test(label)) fail('اسم worktree لازم أحرف صغيرة/أرقام/شرطات (2–41).');
    if (doc.entries.some((e) => e.label === label && e.status === 'active')) fail(`فيه worktree نشط بالاسم "${label}" — استخدمه أو discard الأول.`);
    ensureOumaraGitExcluded(dir);
    ensureDir(pj(dir, 'worktrees'));
    const wtPath = pj(dir, 'worktrees', label);
    if (exists(wtPath)) fail(`المسار موجود بالفعل: ${wtPath}`);
    const branch = `oumara/${config.slug}/${label}`;
    const base = flags.from ? String(flags.from) : 'HEAD';
    if (/^-/.test(base)) fail('--from لازم يكون اسم branch/commit، مش option.');
    if (flags.round && !validRoundId(flags.round)) fail(`--round غير صالح: "${flags.round}".`);
    const rev = gitRun(ctx.root, ['rev-parse', '--verify', '--quiet', `${base}^{commit}`]);
    if (rev.status !== 0) fail(`--from ref مش موجود: "${base}".`);
    const r = gitRun(ctx.root, ['worktree', 'add', '-b', branch, wtPath, base]);
    if (r.status !== 0) fail(`git worktree add فشل:\n${(r.stderr || r.stdout || '').trim()}`);
    const entry = { label, branch, path: wtPath, base, status: 'active', createdAt: nowIso(), ...(flags.round ? { round: String(flags.round) } : {}) };
    doc.entries.push(entry);
    writeWorktrees(dir, doc);
    console.log(JSON.stringify({
      ok: true, created: entry, worktreesFile: worktreesPath(dir),
      hint: `شغّل الـ worker جوه ${wtPath} على branch ${branch}. بعد نجاح verify: worktrees <dir> --merge ${label} (أو --discard ${label} --yes).`,
    }, null, 2));
    return;
  }
  if (flags.merge) {
    const label = String(flags.merge).trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-_]{1,40}$/.test(label)) fail('اسم worktree غير صالح.');
    const entry = doc.entries.find((e) => e.label === label);
    if (!entry) fail(`مفيش worktree بالاسم "${label}".`);
    if (entry.status !== 'active') fail(`الـ worktree "${label}" حالته ${entry.status} — مش active.`);
    if (entry.branch !== `oumara/${config.slug}/${label}`) fail('بيانات worktrees.json مش متوافقة مع الاسم (branch غير متوقع) — ارفضت العملية.');
    const r = gitRun(ctx.root, ['merge', '--no-ff', '-m', `oumara: integrate ${label} (${config.slug})`, entry.branch]);
    if (r.status !== 0) fail(`git merge فشل — حل التعارضات بنفسك أو ادمج يدويًا:\n${(r.stderr || r.stdout || '').trim()}`);
    entry.status = 'merged';
    entry.mergedAt = nowIso();
    writeWorktrees(dir, doc);
    const wtRoot = path.resolve(dir, 'worktrees');
    const cleanup = flags.cleanup && entry.path && path.dirname(path.resolve(entry.path)) === wtRoot && path.basename(path.resolve(entry.path)) === label
      ? gitRun(ctx.root, ['worktree', 'remove', '--force', '--', entry.path]) : null;
    console.log(JSON.stringify({ ok: true, merged: entry, ...(cleanup ? { cleanupStatus: cleanup.status } : {}) }, null, 2));
    return;
  }
  if (flags.discard) {
    if (flags.yes !== true) fail('discard محتاج --yes (بيشيل worktree الـ worker وbranch اللي أنشأه الأمر ده).');
    const label = String(flags.discard).trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-_]{1,40}$/.test(label)) fail('اسم worktree غير صالح.');
    const entry = doc.entries.find((e) => e.label === label);
    if (!entry) fail(`مفيش worktree بالاسم "${label}".`);
    const wtRoot = path.resolve(dir, 'worktrees');
    const entryPath = path.resolve(String(entry.path || ''));
    if (entry.branch !== `oumara/${config.slug}/${label}` || path.dirname(entryPath) !== wtRoot || path.basename(entryPath) !== label) {
      fail('بيانات worktrees.json مش متوافقة مع الاسم (path/branch غير متوقع) — ارفضت العملية.');
    }
    gitRun(ctx.root, ['worktree', 'remove', '--force', '--', entryPath]);
    gitRun(ctx.root, ['branch', '-D', entry.branch]);
    entry.status = 'discarded';
    entry.discardedAt = nowIso();
    writeWorktrees(dir, doc);
    console.log(JSON.stringify({ ok: true, discarded: entry }, null, 2));
    return;
  }
  console.log(JSON.stringify({
    ok: true, gitRoot: ctx.root, worktreesFile: worktreesPath(dir),
    worktrees: doc.entries,
    active: doc.entries.filter((e) => e.status === 'active').length,
    hint: '--create <label> ينشئ worktree+branch معزول للـ worker، --merge يدمجه بعد verify، --discard label --yes يلغيه.',
  }, null, 2));
}

// ---- integrity audit ----
function cmdIntegrity(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs integrity <councilDir> [--json]');
  const errors = [], warnings = [], checks = {};
  let config = null, state = null;
  try { const loaded = loadCouncil(dir); config = loaded.config; state = loaded.state; checks.configValid = true; }
  catch (e) { errors.push(`config: ${e.message}`); }
  if (!state) {
    if (config) errors.push('state.json مش موجود — المجلس مش مهيأ بالكامل.');
  } else {
    checks.stateValid = true;
    if (config) {
      const stateRounds = state.rounds || [];
      let evidenceChecked = 0, evidenceMissing = 0, evidenceMismatch = 0;
      const roundDirs = exists(pj(dir, 'rounds')) ? fs.readdirSync(pj(dir, 'rounds')).filter((x) => x.startsWith('round-')) : [];
      for (const sr of stateRounds) {
        const rd = roundDir(dir, sr.round);
        const metaP = pj(rd, 'round.json');
        const sumP = pj(rd, 'summary.json');
        if (!exists(metaP)) {
          if (sr.complete) errors.push(`round ${sr.round}: state بيقول complete بس round.json مش موجود.`);
          else warnings.push(`round ${sr.round}: متسجل في state بدون round.json (prepare ناقص؟).`);
          continue;
        }
        if (sr.complete && !exists(sumP)) errors.push(`round ${sr.round}: state بيقول complete بس summary.json مش موجود.`);
        if (sr.complete && ['skill', 'dual'].includes(config.panel) && !exists(pj(rd, 'gate', 'gate.json'))) warnings.push(`round ${sr.round}: gate.json مش موجود (مطلوب لوضع المهارات قبل ingest).`);
        let meta = null;
        try { meta = readJsonLoose(metaP); } catch (e) { errors.push(`round ${sr.round}: round.json تالف — ${e.message}`); }
        if (meta && Array.isArray(meta.evidenceHashes) && exists(pj(rd, 'evidence'))) {
          for (const h of meta.evidenceHashes) {
            const fp = pj(rd, 'evidence', h.file);
            if (!exists(fp)) { evidenceMissing++; continue; }
            evidenceChecked++;
            try { if (sha256File(fp) !== h.sha256) { evidenceMismatch++; errors.push(`round ${sr.round}: evidence/${h.file} hash مش مطابق — الدليل اتغيّر بعد prepare.`); } } catch { /* ignore */ }
          }
        }
      }
      for (const dn of roundDirs) {
        const rn = dn.replace(/^round-/, '');
        if (!stateRounds.some((r) => r.round === rn)) warnings.push(`rounds/${dn} موجود على القرص ومش مسجل في state.rounds.`);
      }
      checks.evidence = { checked: evidenceChecked, missing: evidenceMissing, mismatch: evidenceMismatch };
      checks.rounds = stateRounds.map((r) => ({ round: r.round, complete: !!r.complete, kept: !!r.kept, decided: !!r.decided }));
      checks.keptRound = state.keptRound || null;
      try {
        const ledger = computeLedgerForCouncil(dir, config, state);
        checks.issues = ledger.summary;
        if (exists(pj(dir, 'issues.json'))) {
          try { const stored = readJsonLoose(pj(dir, 'issues.json')); if (JSON.stringify(stored.summary) !== JSON.stringify(ledger.summary)) warnings.push('issues.json مش متزامن مع الـ rounds — شغّل issues <dir> لتحديثه.'); } catch { warnings.push('issues.json تالف.'); }
        }
      } catch (e) { warnings.push(`issues: تعذّر الحساب — ${e.message}`); }
      try {
        const sum = budgetForCouncil(dir, config);
        checks.budget = { configured: sum.configured, status: sum.status, used: sum.used, limits: sum.limits };
        if (sum.exhausted) warnings.push('الميزانية خلصت (budget.exhausted) — ممنوع submit جديد بدون موافقة.');
      } catch { /* ignore */ }
      checks.calibration = exists(pj(dir, 'calibration.json')) ? (() => { try { const c = readJsonLoose(pj(dir, 'calibration.json')); return { warnings: (c.warnings || []).length, seats: (c.seats || []).length }; } catch { return null; } })() : null;
      checks.report = exists(pj(dir, 'report', 'index.html')) ? 'present' : 'missing';
      if (exists(pj(dir, '.council.lock'))) warnings.push('ملف .council.lock موجود — لو مفيش أمر شغال حاليًا امسحه.');
      checks.usageEntries = readUsageEntries(dir).length;
    }
  }
  console.log(JSON.stringify({
    ok: errors.length === 0, council: dir, errors, warnings, checks,
    note: errors.length ? 'فيه أخطاء سلامة لازم تتصلح.' : 'سلامة المجلس تمام (مفيش كسر في البيانات أو الأدلة).',
  }, null, 2));
}

// ---- cross-council compare + project memory ----
function buildCouncilSnapshot(dir) {
  const { config, state } = loadCouncil(dir);
  requireState(state);
  const lastRound = state.keptRound || '00';
  const summary = readSummary(dir, lastRound);
  let target = null;
  try { target = evaluateTarget({ config, state, dir, round: lastRound }); } catch { target = null; }
  const ledger = computeLedgerForCouncil(dir, config, state);
  const approved = [], rejected = [];
  for (const r of state.rounds || []) {
    const ps = loadPatternState(dir, r.round);
    if (!ps || !Array.isArray(ps.proposals)) continue;
    const after = patternDecisionsFor(dir, r.round);
    for (const p of after.approved) approved.push({ round: r.round, id: p.id, patternId: p.patternId, title: p.title });
    for (const p of after.rejected) rejected.push({ round: r.round, id: p.id, patternId: p.patternId, title: p.title });
  }
  const gate = readGate(roundDir(dir, lastRound));
  const calibration = exists(pj(dir, 'calibration.json')) ? readJsonLoose(pj(dir, 'calibration.json')) : null;
  const budget = budgetBrief(budgetForCouncil(dir, config));
  const snapshot = {
    dir, slug: config.slug, title: config.title, mode: config.mode || 'deep', quickVariant: config.quickVariant || null,
    panel: config.panel, runType: config.runType, keptRound: lastRound,
    roundsUsed: (state.rounds || []).filter((r) => r.role === 'candidate' && r.decided).length,
    achieved: !!(target && target.achieved), headline: summary ? summary.headline : null,
    indicators: Object.fromEntries(Object.entries((summary && summary.indicators) || {}).map(([k, v]) => [k, v.mean])),
    gate: gate ? { audit: gate.audit && gate.audit.score, critique: gate.critique && gate.critique.score } : null,
    issues: ledger.summary,
    patterns: { approved: approved.map((x) => x.patternId), rejected: rejected.map((x) => x.patternId) },
    budget: { configured: budget.configured, status: budget.status, used: budget.used, limits: budget.limits },
    calibrationWarnings: calibration ? (calibration.warnings || []).length : null,
    target: config.target,
  };
  return { snapshot, ledger, approved, rejected };
}

function cmdCompare(pos, flags) {
  const dirA = path.resolve(pos[1] || ''), dirB = path.resolve(pos[2] || '');
  if (!pos[1] || !pos[2]) fail('استخدم: council.mjs compare <councilDirA> <councilDirB> — يقارن مجلسين (مثلاً قبل التحسين وبعده أو إصدارين من المنتج).');
  const a = buildCouncilSnapshot(dirA).snapshot;
  const b = buildCouncilSnapshot(dirB).snapshot;
  const keys = [...new Set([...Object.keys(a.indicators || {}), ...Object.keys(b.indicators || {})])];
  const indicatorDeltas = {};
  for (const k of keys) {
    const av = a.indicators[k], bv = b.indicators[k];
    indicatorDeltas[k] = typeof av === 'number' && typeof bv === 'number' ? R4(bv - av) : null;
  }
  console.log(JSON.stringify({
    ok: true, a, b,
    delta: {
      headline: typeof a.headline === 'number' && typeof b.headline === 'number' ? R4(b.headline - a.headline) : null,
      indicators: indicatorDeltas,
      roundsUsed: b.roundsUsed - a.roundsUsed,
      issuesOpen: (b.issues.open + b.issues.regressed) - (a.issues.open + a.issues.regressed),
      gateAudit: a.gate && b.gate ? b.gate.audit - a.gate.audit : null,
      gateCritique: a.gate && b.gate ? b.gate.critique - a.gate.critique : null,
    },
  }, null, 2));
}

function memoryFilePath(dir, config) {
  if (config.project && config.project.root && exists(config.project.root)) return pj(config.project.root, '.oumara', 'ui-rating', 'memory.json');
  return pj(dir, 'memory.json');
}
function recomputeLearned(councils) {
  const rec = {}, app = {}, rej = {}, modes = {}, panels = {};
  for (const c of Object.values(councils || {})) {
    for (const t of c.openIssueTitles || []) rec[t] = (rec[t] || 0) + 1;
    for (const p of c.approvedPatterns || []) app[p] = (app[p] || 0) + 1;
    for (const p of c.rejectedPatterns || []) rej[p] = (rej[p] || 0) + 1;
    if (c.mode) modes[c.mode] = (modes[c.mode] || 0) + 1;
    if (c.panel) panels[c.panel] = (panels[c.panel] || 0) + 1;
  }
  const top = (o, n) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, n).map(([value, count]) => ({ value, count }));
  return { recurringIssues: top(rec, 12), approvedPatterns: top(app, 20), rejectedPatterns: top(rej, 20), modes, panels };
}
function syncMemory(dir, { write = true } = {}) {
  const { config, state } = loadCouncil(dir);
  requireState(state);
  const { snapshot, ledger, approved, rejected } = buildCouncilSnapshot(dir);
  const file = memoryFilePath(dir, config);
  let memory = exists(file) ? (() => { try { return readJsonLoose(file); } catch { return null; } })() : null;
  if (!memory || memory.schema !== 'oumara-ui-rating/memory@1') {
    memory = { schema: 'oumara-ui-rating/memory@1', updatedAt: nowIso(), projectRoot: config.project.root || '', councils: {}, learned: {} };
  }
  memory.councils = memory.councils && typeof memory.councils === 'object' ? memory.councils : {};
  const entry = {
    slug: config.slug, title: config.title, dir, updatedAt: nowIso(),
    mode: config.mode || 'deep', panel: config.panel, runType: config.runType, language: config.language,
    target: config.target, achieved: snapshot.achieved, headline: snapshot.headline, keptRound: snapshot.keptRound, roundsUsed: snapshot.roundsUsed,
    issues: snapshot.issues,
    openIssueTitles: ledger.items.filter((i) => ['open', 'regressed', 'in_fix'].includes(i.status)).map((i) => i.title).slice(0, 20),
    approvedPatterns: [...new Set(approved.map((x) => x.patternId))],
    rejectedPatterns: [...new Set(rejected.map((x) => x.patternId))],
    budget: snapshot.budget, calibrationWarnings: snapshot.calibrationWarnings,
  };
  memory.councils[config.slug] = entry;
  memory.learned = recomputeLearned(memory.councils);
  memory.updatedAt = nowIso();
  memory.projectRoot = config.project.root || memory.projectRoot || '';
  if (write) writeJson(file, memory);
  return { file, entry, memory };
}
function cmdMemory(pos, flags) {
  const dir = path.resolve(pos[1] || '');
  if (!pos[1]) fail('استخدم: council.mjs memory <councilDir> [--sync] [--json]');
  const sync = flags.sync === true || pos[2] === 'sync';
  const out = syncMemory(dir, { write: sync });
  console.log(JSON.stringify({
    ok: true, synced: sync, memoryFile: out.file, entry: out.entry,
    ...(sync ? { memory: out.memory } : { existing: exists(out.file) ? (() => { try { return readJsonLoose(out.file); } catch { return null; } })() : null }),
    note: sync ? 'اتحدثت ذاكرة المشروع — استخدمها في الـ intake (تفضيلات/ملاحظات متكررة/أنماط معتمدة) من غير ما تعرضها كأوامر على الحكام.' : 'دي معاينة بدون كتابة — زوّد --sync للتحديث.',
  }, null, 2));
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------
const COMMANDS = {
  init: cmdInit, inventory: cmdInventory, prepare: cmdPrepare, expand: cmdExpand, measure: cmdMeasure, gate: cmdGate, progress: cmdProgress, overall: cmdOverall, ingest: cmdIngest, noise: cmdNoise, diff: cmdDiff, decide: cmdDecide,
  migrate: cmdMigrate, behavior: cmdBehavior, dismiss: cmdDismiss, target: cmdTarget, fixbrief: cmdFixbrief, patterns: cmdPatterns, status: cmdStatus, councils: cmdCouncils, reset: cmdReset, doctor: cmdDoctor, report: cmdReport,
  'cleanup-info': cmdCleanupInfo, cleanup: cmdCleanup,
  // v4 systems
  tasks: cmdTasks, submit: cmdSubmit, budget: cmdBudget, issues: cmdIssues, coverage: cmdCoverage, 'shot-diff': cmdShotDiff,
  calibration: cmdCalibration, worktrees: cmdWorktrees, verify: cmdVerify, integrity: cmdIntegrity, compare: cmdCompare, memory: cmdMemory,
};
const LOCKED_COMMANDS = new Set(['prepare', 'expand', 'measure', 'gate', 'overall', 'ingest', 'noise', 'decide', 'migrate', 'behavior', 'dismiss', 'target', 'fixbrief', 'patterns', 'reset', 'report', 'cleanup', 'submit', 'coverage', 'shot-diff', 'calibration', 'worktrees', 'verify', 'issues', 'budget', 'memory']);
function lockDirFor(cmd, pos, flags) {
  if (!LOCKED_COMMANDS.has(cmd)) return null;
  const dir = pos[1] ? path.resolve(pos[1]) : null;
  if (!dir) return null;
  // Read-only forms skip the lock (budget summary, issues listing, memory preview, coverage without save).
  if (cmd === 'budget' && !(pos[2] === 'add' || flags.add === true)) return null;
  if (cmd === 'issues' && !flags.set && !flags['import-review']) return null;
  if (cmd === 'memory' && !(flags.sync === true || pos[2] === 'sync')) return null;
  if (cmd === 'coverage' && !flags.save && !flags.recompute) return null;
  return dir;
}
function runPostHooks(cmd, pos, flags) {
  const dir = pos[1] ? path.resolve(pos[1]) : null;
  if (!dir || !exists(pj(dir, 'state.json'))) return;
  try {
    if (['ingest', 'dismiss', 'decide', 'migrate', 'issues'].includes(cmd)) {
      const { config, state } = loadCouncil(dir);
      if (state) {
        if (cmd === 'ingest') refreshCalibration(dir, config, state);
        syncIssuesFile(dir, config, state);
      }
    }
    if (cmd === 'gate' && pos[2] && validRoundId(pos[2])) {
      const { config, state } = loadCouncil(dir);
      if (state) recordGateUsage(dir, pos[2], config);
    }
  } catch { /* post hooks are best-effort and must never mask a successful command */ }
}

function main() {
  const { pos, flags } = parseArgs(process.argv.slice(2));
  const cmd = pos[0];
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
    console.log(`OUMARA UI & UX Rating — council CLI

الأوامر:
  doctor                                              فحص البيئة والمهارات المتاحة
  migrate <dir> [--force]                             ترقية مجلس قديم (قبل Rubric 3.0) في نفس المكان: Backup للإعدادات/الحالة + Backfill لحكام الشكل العام على أدلة الجولات القديمة (بدون إعادة تصوير) + دمج layout + حساب noise الجديد. شغّل الأمر مرة يجهّز المهام، وبعد ردود حكام الشكل العام شغّله تاني ليكمّل.
  councils [projectRoot]                              قراءة فقط: المجالس الموجودة في .oumara/ui-rating (للسؤال: استكمال / إعادة / نسخة جديدة)
  init <dir> --config <file> [--force | --new-copy]  تهيئة مجلس جديد (--force يمسح القديم ويعيد، --new-copy يسيب القديم وينشئ <dir>-2)
  inventory <dir> [--root <projectRoot>]             فحص المشروع (ستاك/راوتس/مكونات/توكنز) → inventory.json
  prepare <dir> <round> --evidence <dir>             تجهيز حزمة حكام عمياء (00 / 00b / 01 / 01r) — سريع standard: choiceTasks + scoreTasks (صور)؛ Super Quick: scoreTasks مباشرة. بيحسب تغطية الأدلة وvisual-diff مقابل آخر جولة محفوظة.
  overall <dir> <round>                              توليد حزم حكام الشكل العام (بعد الحكام العاديين وقبل ingest) — task.md فيه أرقام وملاحظات الـ9 مؤشرات inline
  expand <dir> <round>                               الوضع السريع standard فقط: تحويل اختيار كل مؤشر (مهارة/أكتر) لطلبات مهارات مستقلة معزولة
  measure <dir> <round> --kind a11y|behavior --file <json> [--source "…"] [--summary "…"]
                                                      إرفاق أدلة مقاسة آلية بحزمة الحكام (لحكام المهارات)
  gate <dir> <round> --file <gate.json> [--critique-md <md>] [--detect-raw <json>]
                                                      تسجيل البوابة المشتركة الإلزامية (detect + audit + critique) ونسخها لحزم حكام المهارات
  progress <dir> <round>                             قراءة فقط: مين خلص ومين لسه (لتحديث لحظي مختصر للمستخدم)
  ingest <dir> <round>                               تجميع ردود الحكام والتحقق منها
  noise <dir>                                        حساب هامش الضوضاء من 00 و 00b
  diff <dir> <round> [--kept 00]                     فرق الدرجات مقابل آخر نسخة محفوظة
  decide <dir> <round> [--changes "…"] [--note "…"] [--override keep|revert --reason "…"]
  behavior <dir> <round> --file <checks.json>        تسجيل Behavior pass
  fixbrief <dir> [round] [--role worker|overall-lead] [--criteria a,b,c] [--worker label] [--out file] [--no-commits]
                                                    توليد worker prompt كامل من الجولة المحقونة (ملاحظات/اقتراحات/أدلة/rubric/بوابة/قياسات/سجل/مهارات/تحقق + إصلاحات مكتبة الأنماط المعتمدة) — ابعته كنص الـ prompt للـ worker/الـ Overall Lead
  patterns <dir> [round] [--approve PG1,PG2] [--reject PG3] [--note "…"] [--add-local <file>] [--import-review <review.json>]
                                                    تجميع patternGaps من الحكام كمقترحات مكتبة أنماط، وعرضها على المستخدم بجولات Grilling وتسجيل قراراته (المعتمد يدخل fixbrief الجولة الجاية)، إضافة أنماط محلية/override، واستيراد قرارات تقرير المراجعة
  dismiss <dir> --round R --seat S --criterion C --title "…" --reason "…"
  dismiss <dir> --round R --gate <findingId> --reason "…"   استبعاد finding P0/P1 من بوابة الجودة بسبب موثّق (بديل عن إصلاحها)
  target <dir> [--round R]                           فحص تحقق الهدف والأرضية والـ blockers
  status <dir>                                       حالة المجلس + stage/next للاستكمال من مكان التوقف بالظبط
  reset <dir> --yes                                  مسح المجلس بالكامل للبدء من الأول (بعد موافقة المستخدم الصريحة فقط)
  report <dir> [--open | --no-auto-open]             توليد/تحديث تقرير Vue تفاعلي (عربي RTL / إنجليزي LTR، داكن/فاتح)
                                                      --open يعلّم إن التقرير مفتوح (يتفتح/يتعمل reload تلقائياً بعد كل جولة)؛ --no-auto-open يلغي
  cleanup-info <dir>                                 (آخر خطوة) حجم/مكان/عدد الصور والكاش القابل للمسح
  cleanup <dir> --scope temp|evidence|all --yes      مسح الملفات المؤقتة بعد موافقة المستخدم الصريحة فقط

أنظمة v4 (اختيارية — بتشتغل مع أي مجلس):
  tasks <dir> <round> [--json]                       طابور مهام الحكام (pending/complete/invalid) لكل الأنماط مع الـ taskId والـ model والباكدج
  submit <dir> <round> --task <taskId> --file <result.json> [--tokens-in N --tokens-out N --cost X --duration-ms N]
                                                    تسليم رد حاكم: تحقق schema فوري + كتابة الناتج + تسجيل الاستهلاك + احترام الميزانية (exit 2 لو غير صالح/الميزانية خلصت)
  budget <dir> [--json]  |  budget <dir> add --kind judge|overall|compare|gate|worker|other --model <m> [--tokens-in N --tokens-out N --cost X --duration-ms N --round R --task ID --note "…"]
                                                    عرض/إضافة سجل الاستهلاك (usage.jsonl) وحساب الميزانية والتكلفة (pricesPerMTok)
  issues <dir> [--set IS-1=accepted-debt --note "…"] [--import-review <file>]   سجل الملاحظات (open → resolved → regressed / dismissed / in_fix / accepted-debt)
  coverage <dir> <round> [--recompute] [--save]      فحص تغطية الأدلة (سطح × مقاس × ثيم × حالة + شرائط السلوك)
  shot-diff <dir> [round] [--base <round>] [--threshold 0.02]   فرق بصري PNG بدون dependencies مع heatmap للمناطق المتغيرة
  calibration <dir> [--json]                         موثوقية الحكام: الانحياز عن وسيط اللجنة، التشتت، الثقة، والاتفاق مع المقارنة العمياء
  worktrees <dir> [--list] [--create <label>] [--merge <label>] [--discard <label> --yes]   إدارة worktrees/branches معزولة للـ workers
  verify <dir> <round> [--file verify.json | --commands "npm test"] [--cwd path] [--timeout ms]   تشغيل أوامر التحقق بعد الإصلاح وتسجيلها (فشلها يمنع target)
  integrity <dir>                                    تدقيق سلامة المجلس: config/state/rounds/evidence hashes/issues/budget
  compare <dirA> <dirB>                              مقارنة مجلسين: الدرجة، المؤشرات، الملاحظات، الأنماط، البوابة
  memory <dir> [--sync]                              ذاكرة المشروع (.oumara/ui-rating/memory.json): ملاحظات متكررة، أنماط معتمدة/مرفوضة، تفضيلات
`);
    return;
  }
  const fn = COMMANDS[cmd];
  if (!fn) fail(`أمر غير معروف: ${cmd}. شوف --help.`);
  const lockDir = lockDirFor(cmd, pos, flags);
  if (lockDir && exists(pj(lockDir, 'state.json'))) {
    withCouncilLock(lockDir, { cmd }, () => {
      fn(pos, flags);
      runPostHooks(cmd, pos, flags);
    });
  } else {
    fn(pos, flags);
    runPostHooks(cmd, pos, flags);
  }
}

try {
  main();
} catch (e) {
  if (e && e.isUserError) { console.error('✖ ' + e.message); process.exit(1); }
  console.error(e && e.stack ? e.stack : e);
  process.exit(1);
}
