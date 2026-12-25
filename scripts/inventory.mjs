#!/usr/bin/env node
// OUMARA UI & UX Rating — read-only project inventory (zero dependencies, Node 18+)
// Produces a compact, deterministic inventory for intake (candidate surfaces) and
// for skill judges, so they start from facts instead of exploring the whole repo.
// Never throws for unreadable individual files/dirs — records warnings instead.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCHEMA = 'oumara-ui-rating/inventory@1';

// ---------------------------------------------------------------------------
// Static tables
// ---------------------------------------------------------------------------
const IGNORE_DIR_NAMES = new Set([
  'node_modules', '.git', '.next', '.nuxt', '.output', '.expo', 'dist', 'build',
  'out', 'coverage', '.turbo', '.vercel', '.dart_tool', 'vendor',
]);
const IGNORE_PATH_PREFIXES = ['ios/Pods', 'android/build', 'android/app/build'];

const ROUTE_ROOTS = ['app', 'src/app', 'pages', 'src/pages', 'src/screens', 'screens'];
const COMPONENT_ROOTS = [
  'src/components', 'components', 'src/ui', 'ui', 'src/shared',
  'app/_components', 'src/features', 'src/widgets',
];
const TOKEN_ROOTS = ['', 'src', 'app', 'styles', 'src/styles'];
const ENTRY_CANDIDATES = [
  'app', 'src/app', 'pages', 'src/pages', 'src/screens', 'screens',
  'src/components', 'components', 'src/ui', 'ui', 'src/shared',
  'app/_components', 'src/features', 'src/widgets', 'styles', 'src/styles',
  'lib', 'src/lib',
];

const CODE_EXT = new Set(['.tsx', '.ts', '.jsx', '.js', '.vue', '.svelte']);
const ROUTE_SKIP_NAMES = new Set([
  'layout', 'loading', 'error', 'not-found', 'template', 'default',
  'head', 'route', 'middleware', 'sitemap', 'robots',
]);

const TOKEN_PATTERNS = [
  /^tailwind\.config\./i, /^components\.json$/i, /^theme\./i, /^tokens\./i,
  /^design-tokens/i, /^colors\./i, /^variables\.css$/i, /^globals\.css$/i, /^global\.css$/i,
];

// pkg → [label, categories]
const PKG_SIGNALS = [
  ['next', 'next', ['framework']],
  ['react', 'react', ['framework']],
  ['react-dom', 'react', ['framework']],
  ['vue', 'vue', ['framework']],
  ['nuxt', 'nuxt', ['framework']],
  ['svelte', 'svelte', ['framework']],
  ['@sveltejs/kit', 'sveltekit', ['framework']],
  ['astro', 'astro', ['framework']],
  ['@angular/core', 'angular', ['framework']],
  ['expo', 'expo', ['mobile']],
  ['react-native', 'react-native', ['mobile']],
  ['tailwindcss', 'tailwindcss', ['ui', 'styling']],
  ['daisyui', 'daisyui', ['ui', 'styling']],
  ['@mui/material', 'mui', ['ui']],
  ['antd', 'antd', ['ui']],
  ['@chakra-ui/react', 'chakra', ['ui']],
  ['bootstrap', 'bootstrap', ['ui', 'styling']],
  ['tamagui', 'tamagui', ['ui']],
  ['nativewind', 'nativewind', ['ui', 'styling']],
  ['@gluestack-ui/themed', 'gluestack', ['ui']],
  ['@gluestack-ui/config', 'gluestack', ['ui']],
  ['@shopify/restyle', 'restyle', ['ui']],
  ['react-native-unistyles', 'unistyles', ['ui']],
  ['framer-motion', 'motion', ['animation']],
  ['motion', 'motion', ['animation']],
  ['react-native-reanimated', 'reanimated', ['animation']],
  ['i18next', 'i18next', ['i18n']],
  ['react-i18next', 'react-i18next', ['i18n']],
  ['next-intl', 'next-intl', ['i18n']],
  ['expo-localization', 'expo-localization', ['i18n']],
  ['playwright', 'playwright', ['testing']],
  ['@playwright/test', 'playwright', ['testing']],
  ['vitest', 'vitest', ['testing']],
  ['jest', 'jest', ['testing']],
  ['@testing-library/react', 'testing-library', ['testing']],
  ['detox', 'detox', ['testing']],
  ['typescript', 'typescript', ['language']],
];

