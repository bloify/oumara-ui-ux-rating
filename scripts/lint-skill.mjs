#!/usr/bin/env node
// Zero-dependency health check for this skill's public interface:
// frontmatter spec (name, "Use when" description <= 1024 chars), version sync
// (SKILL.md <-> CHANGELOG.md <-> README.md), referenced files exist, SKILL.md
// stays under the 20 KB on-demand ceiling, and council.mjs commands shown in
// SKILL.md exist in `council.mjs --help`.
// Run: node scripts/lint-skill.mjs  (add --json for machine output)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const errors = []
const warnings = []
const stats = {}
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/')

function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/)
  if (!m) return null
  const lines = m[1].split(/\r?\n/)
  const data = {}
  let currentKey = null
  for (const line of lines) {
    const kv = line.match(/^([A-Za-z0-9_-]+):(?:\s*(.*))?$/)
    if (kv) {
      currentKey = kv[1]
      const val = (kv[2] || '').trim()
      if (val === '>-' || val === '>' || val === '|' || val === '|-') {
        data[currentKey] = { folded: true, lines: [] }
      } else {
        data[currentKey] = val.replace(/^["']|["']$/g, '')
        currentKey = null
      }
    } else if (currentKey && /^\s+/.test(line) && data[currentKey] && data[currentKey].folded) {
      data[currentKey].lines.push(line.trim())
    } else if (line.trim() === '') {
      currentKey = null
    }
  }
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === 'object' && v.folded) data[k] = v.lines.join(' ').replace(/\s+/g, ' ').trim()
  }
  return { data, body: text.slice(m[0].length), rawBlock: m[1] }
}

// 1) Frontmatter
const skillPath = path.join(ROOT, 'SKILL.md')
const raw = fs.readFileSync(skillPath, 'utf8')
const fm = parseFrontmatter(raw)
if (!fm) {
  errors.push('SKILL.md: missing YAML frontmatter block (--- ... ---).')
} else {
  const { data } = fm
  const dirName = path.basename(ROOT)
  if (!data.name) errors.push('SKILL.md: frontmatter.name is required.')
  else {
    if (data.name !== dirName) errors.push(`SKILL.md: name "${data.name}" must match directory "${dirName}".`)
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.name)) errors.push('SKILL.md: name must be lowercase alphanumerics and single hyphens.')
    if (data.name.length > 64) errors.push('SKILL.md: name exceeds 64 characters.')
  }
  stats.descriptionChars = typeof data.description === 'string' ? data.description.length : 0
  if (!data.description) errors.push('SKILL.md: frontmatter.description is required.')
  else {
    if (data.description.length > 1024) errors.push(`SKILL.md: description is ${data.description.length} chars (max 1024 per Agent Skills spec).`)
    if (!/^Use when\b/i.test(data.description)) errors.push('SKILL.md: description should start with "Use when ..." (triggering conditions only).')
  }
  stats.version = data.metadata_version || null
  const mv = fm.rawBlock.match(/^\s+version:\s*["']?([0-9]+\.[0-9]+\.[0-9]+)["']?\s*$/m)
  stats.version = mv ? mv[1] : null
  if (!stats.version) errors.push('SKILL.md: metadata.version (x.y.z) is missing.')
}

// 2) Size ceiling (on-demand SKILL.md must stay under 20,000 bytes — writing-skills)
stats.skillBytes = Buffer.byteLength(raw, 'utf8')
if (stats.skillBytes > 20000) errors.push(`SKILL.md is ${stats.skillBytes} bytes (max 20,000). Move details to references/.`)

// 3) Version sync with CHANGELOG.md and README.md
if (stats.version) {
  try {
    const changelog = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8')
    const cm = changelog.match(/^##\s+([0-9]+\.[0-9]+\.[0-9]+)/m)
    if (!cm) errors.push('CHANGELOG.md: no "## x.y.z" release heading found.')
    else if (cm[1] !== stats.version) errors.push(`Version mismatch: SKILL.md ${stats.version} vs CHANGELOG.md ${cm[1]}.`)
    else stats.changelogVersion = cm[1]
  } catch { errors.push('CHANGELOG.md is missing.') }
  try {
    const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')
    const badge = readme.match(/badge\/Version-([0-9]+\.[0-9]+\.[0-9]+)/)
    if (badge && badge[1] !== stats.version) errors.push(`Version mismatch: SKILL.md ${stats.version} vs README badge ${badge[1]}.`)
    const cur = readme.match(/الإصدار الحالي\s+([0-9]+\.[0-9]+\.[0-9]+)/)
    if (cur && cur[1] !== stats.version) errors.push(`Version mismatch: SKILL.md ${stats.version} vs README "الإصدار الحالي ${cur[1]}".`)
    const tree = readme.match(/version\s+([0-9]+\.[0-9]+\.[0-9]+)\)/)
    if (tree && tree[1] !== stats.version) errors.push(`Version mismatch: SKILL.md ${stats.version} vs README SKILL.md tree entry (version ${tree[1]}).`)
    stats.readmeVersion = badge ? badge[1] : null
  } catch { errors.push('README.md is missing.') }
}

// 4) Referenced skill files exist (backticked paths like `references/x.md`, `scripts/y.mjs`, `assets/z.md`)
const refs = new Set()
for (const m of raw.matchAll(/`((?:references|scripts|assets)\/[A-Za-z0-9_][A-Za-z0-9_./-]*)`/g)) {
  const p = m[1].replace(/[.,;:)\]]+$/, '').replace(/\/+$/, '')
  if (!p || p.includes('*') || p.includes('<')) continue
  refs.add(p)
}
stats.referencesChecked = refs.size
for (const p of [...refs].sort()) {
  if (!fs.existsSync(path.join(ROOT, p))) errors.push(`SKILL.md references a missing file: ${p}`)
}

