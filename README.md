# OUMARA — UI & UX Rating

**An agent skill that rates and improves a product's UI/UX in blind, auditable rounds — then hands you an Arabic RTL, before / middle / after report.**

A fresh council of independent judges (vision models, skill-backed expert agents, or both) scores screenshots against **10 fixed indicators out of 10**, with a note, a suggestion and evidence for every score. The main agent fixes what they find. Each round is re-judged by **brand-new judges** and kept only when a strict majority prefers it and nothing regresses beyond measured judge noise — otherwise the changes are reverted.

> Works as a `SKILL.md` agent skill (Claude Code, OpenCode, Codex-style harnesses). Zero dependencies: just Node 18+ and the agent tools you already have.

---

## What it does

- **Asks first, in Egyptian Arabic.** It inventories the candidate surfaces (pages, modals, drawers, toasts, empty/loading/error states, time-triggered elements), lets you choose all or some, then asks for the goal — a target score or a number of rounds — and the judge panel. If anything is ambiguous it stops and asks *«تقصد كذا ولا كذا ولا كذا؟»* instead of guessing. It understands Arabic written without diacritics (tashkeel) and normalizes it before matching.
- **Full evidence capture.** Light/dark themes, mobile/tablet/web viewports, every state, overlays, plus **behavior strips** (before action → during → after) for the behavior indicator. Neutral, round-free filenames and manifests go to judges.
- **Two kinds of blind judges.**
  - **Image panel** — fresh vision subagents that only see screenshots, the manifest, the brief and the rubric. Nothing else exists in their package.
  - **Skill panel** — fresh subagents that load your installed UI/UX skills (`ui-polish`, `design-tokens`, `ux-check`, `ui-ux-active`, `ui-ux-passive`, `motion`, `arabic-ui`, `rtl-ui`, `allyward`, `break-ui`, `mobile-native`, …) and audit the code + live app, with file:line / selector / measured evidence. They also receive optional **measured evidence** (`allyward` a11y checks, `awwwards` hover/motion/flow data, `chrome-devtools` measurements) and a **project inventory**.
  - **Dual panel** (default recommendation) — both, scored independently; the goal must be met by both.
- **10 fixed indicators** (each 0–10, half-point steps):
  1. `hierarchy` — Visual hierarchy & focus
  2. `layout` — Layout, alignment & spacing
  3. `typography` — Typography & readability (Arabic-first aware)
  4. `color_theme` — Color, contrast & themes (light/dark)
  5. `consistency` — Consistency & design-system adherence
  6. `behavior` — Interaction behavior, feedback & robustness (focus/press, pending & loading, success/failure recovery, destructive actions & undo, motion & interruption, worst-case data)
  7. `affordance` — Action clarity, navigation & affordances
  8. `copy_rtl` — Copy, Arabic quality, RTL & bidi
  9. `a11y` — Visual accessibility cues & measurements
  10. `responsive` — Responsive adaptation across viewports
- **Goal is a compound rule:** panel mean ≥ target **and** every indicator ≥ target − floor **and** no active blockers **and** no evidence gaps **and** (in climbs) a passing Behavior pass.
- **Noise-aware, blind keep/revert.** A two-pass identical baseline measures judge noise (`noise = max(noiseFloor, biggest score movement)`). Every candidate round gets a fresh score plus a **blind A/B pick** (unlabelled, random order per judge). It is kept only if a strict majority prefers it **and** no indicator drops by more than the noise; otherwise it is reverted — never patched forward. Separable survivors can be re-judged once as `<n>r`.
- **Behavior pass.** Real interaction checks after each kept round: keyboard, focus return, Escape/dismiss, hover/press, resize/zoom/RTL, floating elements, slow/failure/retry, undo/toasts.
- **Self-contained HTML report.** Dark + orange, Arabic RTL: score-per-round line with judge-spread band, per-indicator and per-judge first→last charts, target checklist, **before / what changed / after** draggable comparison slider with viewport/theme/state filters, behavior strips, measured-evidence tables, judge notes & evidence, and full JSON.
- **Auditable state.** Everything lives in `.oumara/ui-rating/<slug>/` — config, briefs, neutral evidence, isolated judge packages, summaries, diffs, decisions, behavior checks and the report. Resume any time with `status`.
- **Pluggable judges.** Subagents, an external MCP/tool, or a human/manual folder all use the same strict JSON protocol.

---

## How a climb works