// Ordered so the more specific category wins on overlapping filenames.
const COMPONENT_CATEGORIES = [
  ['modals', /modal|dialog|alertdialog|confirm/i, 'modal'],
  ['drawers', /drawer|sheet|bottomsheet|bottom-sheet|sidebar|panel/i, 'drawer'],
  ['toasts', /toast|snackbar|notification|banner|alert/i, 'toast'],
  ['paywalls', /paywall|subscription|premium|upgrade|pricing/i, 'screen'],
  ['permissions', /permission|request-access|access-request/i, 'element'],
  ['onboarding', /onboarding|welcome|tutorial|walkthrough|intro/i, 'screen'],
  ['empty', /empty|no-?data|zero/i, 'element'],
  ['loading', /skeleton|loader|spinner|shimmer|progress/i, 'element'],
  ['dates', /date|calendar|datetime|timepicker/i, 'element'],
  ['charts', /chart|graph|sparkline|kpi|stat/i, 'chart'],
  ['tables', /table|data-?grid|datagrid|list/i, 'table'],
  ['tabs', /tab|segmented|stepper/i, 'tabs'],
  ['forms', /form|input|field|select|combobox|checkbox|radio|switch|toggle|upload/i, 'form'],
  ['other', null, 'element'],
];

const WEB_TOOLS = ['playwright', 'chrome-devtools', 'browser', 'browse'];
const RN_TOOLS = ['agent-device (android-emulator / ios-simulator)', 'eas-simulator', 'playwright (web if supported)'];
const FLUTTER_TOOLS = ['agent-device', 'integration_test sniff'];

// ---------------------------------------------------------------------------
// Small utilities (same flavour as council.mjs)
// ---------------------------------------------------------------------------
const toSlash = (p) => String(p).replace(/\\/g, '/');
const nowIso = () => new Date().toISOString();
const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const readText = (p) => fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');

function hash4(s) {
  return crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 4);
}

function slug(s) {
  return String(s || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 60);
}

function readJsonSafe(p, ctx, label) {
  try {
    const st = fs.statSync(p);
    if (!st.isFile() || st.size > 1_000_000) {
      ctx.warn(`الملف كبير أو غير قابل للقراءة، اتخطى: ${label}`);
      return null;
    }
    const raw = readText(p).trim();
    return JSON.parse(raw);
  } catch (e) {
    ctx.warn(`مش قادر أقرأ JSON: ${label} (${e && e.message ? e.message : 'خطأ'})`);
    return null;
  }
}

function readTextSafe(p, ctx, label, limit = 200_000) {
  try {
    const st = fs.statSync(p);
    if (!st.isFile() || st.size > 1_000_000) return '';
    const fd = fs.openSync(p, 'r');
    try {
      const size = Math.min(st.size, limit);
      const buf = Buffer.alloc(size);
      fs.readSync(fd, buf, 0, size, 0);
      return buf.toString('utf8').replace(/^\uFEFF/, '');
    } finally { fs.closeSync(fd); }
  } catch (e) {
    ctx.warn(`مش قادر أقرأ الملف: ${label}`);
    return '';
  }
}

function shouldSkipDir(rel, name) {
  if (name.startsWith('.')) return true;
  if (IGNORE_DIR_NAMES.has(name)) return true;
  const r = toSlash(rel).replace(/\/$/, '');
  for (const p of IGNORE_PATH_PREFIXES) {
    if (r === p || r.startsWith(p + '/')) return true;
  }
  return false;
}

// Files directly inside a directory (no recursion, no symlink following).
function directFiles(ctx, dir, relBase) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { ctx.warn(`مش قادر أقرأ المجلد: ${toSlash(path.relative(relBase, dir)) || '.'}`); return out; }
  for (const ent of entries) {
    try {
      if (ent.isSymbolicLink() || !ent.isFile()) continue;
      const abs = path.join(dir, ent.name);
      ctx.visited++;
      if (ctx.visited > ctx.maxFiles) { ctx.truncated = true; break; }
      out.push({ abs, rel: toSlash(path.relative(relBase, abs)), name: ent.name });
    } catch { /* unreadable entry — skip quietly */ }
  }
  return out;
}