// 5) CLI commands in `council.mjs --help` are documented somewhere (SKILL.md or references) + no unknown commands in SKILL.md
const helpRun = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'council.mjs'), '--help'], { encoding: 'utf8' })
if (helpRun.status !== 0) {
  errors.push(`council.mjs --help failed (exit ${helpRun.status}): ${(helpRun.stderr || helpRun.stdout || '').slice(0, 200)}`)
} else {
  const help = helpRun.stdout || ''
  const known = new Set()
  for (const line of help.split(/\r?\n/)) {
    const m = line.match(/^ {2}([a-z][a-z0-9-]*)\b/)
    if (m) known.add(m[1])
  }
  const docFiles = ['SKILL.md', 'references/playbook-details.md', 'references/council-operations.md', 'references/systems-v4.md', 'references/reporting.md', 'README.md']
  const corpus = docFiles.map((f) => (fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), 'utf8') : '')).join('\n')
  stats.commandsChecked = known.size
  for (const cmd of [...known].sort()) {
    const re = new RegExp(`(^|[^a-z0-9-])${cmd}([^a-z0-9-]|$)`)
    if (!re.test(corpus)) errors.push(`CLI command "${cmd}" exists in council.mjs --help but is not documented in docs/references.`)
  }
  for (const m of raw.matchAll(/council\.mjs["']?\s+([a-z][a-z0-9-]*)/g)) {
    if (!known.has(m[1])) errors.push(`SKILL.md shows council.mjs command "${m[1]}" but it is not in council.mjs --help.`)
  }
}

// 6) Required reference files exist
for (const ref of ['references/rubric.md', 'references/rtl-audit.md', 'references/skill-bench.md', 'references/fix-routing.md', 'references/impeccable-gate.md', 'references/reporting.md', 'references/capture-matrix.md', 'references/council-operations.md', 'references/arabic-egyptian.md', 'references/systems-v4.md']) {
  if (!fs.existsSync(path.join(ROOT, ref))) errors.push(`Required reference missing: ${ref}`)
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ ok: errors.length === 0, errors, warnings, stats }, null, 2))
} else {
  if (warnings.length) for (const w of warnings) console.warn('WARN', w)
  if (errors.length) {
    for (const e of errors) console.error('FAIL', e)
    process.exit(1)
  }
  console.log(`SKILL LINT PASSED — v${stats.version}, description ${stats.descriptionChars}/1024 chars, SKILL.md ${stats.skillBytes}/20000 bytes, ${stats.referencesChecked} files + ${stats.commandsChecked} commands checked`)
}
process.exit(errors.length ? 1 : 0)
