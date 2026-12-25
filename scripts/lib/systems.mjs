// Deterministic helpers for the v4 "Council OS" systems layer.
// Kept dependency-free and I/O-light so it can be unit-tested and reused by council.mjs.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { diffPngBuffers } from './png.mjs';

export const R4 = (n) => Math.round((Number(n) || 0) * 10000) / 10000;
const nowIso = () => new Date().toISOString();
const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
const median = (arr) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function normText(s) {
  return String(s || '')
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// ---------------------------------------------------------------------------
// Atomic writes + council lock
// ---------------------------------------------------------------------------
export function atomicWriteFileSync(p, data, encoding = 'utf8') {
  const dir = path.dirname(p);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.${path.basename(p)}.tmp-${process.pid}-${crypto.randomBytes(3).toString('hex')}`);
  try {
    fs.writeFileSync(tmp, data, encoding);
    try {
      fs.renameSync(tmp, p);
    } catch (e) {
      // Windows can refuse replacing an existing file on rename; retry after removing the target.
      if (e && (e.code === 'EPERM' || e.code === 'EEXIST' || e.code === 'EACCES')) {
        try { fs.rmSync(p, { force: true }); } catch { /* ignore */ }
        fs.renameSync(tmp, p);
      } else throw e;
    }
  } finally {
    try { if (fs.existsSync(tmp)) fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
  }
}

export class CouncilLockError extends Error {
  constructor(message, holder, lockPath) {
    super(message);
    this.name = 'CouncilLockError';
    this.code = 'ELOCKED';
    this.holder = holder || null;
    this.lockPath = lockPath || '';
    this.isUserError = true;
  }
}

function pidAlive(pid) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 0) return false;
  try { process.kill(n, 0); return true; } catch (e) { return e && e.code === 'EPERM'; }
}

export function acquireCouncilLock(dir, meta = {}, { staleMs = 15 * 60 * 1000, waitMs = 0, corruptGraceMs = 3000 } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const lockPath = path.join(dir, '.council.lock');
  const nonce = crypto.randomBytes(8).toString('hex');
  const payload = JSON.stringify({ pid: process.pid, at: nowIso(), nonce, ...meta });
  const deadline = Date.now() + waitMs;
  const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  const claimStale = () => {
    // Rename first: only one contender can move the old lock out of the way, so a fresh lock
    // created by another process is never deleted by mistake.
    const tmp = `${lockPath}.stale.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
    try {
      fs.renameSync(lockPath, tmp);
      try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
    } catch { /* someone else already claimed it */ }
  };
  for (;;) {
    try {
      const fd = fs.openSync(lockPath, 'wx');
      try { fs.writeFileSync(fd, payload, 'utf8'); } finally { fs.closeSync(fd); }
      return {
        lockPath,
        release() {
          try {
            const cur = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
            if (cur && cur.pid === process.pid && cur.nonce === nonce) fs.rmSync(lockPath, { force: true });
          } catch { /* lock already gone or owned by another process */ }
        },
      };
    } catch (e) {
      if (!e || e.code !== 'EEXIST') throw e;
      let holder = null;
      let ageMs = Infinity;
      try { ageMs = Date.now() - fs.statSync(lockPath).mtimeMs; } catch { continue; }
      try { holder = JSON.parse(fs.readFileSync(lockPath, 'utf8')); } catch { /* empty/corrupt lock */ }
      if (!holder || typeof holder !== 'object' || !holder.pid) {
        // A concurrent creator may have opened the file but not finished writing the payload yet.
        if (ageMs < corruptGraceMs) {
          if (Date.now() < deadline) { sleep(100); continue; }
          throw new CouncilLockError(
            `المجلس مشغول بقفل قيد الإنشاء (${lockPath}). استنى ثانية أو امسح القفل لو العملية اتعلقت.`,
            null, lockPath,
          );
        }
        claimStale();
        continue;
      }
      const age = holder.at ? Date.now() - Date.parse(holder.at) : Infinity;
      const stalled = age > staleMs || !pidAlive(holder.pid);
      if (stalled) {
        claimStale();
        continue;
      }
      if (Date.now() < deadline) {
        // Tiny synchronous backoff is enough for short overlapping commands; no polling loop by default.
        sleep(100);
        continue;
      }
      throw new CouncilLockError(
        `المجلس مشغول بأمر تاني (PID ${holder.pid}${holder.cmd ? ' — ' + holder.cmd : ''} من ${holder.at}). استنى يخلص أو امسح ${lockPath} لو العملية اتعلقت.`,
        holder, lockPath,
      );
    }
  }
}

export function withCouncilLock(dir, meta, fn) {
  const lock = acquireCouncilLock(dir, meta);
  try { return fn(lock); } finally { lock.release(); }
}

// ---------------------------------------------------------------------------
// Budget / usage ledger
// ---------------------------------------------------------------------------
export const USAGE_KINDS = ['judge', 'overall', 'compare', 'gate', 'worker', 'other'];
const COUNTED_JUDGE_KINDS = new Set(['judge', 'overall', 'compare', 'gate']);