// Recursive file collector with shared caps. relBase keeps all output project-relative.
function collectFiles(ctx, startDir, relBase, { maxDepth = 7, include = () => true } = {}) {
  const out = [];
  function walk(dir, depth, relDir) {
    if (ctx.truncated) return;
    if (depth > maxDepth) { ctx.truncated = true; return; }
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
    catch { ctx.warn(`مش قادر أقرأ المجلد: ${relDir || '.'}`); return; }
    for (const ent of entries) {
      if (ctx.truncated) return;
      const abs = path.join(dir, ent.name);
      const rel = toSlash(path.relative(relBase, abs));
      let kind = '';
      try {
        if (ent.isSymbolicLink()) kind = 'link';
        else if (ent.isDirectory()) kind = 'dir';
        else if (ent.isFile()) kind = 'file';
        else {
          const st = fs.statSync(abs);
          kind = st.isDirectory() ? 'dir' : (st.isFile() ? 'file' : 'other');
        }
      } catch { ctx.warn(`مش قادر أفحص: ${rel}`); continue; }
      if (kind === 'link' || kind === 'other') continue; // never follow symlinks
      if (kind === 'dir') {
        if (shouldSkipDir(rel, ent.name)) continue;
        walk(abs, depth + 1, rel);
      } else {
        ctx.visited++;
        if (ctx.visited > ctx.maxFiles) { ctx.truncated = true; return; }
        if (include(rel, ent.name, abs)) out.push({ abs, rel, name: ent.name });
      }
    }
  }
  walk(startDir, 0, '');
  return out;
}

function uniqueId(base, used) {
  let id = base;
  let n = 2;
  while (used.has(id)) id = `${base}-${n++}`;
  used.add(id);
  return id;
}