```
 Intake (scope, goal, panel, coverage)            ← asks in Egyptian Arabic; ambiguity gate
        │
        ▼
 Capture round 00 evidence  +  optional measured evidence (a11y / behavior)
        │
        ▼
 prepare 00 → isolated per-seat blind packages → fresh judges → ingest 00
        │
        ▼
 prepare 00b (identical images + identical measured evidence) → fresh judges → ingest 00b → noise
        │
        ▼
 ┌─────────────── Round n (01, 02, …) ──────────────────────────────┐
 │ analyse feedback → verify → worker subagent(s) fix (worker skills)│
 │ → verify build/tests → capture → prepare → measure → fresh judges │
 │ → ingest → decide:                                               │
 │     keep   = no regression beyond noise + strict majority         │
 │     revert = otherwise (never patch forward; survivors once as nr)│
 │ → if kept: behavior pass → target check                           │
 └───────────────────────────────────────────────────────────────────┘
        │
        ▼
 Stop when achieved, budget spent (default 6 rounds), or paused after 2 losing rounds
        │
        ▼
 report  →  report/index.html   (before / middle / after + charts + notes)
```

---

## Installation

Copy (or symlink/junction) the `oumara-ui-ux-rating` folder into your agent's skills folder:

| Harness | Folder |
|---|---|
| Claude Code | `~/.claude/skills/oumara-ui-ux-rating` |
| Codex / shared agents | `~/.agents/skills/oumara-ui-ux-rating` |
| Codex | `~/.codex/skills/oumara-ui-ux-rating` |
| OpenCode | `~/.opencode/skills/oumara-ui-ux-rating` or `~/.config/opencode/skills/oumara-ui-ux-rating` |

Windows (junction):

```powershell
New-Item -ItemType Junction -Path "$env:USERPROFILE\.claude\skills\oumara-ui-ux-rating" -Target "C:\path\to\oumara-ui-ux-rating"
```

Requirements: **Node 18+** (no `npm install`, no dependencies). `git` is needed only for the per-fix commits and reverts. For the skill panel, point `project.root` at your repo; for the image panel alone no repo access is needed.

Check availability:

```bash
node scripts/council.mjs doctor     # Node, installed companion skills, bench report
node scripts/selftest.mjs           # full end-to-end self-test (16 checks, ~10s, temp dir only)
```

---

## Usage

Talk to your agent:

> «قيّم شاشة إتمام الطلب في المشروع ده وحسّنها لحد ما توصل 8.5 — عايز تقييم نهاري وليلي، موبايل وتابلت وويب.»
>
> *"Rate the checkout screen and climb it to 8.5. Use a dual panel (3 vision judges + skill judges). Check light/dark, mobile/tablet/web, and all popups/drawers."*

The skill will:
1. Run `inventory.mjs` / explore the project, present a numbered surface list, and ask the intake questions (scope, climb vs one-shot review, target/floor/max rounds, panel & judges from what is actually available, coverage, protected decisions) — in one message.
2. Capture evidence and run rounds until the goal is achieved, the budget is spent, or it pauses for you.
3. Build `report/index.html` and give you a short, honest summary.

**Modes**
- **Climb** (`runType: "climb"`) — iterative improvement with keep/revert.
- **Review** (`runType: "review"`) — one blind scoring pass, no edits; Behavior pass optional by default.
- **Panel** — `image`, `skill`, or `dual`.
- **Connectors per seat** — `subagent` (default), `mcp` (external tool/agent), or `manual` (hand the isolated seat folder to any judge/model/human).

### CLI reference

```bash
node scripts/council.mjs <command> [args]
```

| Command | Purpose |
|---|---|
| `doctor` | Check Node + installed companion skills; suggest skill seats |
| `init <dir> --config <file>` | Validate config, write state, briefs |
| `inventory <dir> [--root <projectRoot>]` | Scan project (stack, routes, classified components, token files, scripts, suggested surfaces) → `inventory.json` |
| `prepare <dir> <round> --evidence <dir>` | Neutralize evidence; create one isolated blind package per seat; build per-seat blind A/B compare packages |
| `measure <dir> <round> --kind a11y\|behavior --file <json>` | Attach measured evidence to skill seats' packages (never to image seats); `00b` inherits `00`'s automatically |
| `ingest <dir> <round>` | Validate judge JSON, compute summary, resolve blind picks with per-seat keys |
| `noise <dir>` | Compute judge noise from the two identical baselines (`00` + `00b`) |
| `diff <dir> <round>` | Score delta vs the last kept round |
| `decide <dir> <round> --changes "…"` | Apply the keep/revert rule and update state (also supports documented `--override … --reason`) |
| `behavior <dir> <round> --file <checks.json>` | Record the Behavior pass |
| `dismiss <dir> --round R --seat S --criterion C --title "…" --reason "…"` | Exclude a verified false blocker (Arabic-tolerant title matching) |
| `target <dir> [--round R]` | Evaluate target, per-indicator floor, blockers, gaps, behavior pass, budget |
| `status <dir>` | Current state + next step (resume) |
| `report <dir>` | Build `report/index.html` with copied assets |

Standalone helpers: `scripts/inventory.mjs <root> --json` and `scripts/selftest.mjs`.

---

## Companion skills & MCPs (optional)

The skill works with an image panel only, out of the box. When available in the session it automatically uses them (never installs or enables anything without your approval):