export function normalizeBudgetConfig(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return { _bad: true };
  const numOrNull = (v) => {
    if (v === undefined || v === null || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : NaN;
  };
  const out = {
    maxCalls: numOrNull(raw.maxCalls), maxWorkerCalls: numOrNull(raw.maxWorkerCalls),
    maxTokens: numOrNull(raw.maxTokens), maxCost: numOrNull(raw.maxCost), maxMinutes: numOrNull(raw.maxMinutes),
    warnAtPercent: raw.warnAtPercent === undefined || raw.warnAtPercent === null ? 70 : Number(raw.warnAtPercent),
    currency: raw.currency ? String(raw.currency) : 'USD',
    pricesPerMTok: raw.pricesPerMTok && typeof raw.pricesPerMTok === 'object' && !Array.isArray(raw.pricesPerMTok) ? raw.pricesPerMTok : {},
  };
  for (const k of ['maxCalls', 'maxWorkerCalls', 'maxTokens', 'maxCost', 'maxMinutes']) if (Number.isNaN(out[k])) out._bad = true;
  if (!Number.isFinite(out.warnAtPercent) || out.warnAtPercent < 1 || out.warnAtPercent > 100) out._bad = true;
  for (const [k, v] of Object.entries(out.pricesPerMTok)) {
    if (!v || typeof v !== 'object' || Number.isNaN(Number(v.input ?? 0)) || Number.isNaN(Number(v.output ?? 0))) out._bad = true;
  }
  const anyLimit = ['maxCalls', 'maxWorkerCalls', 'maxTokens', 'maxCost', 'maxMinutes'].some((k) => out[k] !== null);
  if (!anyLimit && !Object.keys(out.pricesPerMTok).length) out._noLimits = true;
  return out;
}

export function validateBudgetConfig(c) {
  const b = c.budget;
  if (!b) return [];
  if (b._bad) return ['budget غير صالح: maxCalls/maxWorkerCalls/maxTokens/maxCost/maxMinutes أرقام >= 0، warnAtPercent من 1 لـ 100، pricesPerMTok كائنات {input, output}.'];
  return [];
}

export function modelPrice(config, model) {
  const table = (config.budget && config.budget.pricesPerMTok) || {};
  const m = String(model || '');
  if (!m) return table.default || null;
  if (table[m]) return table[m];
  const short = m.includes('/') ? m.split('/').slice(1).join('/') : m;
  if (table[short]) return table[short];
  // Accept "provider/model#variant" against "provider/model".
  const noVar = m.split('#')[0];
  if (table[noVar]) return table[noVar];
  const noVarShort = noVar.includes('/') ? noVar.split('/').slice(1).join('/') : noVar;
  if (table[noVarShort]) return table[noVarShort];
  return table.default || null;
}

export function computeUsageCost(config, { model, tokensIn = 0, tokensOut = 0, cost = null }) {
  if (typeof cost === 'number' && Number.isFinite(cost)) return R4(cost);
  const price = modelPrice(config, model);
  if (!price) return null;
  const pi = Number(price.input ?? 0), po = Number(price.output ?? 0);
  const c = (Number(tokensIn || 0) / 1e6) * pi + (Number(tokensOut || 0) / 1e6) * po;
  return Number.isFinite(c) ? R4(c) : null;
}

export function summarizeBudget(config, entries = []) {
  const budget = config.budget || null;
  const list = Array.isArray(entries) ? entries : [];
  let calls = 0, workerCalls = 0, tokensIn = 0, tokensOut = 0, cost = 0, durationMs = 0, anyCost = false;
  for (const e of list) {
    const c = Number(e.calls) > 0 ? Number(e.calls) : 1;
    if (COUNTED_JUDGE_KINDS.has(e.kind)) calls += c;
    if (e.kind === 'worker') workerCalls += c;
    if (!COUNTED_JUDGE_KINDS.has(e.kind) && e.kind !== 'worker') calls += 0;
    tokensIn += Number(e.tokensIn) || 0;
    tokensOut += Number(e.tokensOut) || 0;
    if (typeof e.cost === 'number' && Number.isFinite(e.cost)) { cost += e.cost; anyCost = true; }
    durationMs += Number(e.durationMs) || 0;
  }
  const used = {
    calls, workerCalls, tokensIn, tokensOut,
    cost: anyCost ? R4(cost) : (budget && budget.maxCost !== null && budget.maxCost !== undefined ? 0 : null),
    minutes: R4(durationMs / 60000),
  };
  const unconfigured = {
    schema: 'oumara-ui-rating/budget@1', configured: false, currency: budget ? budget.currency : null,
    limits: budget ? pickLimits(budget) : null, used,
    remaining: null, percent: null, status: 'unconfigured', exhausted: false, exhaustedFields: [], warnings: [], entries: list,
  };
  if (!budget) return unconfigured;
  const limits = pickLimits(budget);
  const remaining = {
    calls: limits.maxCalls === null ? null : R4(Math.max(0, limits.maxCalls - used.calls)),
    workerCalls: limits.maxWorkerCalls === null ? null : R4(Math.max(0, limits.maxWorkerCalls - used.workerCalls)),
    tokens: limits.maxTokens === null ? null : Math.max(0, limits.maxTokens - (used.tokensIn + used.tokensOut)),
    cost: limits.maxCost === null ? null : R4(Math.max(0, limits.maxCost - used.cost)),
    minutes: limits.maxMinutes === null ? null : R4(Math.max(0, limits.maxMinutes - used.minutes)),
  };
  const tokensUsed = used.tokensIn + used.tokensOut;
  const pct = (u, l) => (l === null || l === undefined ? null : limitPercent(u, l));
  const percent = {
    calls: pct(used.calls, limits.maxCalls), workerCalls: pct(used.workerCalls, limits.maxWorkerCalls),
    tokens: pct(tokensUsed, limits.maxTokens), cost: pct(used.cost, limits.maxCost), minutes: pct(used.minutes, limits.maxMinutes),
  };
  const exhaustedFields = [];
  if (limits.maxCalls !== null && used.calls >= limits.maxCalls) exhaustedFields.push('calls');
  if (limits.maxWorkerCalls !== null && used.workerCalls >= limits.maxWorkerCalls) exhaustedFields.push('workerCalls');
  if (limits.maxTokens !== null && tokensUsed >= limits.maxTokens) exhaustedFields.push('tokens');
  if (limits.maxCost !== null && used.cost >= limits.maxCost) exhaustedFields.push('cost');
  if (limits.maxMinutes !== null && used.minutes >= limits.maxMinutes) exhaustedFields.push('minutes');
  const exhausted = exhaustedFields.length > 0;
  const warnAt = budget.warnAtPercent ?? 70;
  const warnings = [];
  for (const [k, v] of Object.entries(percent)) {
    if (v === null) continue;
    if (v >= 100) warnings.push({ field: k, percent: v, level: 'exhausted' });
    else if (v >= warnAt) warnings.push({ field: k, percent: v, level: 'warning' });
  }
  const status = exhausted ? 'exhausted' : warnings.length ? 'warning' : 'ok';
  return {
    schema: 'oumara-ui-rating/budget@1', configured: true, currency: budget.currency, limits, used, remaining, percent,
    status, exhausted, exhaustedFields, warnings, entries: list,
  };
}

function pickLimits(b) {
  return {
    maxCalls: b.maxCalls ?? null, maxWorkerCalls: b.maxWorkerCalls ?? null, maxTokens: b.maxTokens ?? null,
    maxCost: b.maxCost ?? null, maxMinutes: b.maxMinutes ?? null, warnAtPercent: b.warnAtPercent ?? 70, currency: b.currency || 'USD',
  };
}
function limitPercent(used, limit) {
  if (limit === null || limit === undefined) return null;
  if (limit === 0) return used > 0 ? 100 : 0;
  return R4((Number(used) / Number(limit)) * 100);
}

export function checkBudgetForAddition(config, entries, add = {}) {
  if (!config.budget) return { ok: true, summary: summarizeBudget(config, entries) };
  const prepared = normalizeUsageEntry(add, config);
  const after = summarizeBudget(config, [...entries, prepared]);
  const limits = after.limits || {};
  const tokensUsed = after.used.tokensIn + after.used.tokensOut;
  const over = [];
  if (limits.maxCalls !== null && limits.maxCalls !== undefined && after.used.calls > limits.maxCalls) over.push('calls');
  if (limits.maxWorkerCalls !== null && limits.maxWorkerCalls !== undefined && after.used.workerCalls > limits.maxWorkerCalls) over.push('workerCalls');
  if (limits.maxTokens !== null && limits.maxTokens !== undefined && tokensUsed > limits.maxTokens) over.push('tokens');
  if (limits.maxCost !== null && limits.maxCost !== undefined && after.used.cost !== null && after.used.cost > limits.maxCost + 1e-9) over.push('cost');
  if (limits.maxMinutes !== null && limits.maxMinutes !== undefined && after.used.minutes > limits.maxMinutes) over.push('minutes');
  if (!over.length) return { ok: true, summary: after };
  const labels = { calls: 'نداءات الحكام', workerCalls: 'نداءات التنفيذ', tokens: 'التوكنز', cost: 'التكلفة', minutes: 'الوقت' };
  const msg = `الميزانية خلصت (${over.map((f) => labels[f] || f).join('، ')}). استخدم --allow-over-budget لو المستخدم وافق على التمديد وسجّل السبب في --note.`;
  return { ok: false, message: msg, summary: after, over };
}

export function normalizeUsageEntry(raw, config = {}) {
  const kind = USAGE_KINDS.includes(raw.kind) ? raw.kind : 'judge';
  const tokensIn = Math.max(0, Number(raw.tokensIn) || 0);
  const tokensOut = Math.max(0, Number(raw.tokensOut) || 0);
  const explicitCost = raw.cost !== undefined && raw.cost !== null && raw.cost !== '' ? Number(raw.cost) : null;
  const cost = computeUsageCost(config, { model: raw.model || '', tokensIn, tokensOut, cost: explicitCost });
  return {
    id: raw.id || `U-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    at: raw.at || nowIso(),
    kind, calls: Math.max(1, Number(raw.calls) || 1), model: String(raw.model || ''),
    ...(raw.round ? { round: String(raw.round) } : {}),
    ...(raw.taskId ? { taskId: String(raw.taskId) } : {}),
    tokensIn, tokensOut, cost: cost === null ? null : R4(cost),
    durationMs: Math.max(0, Number(raw.durationMs) || 0),
    ...(raw.status ? { status: String(raw.status) } : {}),
    ...(raw.note ? { note: String(raw.note) } : {}),
  };
}

// ---------------------------------------------------------------------------
// Evidence coverage (scope matrix vs manifest)
// ---------------------------------------------------------------------------
export function computeCoverage(config, manifest) {
  const scope = config.scope || {};
  const surfaces = (scope.surfaces || []).map((s) => s.id).filter(Boolean);
  const viewports = scope.viewports || [];
  const themes = scope.themes || [];
  const states = scope.states || [];
  const includeBehavior = scope.includeBehavior !== false;
  const expectedCells = [];
  for (const s of surfaces) for (const v of viewports) for (const t of themes) for (const st of states) expectedCells.push(`${s}|${v}|${t}|${st}`);
  const expectedSet = new Set(expectedCells);
  const covered = new Set();
  const warnings = [];
  let behaviorStrips = 0;
  let behaviorFrames = 0;
  const items = Array.isArray(manifest && manifest.items) ? manifest.items : [];
  for (const it of items) {
    if ((it.kind || 'screen') === 'behavior') {
      if ((it.files || []).length >= 2) { behaviorStrips++; behaviorFrames += it.files.length; }
      continue;
    }
    if (!it.surface || !it.viewport || !it.theme || !it.state) {
      warnings.push(`العنصر "${it.id}" ناقص فيه surface/viewport/theme/state — مش هيتحسب في التغطية.`);
      continue;
    }
    const key = `${it.surface}|${it.viewport}|${it.theme}|${it.state}`;
    if (expectedSet.has(key)) covered.add(key);
    else warnings.push(`العنصر "${it.id}" خارج نطاق scope: ${key}.`);
  }
  const missing = expectedCells.filter((k) => !covered.has(k));
  const behaviorOk = !includeBehavior || behaviorStrips > 0;
  if (missing.length) warnings.push(`ناقص ${missing.length} خلية من مصفوفة الأدلة (سطح × مقاس × ثيم × حالة).`);
  if (!behaviorOk) warnings.push('مفيش شرائط سلوك (behavior strips) في الأدلة — مؤشر behavior محتاجها.');
  const total = expectedCells.length;
  return {
    schema: 'oumara-ui-rating/evidence-coverage@1', generatedAt: nowIso(),
    expected: total, covered: covered.size, coverage: total ? R4(covered.size / total) : 0,
    missing, behaviorStrips, behaviorFrames, behaviorExpected: includeBehavior, behaviorOk,
    ok: missing.length === 0 && behaviorOk, warnings,
    scope: { surfaces, viewports, themes, states },
  };
}

// ---------------------------------------------------------------------------
// Visual diff (previous kept evidence vs candidate evidence, matched by manifest item id)
// ---------------------------------------------------------------------------
export function buildVisualDiff({ baseDir, candDir, round, baseRound, threshold = 0.02, pixelTolerance = 24 }) {
  const readManifest = (d) => {
    const p = path.join(d, 'manifest.json');
    if (!fs.existsSync(p)) return null;
    try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
  };
  const baseMan = readManifest(baseDir);
  const candMan = readManifest(candDir);
  if (!baseMan || !candMan) throw new Error('visual diff: manifest.json مش موجود في أدلة المقارنة.');
  const baseById = new Map((baseMan.items || []).map((it) => [it.id, it]));
  const candById = new Map((candMan.items || []).map((it) => [it.id, it]));
  const safeJoin = (dir, f, label) => {
    if (typeof f !== 'string' || !f || f === '.' || f === '..' || f !== path.basename(f) || /[\\/\0]/.test(f)) {
      throw new Error(`visual diff: invalid ${label} file name in manifest.`);
    }
    const base = path.resolve(dir);
    const full = path.resolve(base, f);
    if (path.dirname(full) !== base) throw new Error(`visual diff: ${label} file escapes the evidence dir.`);
    try { if (fs.lstatSync(full).isSymbolicLink()) throw new Error(`visual diff: symlink not allowed (${f}).`); }
    catch (e) { if (e && e.code !== 'ENOENT') throw e; }
    return full;
  };
  const files = [];
  const comparePair = (item, baseItem, baseFile, candFile, idx) => {
    const entry = {
      itemId: item.id, kind: item.kind || 'screen', label: item.label || item.id,
      surface: item.surface || '', viewport: item.viewport || '', theme: item.theme || '', state: item.state || '',
      frame: idx, file: candFile, baseFile,
    };
    const bp = safeJoin(baseDir, baseFile, 'base'), cp = safeJoin(candDir, candFile, 'candidate');
    if (!fs.existsSync(bp)) return { ...entry, status: 'added', ratio: 1, changedPixels: null, totalPixels: null, boundingBox: null, grid: null };
    if (!fs.existsSync(cp)) return { ...entry, status: 'removed', ratio: 1, changedPixels: null, totalPixels: null, boundingBox: null, grid: null };
    const bbuf = fs.readFileSync(bp), cbuf = fs.readFileSync(cp);
    if (bbuf.equals(cbuf)) return { ...entry, status: 'same', ratio: 0, changedPixels: 0, totalPixels: null, boundingBox: null, grid: null };
    if (path.extname(candFile).toLowerCase() !== '.png' || path.extname(baseFile).toLowerCase() !== '.png') {
      return { ...entry, status: 'changed', ratio: 1, changedPixels: null, totalPixels: null, boundingBox: null, grid: null, note: 'غير PNG — مقارنة بالحجم فقط' };
    }
    const d = diffPngBuffers(bbuf, cbuf, { threshold, pixelTolerance });
    return {
      ...entry, status: d.status, ...(d.reason ? { note: d.reason } : {}),
      ratio: typeof d.ratio === 'number' ? d.ratio : 1,
      changedPixels: d.changedPixels ?? null, totalPixels: d.totalPixels ?? null,
      width: d.width ?? null, height: d.height ?? null,
      ...(d.baseWidth ? { baseWidth: d.baseWidth, baseHeight: d.baseHeight } : {}),
      boundingBox: d.boundingBox ?? null, grid: d.grid ?? null,
    };
  };
  for (const item of candMan.items || []) {
    const baseItem = baseById.get(item.id);
    const candFiles = item.files || [];
    for (let i = 0; i < candFiles.length; i++) {
      const baseFile = baseItem && baseItem.files && baseItem.files[i];
      if (!baseFile) {
        files.push({
          itemId: item.id, kind: item.kind || 'screen', label: item.label || item.id,
          surface: item.surface || '', viewport: item.viewport || '', theme: item.theme || '', state: item.state || '',
          frame: i, file: candFiles[i], baseFile: null, status: 'added', ratio: 1, changedPixels: null, totalPixels: null, boundingBox: null, grid: null,
        });
        continue;
      }
      files.push(comparePair(item, baseItem, baseFile, candFiles[i], i));
    }
  }
  for (const item of baseMan.items || []) {
    if (candById.has(item.id)) continue;
    for (let i = 0; i < (item.files || []).length; i++) {
      files.push({
        itemId: item.id, kind: item.kind || 'screen', label: item.label || item.id,
        surface: item.surface || '', viewport: item.viewport || '', theme: item.theme || '', state: item.state || '',
        frame: i, file: null, baseFile: item.files[i], status: 'removed', ratio: 1, changedPixels: null, totalPixels: null, boundingBox: null, grid: null,
      });
    }
  }
  const ratios = files.map((f) => (typeof f.ratio === 'number' ? f.ratio : 1));
  const overallRatio = files.length ? R4(mean(ratios)) : 0;
  const changedFiles = files.filter((f) => f.status !== 'same').length;
  return {
    schema: 'oumara-ui-rating/visual-diff@1', round: String(round), baseRound: String(baseRound),
    generatedAt: nowIso(), threshold, overallRatio, changedFiles, totalFiles: files.length,
    identical: files.length > 0 && files.every((f) => f.status === 'same'), files,
  };
}

// ---------------------------------------------------------------------------
// Issues lifecycle
// ---------------------------------------------------------------------------
function roundSortKey(r) {
  const s = String(r);
  if (s === '00') return [0, 0];
  const m = s.match(/^(\d+)(r?)$/);
  return [Number(m ? m[1] : 999), m && m[2] ? 1 : 0];
}
function severityRank(s) { return { P0: 0, P1: 1, P2: 2, P3: 3 }[s] ?? 9; }
function statusRank(s) { return { regressed: 0, open: 1, in_fix: 2, 'accepted-debt': 3, dismissed: 4, resolved: 5 }[s] ?? 9; }

/**
 * rounds: [{ round, effective: boolean, findings: [{ key, type, severity, title, criterion?, patternId?, seat?, where?, why?, suggestion? }] }]
 * Only `effective` rounds (kept rounds + current complete undecided candidate) drive presence/status.
 * A finding becomes resolved only when a later effective round no longer reports it; if it returns it becomes regressed.
 */
export function computeIssueLedger({ rounds = [], dismissedBlockers = [], dismissedGateFindings = [], manual = {} } = {}) {
  const effective = rounds
    .filter((r) => r.effective)
    .sort((a, b) => { const ka = roundSortKey(a.round), kb = roundSortKey(b.round); return ka[0] - kb[0] || ka[1] - kb[1]; });
  const map = new Map();
  const allKeys = new Set();
  const addMeta = (rec, f, round) => {
    if (!rec.title && f.title) rec.title = String(f.title);
    if (!rec.criterion && f.criterion) rec.criterion = String(f.criterion);
    if (!rec.patternId && f.patternId) rec.patternId = String(f.patternId);
    if (!rec.seat && f.seat) rec.seat = String(f.seat);
    if (!rec.where && f.where) rec.where = String(f.where);
    if (!rec.why && f.why) rec.why = String(f.why);
    if (!rec.suggestion && f.suggestion) rec.suggestion = String(f.suggestion);
    if (!rec.severity && f.severity) rec.severity = String(f.severity);
    if (!rec.title && f.text) rec.title = String(f.text);
    if (!rec.rounds.includes(round)) rec.rounds.push(round);
  };
  for (const r of effective) {
    const seenThisRound = new Set();
    const findings = Array.isArray(r.findings) ? r.findings : [];
    for (const f of findings) {
      if (!f || !f.key) continue;
      if (seenThisRound.has(f.key)) continue;
      seenThisRound.add(f.key);
      allKeys.add(f.key);
      let rec = map.get(f.key);
      if (!rec) {
        rec = {
          key: f.key, type: f.type || 'blocker', severity: f.severity || '', title: '', criterion: '', patternId: '', seat: '', where: '', why: '', suggestion: '',
          status: 'open', firstRound: r.round, lastRound: r.round, resolvedRound: null, regressedRound: null, rounds: [],
          history: [{ round: r.round, event: 'opened' }], note: '',
          ...(f.gateId ? { gateId: String(f.gateId) } : {}),
        };
        map.set(f.key, rec);
        addMeta(rec, f, r.round);
        rec.lastRound = r.round;
      } else {
        // Present again in this effective round.
        if (rec.status === 'resolved') {
          rec.status = 'regressed';
          rec.regressedRound = r.round;
          rec.resolvedRound = null;
          rec.history.push({ round: r.round, event: 'regressed' });
        } else {
          rec.history.push({ round: r.round, event: 'present' });
        }
        rec.lastRound = r.round;
        addMeta(rec, f, r.round);
      }
    }
    // Anything open/regressed from earlier rounds that is absent now -> resolved in this round.
    const curIdx = effective.findIndex((x) => x.round === r.round);
    for (const rec of map.values()) {
      // Issues opened in this same round (or already seen in this round) are present, not resolved.
      if (seenThisRound.has(rec.key)) continue;
      if (rec.firstRound === r.round) continue;
      if (rec.status === 'open' || rec.status === 'regressed' || rec.status === 'in_fix') {
        const lastIdx = effective.findIndex((x) => x.round === rec.lastRound);
        if (lastIdx >= 0 && curIdx > lastIdx) {
          rec.status = 'resolved';
          rec.resolvedRound = r.round;
          rec.history.push({ round: r.round, event: 'resolved' });
        }
      }
    }
  }
  // Apply dismissals (from `dismiss` command) and manual overrides.
  const items = [];
  const entries = [...map.values()].sort((a, b) => {
    const ka = roundSortKey(a.firstRound), kb = roundSortKey(b.firstRound);
    return ka[0] - kb[0] || ka[1] - kb[1] || a.key.localeCompare(b.key);
  });
  entries.forEach((rec, i) => {
    const id = `IS-${i + 1}`;
    let status = rec.status;
    let note = '';
    if (rec.type === 'blocker') {
      const d = (dismissedBlockers || []).find((x) => String(x.seat) === String(rec.seat) && String(x.criterion) === String(rec.criterion) && normText(x.title) === normText(rec.title));
      if (d) { status = 'dismissed'; note = String(d.reason || ''); }
    } else if (rec.type === 'gate') {
      const d = (dismissedGateFindings || []).find((x) => normText(x.id) === normText(rec.gateId || ''));
      if (d) { status = 'dismissed'; note = String(d.reason || ''); }
    }
    const m = manual && manual[rec.key];
    if (m) {
      if (m.status) status = m.status;
      if (m.note !== undefined) note = String(m.note);
    }
    const hist = [...rec.history];
    if (status === 'dismissed') hist.push({ round: rec.lastRound, event: 'dismissed' });
    else if (status === 'accepted-debt') hist.push({ round: rec.lastRound, event: 'accepted-debt' });
    else if (status === 'in_fix') hist.push({ round: rec.lastRound, event: 'in_fix' });
    items.push({
      id, key: rec.key, type: rec.type, severity: rec.severity, title: rec.title,
      criterion: rec.criterion, patternId: rec.patternId, seat: rec.seat,
      where: rec.where, why: rec.why, suggestion: rec.suggestion,
      ...(rec.gateId ? { gateId: rec.gateId } : {}),
      status, firstRound: rec.firstRound, lastRound: rec.lastRound,
      resolvedRound: rec.resolvedRound || (status === 'resolved' ? rec.lastRound : null),
      regressedRound: rec.regressedRound || null,
      rounds: rec.rounds.slice(), history: hist, note,
    });
  });
  items.sort((a, b) => statusRank(a.status) - statusRank(b.status) || severityRank(b.severity) - severityRank(a.severity) || a.id.localeCompare(b.id, undefined, { numeric: true }));
  const summary = {
    total: items.length,
    open: items.filter((i) => i.status === 'open').length,
    resolved: items.filter((i) => i.status === 'resolved').length,
    regressed: items.filter((i) => i.status === 'regressed').length,
    dismissed: items.filter((i) => i.status === 'dismissed').length,
    acceptedDebt: items.filter((i) => i.status === 'accepted-debt').length,
    inFix: items.filter((i) => i.status === 'in_fix').length,
  };
  return { schema: 'oumara-ui-rating/issues@1', updatedAt: nowIso(), summary, items };
}

// ---------------------------------------------------------------------------
// Judge calibration / reliability stats
// ---------------------------------------------------------------------------
export function computeCalibration({ config, rounds = [] } = {}) {
  const ccfg = config.calibration || {};
  const biasThreshold = Number.isFinite(Number(ccfg.biasThreshold)) ? Number(ccfg.biasThreshold) : 0.5;
  const deviationThreshold = Number.isFinite(Number(ccfg.deviationThreshold)) ? Number(ccfg.deviationThreshold) : 0.75;
  const seats = new Map();
  const ensureSeat = (id, meta = {}) => {
    if (!id) return null;
    if (!seats.has(id)) {
      seats.set(id, {
        seat: id, label: meta.label || id, kind: meta.kind || '',
        scores: 0, deviations: [], absDeviations: [], spreads: [],
        confidence: { high: 0, medium: 0, low: 0 },
        compareVotes: 0, compareAgreements: 0,
      });
    } else if (meta.label && seats.get(id).label === id) seats.get(id).label = meta.label;
    return seats.get(id);
  };
  let totalVotes = 0, totalAgreements = 0;
  for (const r of rounds) {
    const sum = r.summary;
    if (!sum || !sum.complete) continue;
    const indicators = sum.indicators || {};
    for (const [key, ind] of Object.entries(indicators)) {
      if (!ind || !Array.isArray(ind.bySeat) || !ind.bySeat.length) continue;
      const scores = ind.bySeat.map((b) => b.score).filter((n) => typeof n === 'number');
      if (!scores.length) continue;
      const med = median(scores);
      for (const b of ind.bySeat) {
        if (typeof b.score !== 'number') continue;
        const st = ensureSeat(b.seat, { label: b.label, kind: b.kind });
        st.scores++;
        st.deviations.push(b.score - med);
        st.absDeviations.push(Math.abs(b.score - med));
        st.spreads.push(typeof ind.spread === 'number' ? ind.spread : 0);
      }
    }
    // Confidence counts from raw judge details (normalized result files).
    const seatMeta = new Map(((sum.seats || []).map((s) => [s.id, s])));
    for (const [seatId, det] of Object.entries(r.details || {})) {
      if (!det || !det.scores) continue;
      const meta = seatMeta.get(seatId);
      const st = ensureSeat(seatId, meta ? { label: meta.label, kind: meta.kind } : {});
      for (const val of Object.values(det.scores)) {
        if (!val || typeof val !== 'object') continue;
        const conf = ['high', 'medium', 'low'].includes(val.confidence) ? val.confidence : null;
        if (conf) st.confidence[conf]++;
      }
    }
    // Blind A/B compare agreement.
    const cmp = sum.compare;
    if (cmp && cmp.complete && cmp.bySeat) {
      let majority = null;
      if (cmp.votesCandidate > cmp.votesKept) majority = 'candidate';
      else if (cmp.votesKept > cmp.votesCandidate) majority = 'kept';
      for (const [seatId, res] of Object.entries(cmp.bySeat)) {
        if (!res || res.resolved === 'tie') continue;
        const st = ensureSeat(seatId);
        st.compareVotes++;
        totalVotes++;
        if (majority && res.resolved === majority) { st.compareAgreements++; totalAgreements++; }
      }
    }
  }
  const warnings = [];
  const seatsOut = [...seats.values()].map((st) => {
    const meanBias = R4(mean(st.deviations));
    const meanAbsDeviation = R4(mean(st.absDeviations));
    const spread = R4(mean(st.spreads));
    const flags = [];
    if (st.scores > 0) {
      if (meanBias >= biasThreshold) flags.push('lenient');
      else if (meanBias <= -biasThreshold) flags.push('severe');
      if (meanAbsDeviation >= deviationThreshold) flags.push('inconsistent');
      if (spread >= 1.5) flags.push('wide-spread');
      const confTotal = st.confidence.high + st.confidence.medium + st.confidence.low;
      if (confTotal > 0 && st.confidence.low / confTotal >= 0.5) flags.push('low-confidence');
      if (st.compareVotes >= 2 && st.compareAgreements / st.compareVotes < 0.5) flags.push('low-compare-agreement');
    }
    const flagLabels = {
      lenient: 'متساهل (فوق وسيط اللجنة)', severe: 'متشدد (تحت وسيط اللجنة)', inconsistent: 'قراءاته متباعدة عن اللجنة',
      'wide-spread': 'مدى درجاته واسع', 'low-confidence': 'ثقة منخفضة في أغلب الدرجات', 'low-compare-agreement': 'اتفاق ضعيف مع أغلبية المقارنة العمياء',
    };
    for (const f of flags) warnings.push({ seat: st.seat, code: f, message: `${st.label || st.seat}: ${flagLabels[f] || f}` });
    return {
      seat: st.seat, label: st.label, kind: st.kind, scores: st.scores,
      meanBias, meanAbsDeviation, spread, confidence: st.confidence,
      compareVotes: st.compareVotes, compareAgreements: st.compareAgreements,
      compareAgreementRate: st.compareVotes ? R4(st.compareAgreements / st.compareVotes) : null,
      flags,
    };
  }).filter((s) => s.scores > 0 || s.compareVotes > 0).sort((a, b) => a.seat.localeCompare(b.seat));
  return {
    schema: 'oumara-ui-rating/calibration@1', updatedAt: nowIso(),
    rounds: rounds.filter((r) => r.summary && r.summary.complete).map((r) => r.round),
    thresholds: { bias: biasThreshold, deviation: deviationThreshold },
    compareAgreement: totalVotes ? { votes: totalVotes, agreements: totalAgreements, rate: R4(totalAgreements / totalVotes) } : null,
    seats: seatsOut, warnings,
  };
}

// ---------------------------------------------------------------------------
// Local pattern library overlay (project/design-system patterns override the global library)
// ---------------------------------------------------------------------------
export function validateLocalPatterns(raw, { knownIds = new Set(), allowedIndicators = [] } = {}) {
  const errs = [];
  const src = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.patterns) ? raw.patterns : null);
  if (!src) return { ok: false, errors: ['ملف الأنماط المحلية لازم يكون array أو object فيه patterns[]'], patterns: [] };
  const seen = new Set();
  const patterns = [];
  for (const [i, p] of src.entries()) {
    const w = `patterns[${i}]`;
    if (!p || typeof p !== 'object' || Array.isArray(p)) { errs.push(`${w}: لازم object.`); continue; }
    const id = String(p.id || '').trim();
    if (!/^[a-z0-9][a-z0-9-_]{1,60}$/.test(id)) errs.push(`${w}: id لازم أحرف صغيرة/أرقام/شرطات (2–61).`);
    if (seen.has(id)) errs.push(`${w}: id محلي مكرر "${id}".`);
    seen.add(id);
    const strField = (k, required = true) => {
      const v = p[k] === undefined || p[k] === null ? '' : String(p[k]).trim();
      if (required && !v) errs.push(`${w}: ${k} مطلوب.`);
      return v;
    };
    const nameAr = strField('nameAr'), nameEn = strField('nameEn'), category = strField('category');
    const usage = strField('usage', false), expectedPlacement = strField('expectedPlacement'), expectedBehavior = strField('expectedBehavior');
    const criticality = ['must', 'standard', 'optional'].includes(p.criticality) ? p.criticality : null;
    if (!criticality) errs.push(`${w}: criticality لازم must|standard|optional.`);
    const indicators = Array.isArray(p.indicators) ? p.indicators.map((x) => String(x)) : [];
    if (!indicators.length) errs.push(`${w}: indicators لازم مؤشر واحد على الأقل.`);
    for (const k of indicators) if (allowedIndicators.length && !allowedIndicators.includes(k)) errs.push(`${w}: مؤشر غير معروف "${k}".`);
    const commonMistakes = Array.isArray(p.commonMistakes) ? p.commonMistakes.map((x) => String(x)).filter(Boolean) : [];
    const overrides = p.overrides === true;
    if (knownIds.has(id) && !overrides) errs.push(`${w}: "${id}" موجود في المكتبة العامة — حط "overrides": true لو ده override مقصود لنمط المشروع.`);
    if (errs.length) continue;
    patterns.push({
      id, nameAr, nameEn, category, usage, expectedPlacement, expectedBehavior, criticality, indicators, commonMistakes,
      verification: String(p.verification || `افحص وجود العنصر/السلوك في الصور والكود؛ المكان المتوقع: ${expectedPlacement}؛ السلوك المتوقع: ${expectedBehavior}`),
      rtlNotes: String(p.rtlNotes || ''),
      ...(p.categoryNameAr || p.categoryNameEn ? { categoryNameAr: String(p.categoryNameAr || category), categoryNameEn: String(p.categoryNameEn || category) } : {}),
      ...(p.sourceUrl ? { sourceUrl: String(p.sourceUrl) } : {}),
      ...(p.license ? { license: String(p.license) } : {}),
      ...(overrides ? { overrides: true } : {}),
      source: 'local',
    });
  }
  return { ok: errs.length === 0, errors: errs, patterns };
}

export function mergePatternLibrary(library, localPatterns = []) {
  const merged = JSON.parse(JSON.stringify(library));
  merged.categories = Array.isArray(merged.categories) ? merged.categories : [];
  merged.patterns = Array.isArray(merged.patterns) ? merged.patterns : [];
  const catById = new Map(merged.categories.map((c) => [c.id, c]));
  const patIndex = new Map(merged.patterns.map((p, i) => [p.id, i]));
  const added = [], overridden = [];
  for (const lp of localPatterns) {
    if (!catById.has(lp.category)) {
      const cat = {
        id: lp.category, nameAr: lp.categoryNameAr || lp.category, nameEn: lp.categoryNameEn || lp.category,
        description: 'تصنيف أنماط محلي من نظام تصميم المشروع.', defaultIndicators: lp.indicators, local: true,
      };
      merged.categories.push(cat);
      catById.set(cat.id, cat);
    }
    const copy = { ...lp };
    delete copy.categoryNameAr; delete copy.categoryNameEn;
    if (patIndex.has(lp.id)) {
      const idx = patIndex.get(lp.id);
      merged.patterns[idx] = { ...merged.patterns[idx], ...copy, localOverride: true };
      overridden.push(lp.id);
    } else {
      patIndex.set(lp.id, merged.patterns.length);
      merged.patterns.push(copy);
      added.push(lp.id);
    }
  }
  if (localPatterns.length) {
    merged.local = { count: localPatterns.length, added, overridden, mergedAt: nowIso() };
  }
  return { library: merged, added, overridden, localCount: localPatterns.length };
}

// Filter a library snapshot for one seat's owned indicators (keeps `must` items even if indicators
// are broad; judges still get the full library too).
export function relevantPatterns(library, keys) {
  if (!Array.isArray(keys) || !keys.length) return library.patterns || [];
  const keySet = new Set(keys);
  return (library.patterns || []).filter((p) => (p.indicators || []).some((k) => keySet.has(k)));
}

// Compute issue fingerprint keys consistently.
export function issueKey(type, parts) {
  const norm = (s) => normText(s);
  if (type === 'blocker') return `blocker|${parts.seat || ''}|${parts.criterion || ''}|${norm(parts.title)}`;
  if (type === 'gap') return `gap|${parts.seat || ''}|${parts.criterion || ''}|${norm(parts.text || parts.title)}`;
  if (type === 'gate') return `gate|${norm(parts.gateId || parts.id || parts.title)}|${parts.severity || ''}`;
  if (type === 'pattern') return `pattern|${norm(parts.patternId || 'custom')}|${norm(parts.title)}`;
  return `${type}|${norm(parts.title || '')}`;
}

export { normText };