function makeSurface(name, kind, source, seed, used, out, cap) {
  if (out.length >= cap) return;
  const base = slug(seed) || `item-${hash4(source)}`;
  out.push({ id: uniqueId(base, used), name: String(name), kind, source });
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------
export function buildInventory(root, opts = {}) {
  const absRoot = path.resolve(String(root || ''));
  let st;
  try { st = fs.statSync(absRoot); }
  catch { throw new Error(`المسار مش موجود: ${absRoot}`); }
  if (!st.isDirectory()) throw new Error(`المسار مش مجلد: ${absRoot}`);

  const ctx = {
    warnings: [],
    visited: 0,
    truncated: false,
    maxFiles: Number.isInteger(opts.maxFiles) ? opts.maxFiles : 6000,
    maxDepth: Number.isInteger(opts.maxDepth) ? opts.maxDepth : 7,
    warn(msg) { if (this.warnings.length < 100) this.warnings.push(msg); },
  };
  const maxRoutes = Number.isInteger(opts.maxRoutes) ? opts.maxRoutes : 150;
  const maxPerCat = Number.isInteger(opts.maxComponents) ? opts.maxComponents : 30;
  const maxSurfaces = Number.isInteger(opts.maxSurfaces) ? opts.maxSurfaces : 40;

  const stack = { framework: [], mobile: [], ui: [], styling: [], animation: [], i18n: [], testing: [], language: [] };
  const add = (cat, label) => { if (!stack[cat].includes(label)) stack[cat].push(label); };

  // --- Root files (shallow) ---
  const rootFiles = directFiles(ctx, absRoot, absRoot);
  const rootNames = new Map(rootFiles.map((f) => [f.name.toLowerCase(), f.name]));
  const hasExact = (n) => rootNames.has(String(n).toLowerCase());
  const hasPrefix = (p) => rootFiles.some((f) => f.name.toLowerCase().startsWith(String(p).toLowerCase()));
  const rootPath = (...parts) => path.join(absRoot, ...parts);

  // --- package.json + dependencies ---
  const pkg = hasExact('package.json') ? (readJsonSafe(rootPath('package.json'), ctx, 'package.json') || {}) : {};
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const depSet = new Set(Object.keys(deps).map((d) => String(d)));
  const routeRoots = [...ROUTE_ROOTS];

  // --- Monorepo workspaces ---
  const workspaces = [];
  const workspaceDirs = new Set();
  let isMonorepo = false;
  if (Array.isArray(pkg.workspaces)) {
    isMonorepo = true;
    for (const w of pkg.workspaces) if (typeof w === 'string') workspaces.push(w);
  } else if (pkg.workspaces && Array.isArray(pkg.workspaces.packages)) {
    isMonorepo = true;
    for (const w of pkg.workspaces.packages) if (typeof w === 'string') workspaces.push(w);
  }
  if (hasExact('pnpm-workspace.yaml')) {
    isMonorepo = true;
    const txt = readTextSafe(rootPath('pnpm-workspace.yaml'), ctx, 'pnpm-workspace.yaml', 40_000);
    for (const line of txt.split(/\r?\n/)) {
      const m = line.match(/^\s*-\s*['"]?([^'"#]+?)['"]?\s*$/);
      if (m && m[1].trim()) workspaces.push(m[1].trim());
    }
  }
  // If monorepo, read one level of workspace package.json files for extra signals.
  if (isMonorepo && workspaces.length) {
    const seenPkgDirs = new Set();
    const invRoot = path.resolve(root);
    const safeRel = (rel) => {
      const abs = path.resolve(invRoot, rel);
      return abs === invRoot || !abs.startsWith(invRoot + path.sep) ? null : abs;
    };
    for (const glob of workspaces) {
      const clean = toSlash(glob).replace(/\/+$/, '');
      if (!clean || clean === '.' || clean.startsWith('../') || path.isAbsolute(clean)) continue;
      const star = clean.indexOf('*');
      if (star < 0) {
        const abs = safeRel(clean);
        if (!abs) continue;
        if (!seenPkgDirs.has(clean) && isDir(abs)) {
          seenPkgDirs.add(clean);
          workspaceDirs.add(clean);
          const wp = readJsonSafe(path.join(abs, 'package.json'), ctx, `${clean}/package.json`);
          if (wp) for (const k of Object.keys({ ...(wp.dependencies || {}), ...(wp.devDependencies || {}) })) depSet.add(String(k));
        }
        continue;
      }
      const parent = clean.slice(0, star).replace(/\/$/, '');
      const tail = clean.slice(star + 1).replace(/^\//, '');
      if (!parent || tail) continue; // only simple "dir/*" globs are expanded
      const parentAbs = safeRel(parent);
      if (!parentAbs) { ctx.warn(`مجلد workspace خارج المشروع: ${parent}`); continue; }
      let children;
      try { children = fs.readdirSync(parentAbs, { withFileTypes: true }); }
      catch { ctx.warn(`مش قادر أقرأ المجلد: ${parent}`); continue; }
      for (const ch of children) {
        if (!ch.isDirectory() || ch.name.startsWith('.')) continue;
        const dirRel = `${parent}/${ch.name}`;
        const dirAbs = safeRel(dirRel);
        if (!dirAbs || seenPkgDirs.has(dirRel)) continue;
        seenPkgDirs.add(dirRel);
        workspaceDirs.add(dirRel);
        const wp = readJsonSafe(path.join(dirAbs, 'package.json'), ctx, `${dirRel}/package.json`);
        if (wp) for (const k of Object.keys({ ...(wp.dependencies || {}), ...(wp.devDependencies || {}) })) depSet.add(String(k));
      }
    }
    for (const d of workspaceDirs) {
      for (const suffix of ROUTE_ROOTS) {
        const r = `${d}/${suffix}`;
        if (isDir(rootPath(r))) routeRoots.push(r);
      }
    }
  }

  // --- Flutter / pubspec ---
  let isFlutter = false;
  if (hasExact('pubspec.yaml')) {
    const pub = readTextSafe(rootPath('pubspec.yaml'), ctx, 'pubspec.yaml', 120_000);
    if (/\bflutter\b/i.test(pub)) isFlutter = true;
  }

  // --- Package → stack labels ---
  for (const [pkgName, label, cats] of PKG_SIGNALS) {
    if (depSet.has(pkgName)) for (const c of cats) add(c, label);
  }
  if (isFlutter) add('mobile', 'flutter');

  // --- Root config files → stack labels ---
  if (hasPrefix('next.config.')) add('framework', 'next');
  if (hasPrefix('vite.config.')) add('framework', 'vite');
  if (hasPrefix('nuxt.config.')) add('framework', 'nuxt');
  if (hasPrefix('svelte.config.')) add('framework', 'svelte');
  if (hasExact('angular.json')) add('framework', 'angular');
  if (hasExact('app.json') || hasPrefix('app.config.')) add('mobile', 'expo');
  if (hasPrefix('tailwind.config.')) { add('ui', 'tailwindcss'); add('styling', 'tailwindcss'); }
  if (hasExact('components.json')) add('ui', 'shadcn/ui');
  if (hasExact('tsconfig.json')) add('language', 'typescript');
  if (hasExact('.maestro') || hasExact('maestro')) add('testing', 'maestro');

  // --- Package manager ---
  let packageManager = null;
  const pmField = pkg.packageManager ? String(pkg.packageManager).split('@')[0] : '';
  if (['npm', 'yarn', 'pnpm', 'bun'].includes(pmField)) packageManager = pmField;
  else if (hasExact('pnpm-lock.yaml')) packageManager = 'pnpm';
  else if (hasExact('yarn.lock')) packageManager = 'yarn';
  else if (hasExact('bun.lock') || hasExact('bun.lockb')) packageManager = 'bun';
  else if (hasExact('package-lock.json')) packageManager = 'npm';

  // --- Relevant scripts only ---
  const SCRIPT_KEYS = ['dev', 'start', 'build', 'test', 'lint', 'typecheck', 'type-check', 'e2e', 'web', 'android', 'ios', 'storybook', 'format'];
  const scripts = {};
  const rawScripts = pkg.scripts && typeof pkg.scripts === 'object' ? pkg.scripts : {};
  for (const k of SCRIPT_KEYS) if (typeof rawScripts[k] === 'string') scripts[k] = rawScripts[k];

  // --- Token files (root + shallow dirs) ---
  const tokenFiles = [];
  const tokenSeen = new Set();
  for (const d of TOKEN_ROOTS) {
    const absD = d ? path.join(absRoot, d) : absRoot;
    if (!isDir(absD)) continue;
    for (const f of directFiles(ctx, absD, absRoot)) {
      if (tokenFiles.length >= 25) { ctx.truncated = true; break; }
      if (!TOKEN_PATTERNS.some((r) => r.test(f.name))) {
        const segs = f.rel.split('/');
        if (!(segs.includes('styles') && /\.css$/i.test(f.name))) continue;
      }
      if (!tokenSeen.has(f.rel)) { tokenSeen.add(f.rel); tokenFiles.push(f.rel); }
    }
  }
  tokenFiles.sort();
  if (tokenFiles.length > 25) { tokenFiles.length = 25; ctx.truncated = true; }

  // --- CSS variables detection (read only headings of a few token files) ---
  let hasCssVars = false;
  for (const rel of tokenFiles.filter((r) => /\.css$/i.test(r)).slice(0, 8)) {
    const head = readTextSafe(rootPath(rel), ctx, rel, 64_000);
    if (/--[a-zA-Z][\w-]*\s*:/.test(head) || /:root\b/.test(head)) { hasCssVars = true; break; }
  }
  if (hasCssVars) add('styling', 'css-variables');

  // --- Routes ---
  const routes = [];
  const routeSeen = new Set();
  for (const r of routeRoots) {
    const absD = path.join(absRoot, r);
    if (!isDir(absD)) continue;
    const isPagesDir = /(^|\/)pages$/.test(r);
    const isScreenDir = /screens$/.test(r);
    const files = collectFiles(ctx, absD, absRoot, {
      maxDepth: ctx.maxDepth,
      include: (rel, name) => {
        const ext = path.extname(name).toLowerCase();
        if (!CODE_EXT.has(ext)) return false;
        const base = name.slice(0, -ext.length);
        if (base.startsWith('_') || base.startsWith('+')) return false;
        if (ROUTE_SKIP_NAMES.has(base.toLowerCase())) return false;
        if (rel.split('/').slice(0, -1).includes('api')) return false;
        if (/^page$/i.test(base) || /^index$/i.test(base)) return true;
        if (/\.screen$/i.test(base) || /[a-z]Screen$/.test(base)) return true;
        return isPagesDir || isScreenDir;
      },
    });
    for (const f of files) {
      if (routes.length >= maxRoutes) { ctx.truncated = true; break; }
      if (!routeSeen.has(f.rel)) { routeSeen.add(f.rel); routes.push(f.rel); }
    }
  }
  if (isFlutter) {
    const absLib = path.join(absRoot, 'lib');
    if (isDir(absLib)) {
      const dartFiles = collectFiles(ctx, absLib, absRoot, {
        maxDepth: ctx.maxDepth,
        include: (rel, name) => {
          if (!/\.dart$/i.test(name)) return false;
          const base = name.slice(0, -5);
          if (base.startsWith('_')) return false;
          if (rel.split('/').slice(0, -1).some((s) => /^(screens?|pages?)$/i.test(s))) return true;
          return /_screen$/i.test(base) || /[a-z]Screen$/.test(base);
        },
      });
      for (const f of dartFiles) {
        if (routes.length >= maxRoutes) { ctx.truncated = true; break; }
        if (!routeSeen.has(f.rel)) { routeSeen.add(f.rel); routes.push(f.rel); }
      }
    }
  }
  routes.sort();

  // --- Components ---
  // Scan root-level component dirs AND every workspace package dir (packages/*, apps/* …).
  const componentDirs = [];
  const addComponentDirs = (prefix) => {
    for (const d of COMPONENT_ROOTS) {
      const absD = path.join(absRoot, prefix ? `${prefix}/${d}` : d);
      if (isDir(absD) && !componentDirs.includes(absD)) componentDirs.push(absD);
    }
  };
  addComponentDirs('');
  for (const d of workspaceDirs) addComponentDirs(d);

  const componentFiles = [];
  const compSeen = new Set();
  for (const absD of componentDirs) {
    const files = collectFiles(ctx, absD, absRoot, {
      maxDepth: 5,
      include: (rel, name) => {
        if (!CODE_EXT.has(path.extname(name).toLowerCase())) return false;
        const base = name.slice(0, -path.extname(name).length);
        if (base.startsWith('.') || /^index$/i.test(base) || /\.d\.ts$/i.test(name)) return false;
        return true;
      },
    });
    for (const f of files) if (!compSeen.has(f.rel)) { compSeen.add(f.rel); componentFiles.push(f.rel); }
  }
  componentFiles.sort();

  const components = Object.fromEntries(COMPONENT_CATEGORIES.map(([k]) => [k, []]));
  for (const rel of componentFiles) {
    const base = path.basename(rel, path.extname(rel));
    let placed = false;
    for (const [key, re] of COMPONENT_CATEGORIES) {
      if (!re) continue;
      if (!re.test(base)) continue;
      const cap = key === 'other' ? 20 : maxPerCat;
      if (components[key].length < cap) components[key].push(rel);
      placed = true;
      break;
    }
    if (!placed && components.other.length < 20) components.other.push(rel);
  }

  // --- Entry dirs ---
  const entryDirs = ENTRY_CANDIDATES.filter((d) => isDir(path.join(absRoot, d))).slice(0, 30);

  // --- Suggested surfaces (suggestions only — main agent still confirms) ---
  const surfaces = [];
  const usedIds = new Set();

  for (const rel of routes) {
    let prefix = '';
    for (const r of routeRoots) {
      if (rel === r || rel.startsWith(r + '/')) { if (r.length > prefix.length) prefix = r; }
    }
    let p = prefix ? rel.slice(prefix.length + 1) : rel;
    p = p.replace(/\.[^./]+$/, '');
    p = p.replace(/\/(page|index)$/i, '').replace(/^(page|index)$/i, '');
    if (!p) {
      makeSurface('home', 'page', rel, 'home', usedIds, surfaces, maxSurfaces);
    } else {
      const segs = p.split('/').filter(Boolean);
      const last = segs[segs.length - 1] || 'home';
      makeSurface(last, 'page', rel, p, usedIds, surfaces, maxSurfaces);
    }
  }

  for (const [key, , kind] of COMPONENT_CATEGORIES) {
    for (const rel of components[key]) {
      const base = path.basename(rel, path.extname(rel));
      makeSurface(base, kind, rel, base, usedIds, surfaces, maxSurfaces);
    }
  }

  // --- Capture tools ---
  const mob = stack.mobile;
  const tools = [];
  if (stack.framework.length || !mob.length) tools.push(...WEB_TOOLS);
  if (mob.includes('expo') || mob.includes('react-native')) tools.push(...RN_TOOLS);
  if (mob.includes('flutter')) tools.push(...FLUTTER_TOOLS);
  const suggestedCaptureTools = [...new Set(tools)];
  if (!suggestedCaptureTools.length) suggestedCaptureTools.push(...WEB_TOOLS);

  return {
    schema: SCHEMA,
    root: toSlash(absRoot),
    generatedAt: nowIso(),
    warnings: ctx.warnings,
    stack,
    packageManager,
    scripts,
    monorepo: { isMonorepo, workspaces: workspaces.slice(0, 30) },
    routes,
    components,
    tokenFiles,
    entryDirs,
    suggestedSurfaces: surfaces,
    suggestedCaptureTools,
    limits: { filesVisited: ctx.visited, truncated: ctx.truncated },
  };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------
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

function isDirectRun() {
  if (!process.argv[1]) return false;
  const invoked = path.resolve(process.argv[1]);
  const self = fileURLToPath(import.meta.url);
  if (process.platform === 'win32' || process.platform === 'darwin') {
    return pathToFileURL(invoked).href.toLowerCase() === import.meta.url.toLowerCase()
      || invoked.toLowerCase() === self.toLowerCase();
  }
  return pathToFileURL(invoked).href === import.meta.url || invoked === self;
}

function humanSummary(inv, outPath) {
  const compCount = Object.values(inv.components).reduce((a, b) => a + b.length, 0);
  const stack = Object.entries(inv.stack)
    .filter(([, v]) => v.length)
    .map(([k, v]) => `${k}: ${v.join(', ')}`)
    .join(' | ') || 'مفيش(stack)';
  const compBrief = Object.entries(inv.components)
    .filter(([, v]) => v.length)
    .map(([k, v]) => `${k} ${v.length}`)
    .join('، ') || 'لا';
  const lines = [
    `جرد المشروع: ${inv.root}`,
    `الـ stack — ${stack}`,
    `الصفحات المرشحة: ${inv.routes.length} · المكوّنات: ${compCount} (${compBrief})`,
    `الأسطح المقترحة: ${inv.suggestedSurfaces.length} · أدوات التصوير: ${inv.suggestedCaptureTools.join('، ')}`,
    `تحذيرات: ${inv.warnings.length}${inv.limits.truncated ? ' · الجرد اتبتر (حدود الفحص)' : ''}`,
  ];
  if (outPath) lines.push(`اتحفظ الجرد في: ${outPath}`);
  else lines.push('استخدم --json للإخراج الكامل أو --out <file> لحفظه.');
  return lines.join('\n');
}

function main() {
  const { pos, flags } = parseArgs(process.argv.slice(2));
  const target = pos[0];
  if (!target) {
    console.error('✖ محتاج مسار المشروع. استخدم: node inventory.mjs <projectRoot> [--out <file>] [--json]');
    process.exit(1);
  }
  const inv = buildInventory(target);
  const outPath = flags.out && flags.out !== true ? path.resolve(String(flags.out)) : null;
  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(inv, null, 2) + '\n', 'utf8');
  }
  if (flags.json) {
    console.log(JSON.stringify(inv, null, 2));
  } else {
    console.log(humanSummary(inv, outPath));
  }
}

if (isDirectRun()) {
  try { main(); }
  catch (e) {
    if (e && e.isUserError) { console.error('✖ ' + e.message); process.exit(1); }
    console.error('✖ ' + (e && e.message ? e.message : String(e)));
    process.exit(1);
  }
}