- **Capture & states:** Playwright / `playwright-cli` / `webapp-testing`, `chrome-devtools` MCP (dark-mode, device, slow/offline network emulation), `browser` / `browse` / `browsermcp` for logged-in flows, `agent-device` + Android/iOS emulator skills or `eas-simulator` for mobile apps.
- **Measured evidence:** `allyward` + `allyward-browser-audit` (deterministic WCAG 2.2 AA checks & browser measurements), `awwwards` MCP (`analyze_hover_census`, `get_motion_dna`, `analyze_scroll_map`, `analyze_network_capture`, `verify_flow`), `break-ui` for worst-case data.
- **Skill judge bench:** `ui-ux-pro-max`, `ui-polish`, `design-tokens`, `impeccable`, `no-ui-slop`, `ux-check`, `ui-ux-active`, `ui-ux-passive`, `motion`, `review-animations`, `arabic-ui`, `rtl-ui`, `dualkit-*`, `ux-writing`, `mobile-native`, `web-design-guidelines`, `allyward`, `break-ui`, `shadcn-ui-mcp-server` and more. See `references/skill-bench.md`.
- **Worker fix routing:** each defect type maps to the right skills for the fixing subagent (`references/fix-routing.md`).

`doctor` lists which bench skills are installed on your machine.

---

## Repository layout

```
oumara-ui-ux-rating/
├── SKILL.md                     # the workflow the agent follows
├── references/
│   ├── rubric.md                # 10 indicators, anchors, evidence & blocker rules
│   ├── arabic-egyptian.md       # Egyptian Arabic, no-tashkeel normalization, ambiguity gate, RTL review
│   ├── capture-matrix.md        # surfaces × viewports × themes × states, behavior strips, manifest
│   ├── evidence-tools.md        # measured evidence playbooks (a11y / behavior / live flow)
│   ├── skill-bench.md           # skill seats, surface auto-attach, connectors (subagent/MCP/manual)
│   ├── fix-routing.md           # worker subagent brief + indicator → skills routing table
│   ├── council-operations.md    # CLI, storage layout, decision rule, retries, resume
│   └── reporting.md             # chat summaries + report contents
├── assets/
│   ├── judge-score-image.md     # blind vision judge prompt
│   ├── judge-score-skill.md     # blind skill judge prompt
│   ├── judge-compare-image.md   # blind A/B compare prompt
│   ├── brief-template.md / compare-brief-template.md
│   ├── report-template.html     # dark + orange Arabic RTL interactive report
│   └── config.example.json      # full config example (dual panel, 4 skill seats + image seats)
├── scripts/
│   ├── council.mjs              # zero-dependency CLI
│   ├── inventory.mjs            # project scanner
│   └── selftest.mjs             # end-to-end self-test
├── README.md
└── LICENSE
```

---

## Design principles

- **The main agent never judges its own work** and never fills a missing judge's seat. Incomplete results stay pending; retry only the missing seat with the same package.
- **Fresh, isolated, blind judges every time.** Each seat gets its own package folder containing only what it is allowed to see — no other seat's task/output, no target, no round number, no previous scores, no agent reasoning. Image seats never receive code, measured evidence or inventory.
- **Evidence before scores.** Notes and suggestions are mandatory per indicator, with at least one evidence item; missing evidence is a `gap`, not a guess. Deterministic measurements from tools override visual estimates in skill seats.
- **Frozen rules.** Rubric, seats and scope are fixed for a climb; changing them requires a fresh double baseline.
- **Reversible work.** One commit per separable fix; a losing round is reverted, not patched forward.
- **Owner overrides:** `prefers-reduced-motion` is never penalized (configurable via `overrides`); protected decisions are never reopened.
- **Arabic-first, tashkeel-tolerant.** Owners write Arabic without diacritics; CLI matching and agent understanding normalize diacritics, tatweel, alef/ya/ta-marbuta forms and digits. UI copy without tashkeel is not penalized by itself.

---

## Limitations

- Screenshots cannot prove behavior or accessibility on their own — the Behavior pass and measured evidence exist to close that gap; if tools are unavailable, judges log gaps instead of guessing.
- Judge panels cost model calls: with 3 image judges a climb baseline costs 6 judge calls and each round costs 6 more (score + blind compare), plus any skill seats. The skill estimates this during intake.
- The report is in Arabic (RTL) by design; the CLI and skill logic are language-neutral.
- Works best when the app can be run and captured deterministically; otherwise the user can supply screenshots per surface/state.

## Credits

Inspired in part by [`design-hillclimb`](https://github.com/amElnagdy/design-hillclimb) (MIT) — the ideas of a council of other makers' models, a double baseline to measure noise, blind A/B keep-or-revert rounds, never patching forward, and a real behavior pass after the climb. This skill adapts those ideas to a fixed 10-indicator rubric, isolated per-seat blind packages, a skill-backed expert panel, measured evidence, a compound target, Arabic/Egyptian workflows and a bilingual-friendly report.

## License

[MIT](LICENSE)
