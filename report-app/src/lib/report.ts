import { locale, t } from "./i18n"

export interface Criterion {
  key: string
  ar: string
  short: string
}

export interface Seat {
  id: string
  kind: "image" | "skill" | string
  label: string
  labelEn?: string
  model?: string
  maker?: string
  connector?: string
  skills?: string[]
  owns?: string[]
  compare?: boolean
}

export interface SeatStat {
  id: string
  kind: string
  label: string
  overall: number
  criteria: Record<string, number>
  owns?: string[]
  skills?: string[]
}

export interface IndicatorStat {
  key: string
  name?: string
  mean: number
  min: number
  max: number
  spread: number
  bySeat: { seat: string; kind: string; label: string; score: number }[]
  panels: { image: number | null; skill: number | null }
}

export interface Blocker {
  seat?: string
  seatLabel?: string
  kind?: string
  criterion: string
  title: string
  where?: string
  why?: string
}

export interface Gap {
  seat?: string
  seatLabel?: string
  kind?: string
  text: string
}

export interface CompareSeatResult {
  pick: "A" | "B" | "tie" | string
  resolved: "candidate" | "kept" | "tie" | string
  confidence?: string
  reason: string
  perCriterion?: Record<string, { winner?: string; why?: string }> | null
}

export interface CompareSummary {
  complete: boolean
  total: number
  votesCandidate: number
  votesKept: number
  ties: number
  majorityCandidate: boolean
  bySeat: Record<string, CompareSeatResult> | null
}

export interface PanelSummary {
  mean: number
  covered: string[]
  seats: string[]
}

export interface Summary {
  complete: boolean
  headline: number | null
  panels?: { image: PanelSummary | null; skill: PanelSummary | null } | null
  indicators?: Record<string, IndicatorStat> | null
  seats?: SeatStat[] | null
  blockers?: Blocker[]
  gaps?: Gap[]
  compare?: CompareSummary | null
  measured?: Record<string, { source?: string; summary?: string; attachedAt?: string }> | null
  pending?: { seat: string; label?: string; reason?: string }[]
}

export interface SkillScore {
  skill: string
  score: number
  note: string
  suggestion: string
  evidence: string[]
  confidence?: string
}

export interface MergedSuggestion {
  text: string
  sources: string[]
}

export interface JudgeScore {
  score: number
  note: string
  suggestion: string
  evidence: string[]
  confidence?: string
  bySkill?: SkillScore[]
  mergedSuggestions?: MergedSuggestion[]
}

export interface JudgeDetail {
  schema?: string
  seat: string
  verdict: string
  scores: Record<string, JudgeScore>
  topFixes: string[]
  blockers: Blocker[]
  gaps: string[]
  impeccable?: { skill?: string; version?: string; commands?: string[]; findings?: string[]; gateReviewed?: boolean }
}

export interface Decision {
  round: string
  outcome: "keep" | "revert" | string
  computedOutcome?: string
  override?: { outcome: string; reason: string } | null
  reasons: string[]
  changes?: string
  note?: string
  decidedAt?: string
  noise?: number
}

export interface BehaviorCheck {
  area: string
  item: string
  result: "pass" | "fail" | "na" | "warn" | string
  evidence?: string
  note?: string
}

export interface BehaviorPass {
  round?: string
  status: "pass" | "fail" | string
  summary?: string
  by?: string
  checkedAt?: string
  checks: BehaviorCheck[]
}

export interface MeasuredCheck {
  area?: string
  item?: string
  result?: "pass" | "fail" | "warn" | "na" | string
  severity?: string
  evidence?: string
  note?: string
}

export interface Measurement {
  name?: string
  value?: string | number
  unit?: string
  selector?: string
  pass?: boolean
  note?: string
}

export interface MeasuredEnvelope {
  kind?: string
  source?: string
  summary?: string
  attachedAt?: string
  data?: {
    source?: string
    summary?: string
    checks?: MeasuredCheck[]
    measurements?: Measurement[]
    raw?: unknown
    [key: string]: unknown
  }
}

export interface GateFinding {
  id: string
  severity: "P0" | "P1" | "P2" | "P3" | string
  source: "audit" | "critique" | string
  heuristic?: number | string
  dimension?: string
  where?: string
  what: string
  fix?: string
  overridden?: boolean
}

export interface GateData {
  schema?: string
  impeccableVersion?: string
  engineVersion?: string
  commands: string[]
  contextUsed: boolean
  overridesApplied?: string[]
  detect: { summary?: Record<string, number>; findings?: unknown[]; [key: string]: unknown }
  audit: {
    score: number
    maxScore: number
    dimensions: { key: string; name: string; score: number; keyFinding?: string }[]
    implementationIntegrity?: { verdict?: string; summary?: string } | null
    findings: GateFinding[]
  }
  critique: {
    score: number
    maxScore: number
    heuristics: { n?: number; name: string; score: number; keyIssue?: string }[]
    summary?: string
    findings: GateFinding[]
  }
}

// --- Optional v4.0 evidence / review data -----------------------------------
// Everything below is optional: older reports may not carry it. Every consumer
// must guard for missing fields.

export interface IssueSummary {
  total: number
  open: number
  resolved: number
  regressed: number
  dismissed: number
  acceptedDebt: number
}

export interface IssueItem {
  id: string
  type: "blocker" | "gap" | "gate" | "pattern"
  severity?: string
  title: string
  criterion?: string
  patternId?: string
  seat?: string
  where?: string
  why?: string
  suggestion?: string
  status: "open" | "resolved" | "regressed" | "dismissed" | "accepted-debt" | "in_fix"
  firstRound: string
  lastRound?: string
  resolvedRound?: string
  regressedRound?: string
  rounds: string[]
  note?: string
}

export interface IssuesData {
  schema: string
  updatedAt: string
  round?: string
  summary: IssueSummary
  items: IssueItem[]
}

export interface CalibrationConfidence {
  high: number
  medium: number
  low: number
}

export interface CalibrationSeat {
  seat: string
  label: string
  kind: string
  scores: number
  meanBias: number
  meanAbsDeviation: number
  spread: number
  confidence?: CalibrationConfidence
  compareVotes?: number
  compareAgreements?: number
  flags: string[]
}

export interface CompareAgreement {
  votes: number
  agreements: number
  rate: number
}

export interface CalibrationWarning {
  seat: string
  code: string
  message: string
}

export interface CalibrationData {
  schema: string
  updatedAt: string
  rounds: string[]
  thresholds: { bias: number; deviation: number }
  compareAgreement?: CompareAgreement | null
  seats: CalibrationSeat[]
  warnings: CalibrationWarning[]
}

export interface BudgetLimits {
  maxCalls?: number | null
  maxWorkerCalls?: number | null
  maxTokens?: number | null
  maxCost?: number | null
  maxMinutes?: number | null
  warnAtPercent?: number
}

export interface BudgetUsed {
  calls: number
  workerCalls: number
  tokensIn: number
  tokensOut: number
  cost: number | null
  minutes: number
}

export interface BudgetRemaining {
  calls?: number | null
  workerCalls?: number | null
  cost?: number | null
}

export interface BudgetPercent {
  calls?: number | null
  workerCalls?: number | null
  cost?: number | null
}

export interface BudgetEntry {
  id?: string
  at?: string
  kind: string
  calls?: number
  model?: string
  round?: string
  taskId?: string
  tokensIn?: number
  tokensOut?: number
  cost?: number | null
  durationMs?: number
  note?: string
}

export interface BudgetData {
  schema: string
  configured: boolean
  currency?: string
  limits: BudgetLimits
  used: BudgetUsed
  remaining?: BudgetRemaining
  percent?: BudgetPercent
  status?: "unconfigured" | "ok" | "warning" | "exhausted"
  exhausted?: boolean
  entries?: BudgetEntry[]
}

export interface LocalPatterns {
  count: number
  ids: string[]
}

export interface CoverageData {
  schema?: string
  ok: boolean
  expected: number
  covered: number
  missing: string[]
  extra?: string[]
  behaviorStrips: number
  requirements?: Record<string, unknown>
  warnings?: string[]
}

export interface VisualDiffFile {
  id: string
  file?: string
  baseFile?: string
  status: string
  ratio?: number
  changedPixels?: number
  totalPixels?: number
  boundingBox?: { x: number; y: number; w: number; h: number } | null
  grid?: number[][]
}

export interface VisualDiffData {
  schema?: string
  round: string
  baseRound: string
  overallRatio: number
  changedFiles: number
  identical: boolean
  threshold: number
  files: VisualDiffFile[]
}

export interface VerifyCommand {
  command: string
  exitCode: number
  ok: boolean
  durationMs?: number
  stdoutTail?: string
  stderrTail?: string
}

export interface VerifyData {
  schema?: string
  round: string
  status: "pass" | "fail" | "missing"
  ranAt?: string
  cwd?: string
  commands: VerifyCommand[]
}

export interface PatternProposal {
  id: string
  patternId: string
  title: string
  status: string
  severity: string
  indicator: string
  where?: string
  why?: string
  suggestion?: string
  decision?: string
  recommended?: boolean
  whyRecommended?: string
}

export interface PatternDecision {
  decision: "approve" | "reject"
  note?: string
  decidedAt?: string
  id?: string
}

export interface PatternProposalsData {
  proposals: PatternProposal[]
  decisions: Record<string, PatternDecision>
  counts?: { total: number; approved: number; rejected: number; pending: number }
}

export interface RoundData {
  round: string
  label: string
  role: string
  kept: boolean
  decided: boolean
  headline: number | null
  complete: boolean
  summary: Summary
  details: Record<string, JudgeDetail>
  compareDetails: Record<string, CompareSeatResult>
  legacy?: boolean
  legacyRubric?: string
  legacySeats?: Seat[]
  decision: Decision | null
  behavior: BehaviorPass | null
  measured: Record<string, MeasuredEnvelope> | null
  gate?: GateData | null
  gateMarkdown?: string | null
  coverage?: CoverageData | null
  visualDiff?: VisualDiffData | null
  verify?: VerifyData | null
  patternProposals?: PatternProposalsData | null
  changes: string
  note: string
}

export function gateAllFindings(gate: GateData | null | undefined): GateFinding[] {
  if (!gate) return []
  return [...(gate.audit?.findings ?? []), ...(gate.critique?.findings ?? [])]
}

export function activeGateBlockers(data: ReportData, round: string, gate: GateData | null | undefined): GateFinding[] {
  const dismissed = (data.dismissedGateFindings ?? []).filter((d) => String(d.round) === String(round))
  return gateAllFindings(gate).filter(
    (f) => (f.severity === "P0" || f.severity === "P1") && f.overridden !== true && !dismissed.some((d) => String(d.id) === String(f.id)),
  )
}

export interface TargetInfo {
  round?: string
  achieved: boolean
  complete?: boolean
  target: number
  floor: number
  targetRule?: string
  headline?: number | null
  panels?: Record<string, { mean: number; covered: string[]; pass: boolean; targetMet?: boolean; belowFloor: { criterion: string; mean: number }[] }>
  belowFloor?: { criterion: string; mean: number }[]
  activeBlockers?: Blocker[]
  gaps?: Gap[]
  behaviorPass?: string
  gate?: { present: boolean; auditScore?: number | null; critiqueScore?: number | null; findingsTotal?: number; p0p1Open?: number; impeccableVersion?: string } | null
  gateBlockers?: GateFinding[]
  failures?: string[]
  roundsUsed?: number
  maxRounds?: number
  budgetExhausted?: boolean
  paused?: boolean
}

export interface SlotSeriesItem {
  round: string
  label: string
  kept?: boolean
  files: string[]
}

export interface GallerySlot {
  id: string
  kind: string
  surface: string
  surfaceName?: string
  label: string
  viewport: string
  theme: string
  state: string
  description?: string
  trigger?: string
  series: SlotSeriesItem[]
}

export interface ChangelogItem {
  round: string
  label: string
  kept: boolean
  outcome: string
  changes: string
  note: string
  reasons: string[]
  override?: { outcome: string; reason: string } | null
  headline: number | null
  delta: number | null
}

export interface NoiseInfo {
  noise: number
  maxDelta: number
  noiseFloor?: number
  deltas?: { seat: string; criterion: string; a: number; b: number; delta: number }[]
}

export interface ReportData {
  schema: string
  generatedAt: string
  meta: {
    title: string
    slug: string
    productBrief: string
    panel: "image" | "skill" | "dual" | string
    runType: "climb" | "review" | string
    mode?: "deep" | "quick" | string
    quickVariant?: "standard" | "super" | string
    superQuick?: { judges?: number; skills?: string[] } | null
    overallJudges?: number
    weights?: Record<string, number>
    rubricVersion?: string
    impeccableMinVersion?: string
    language?: string
    target: number
    floor: number
    floorOffset?: number
    targetRule: string
    maxRounds: number
    noise: number | null
    keptRound: string
    firstRound: string
    roundsUsed: number
    achieved: boolean
    status: string
    consecutiveLosses?: number
    requireBehaviorPass?: boolean
    createdAt?: string
  }
  criteria: Criterion[]
  seats: Seat[]
  scope: {
    surfaces?: { id: string; name: string; kind?: string; notes?: string }[]
    viewports?: string[]
    themes?: string[]
    states?: string[]
    locales?: string[]
    includeBehavior?: boolean
  }
  project?: { root?: string; baseUrl?: string }
  protected: string[]
  overrides: string[]
  targetInfo: TargetInfo | null
  rounds: RoundData[]
  firstRound: string
  lastRound: string
  gallery: { slots: GallerySlot[] }
  changelog: ChangelogItem[]
  noise: NoiseInfo | null
  dismissedBlockers: { round?: string; seat?: string; criterion?: string; title?: string; reason?: string; at?: string }[]
  dismissedGateFindings?: { round?: string; id?: string; severity?: string; reason?: string; at?: string }[]
  issues?: IssuesData
  calibration?: CalibrationData
  budget?: BudgetData
  localPatterns?: LocalPatterns
}

/** Open + regressed issues that still need attention. Safe on old reports. */
export function issuesNeedingAttention(data: ReportData | null | undefined): number {
  const s = data?.issues?.summary
  if (!s) return 0
  return (s.open ?? 0) + (s.regressed ?? 0)
}

/** Pick the most useful budget usage percentage for a compact stat. */
export function budgetPrimaryPercent(budget: BudgetData | null | undefined): number | null {
  const p = budget?.percent
  if (!p) return null
  for (const v of [p.calls, p.workerCalls, p.cost]) {
    if (typeof v === "number" && Number.isFinite(v)) return Math.max(0, Math.min(100, v))
  }
  return null
}

const ISSUE_STATUS_KEYS: Record<string, string> = {
  open: "issueOpen",
  resolved: "issueResolved",
  regressed: "issueRegressed",
  dismissed: "issueDismissed",
  "accepted-debt": "issueAcceptedDebt",
  in_fix: "issueInFix",
}

export function issueStatusKey(status: string): string {
  return ISSUE_STATUS_KEYS[status] ?? status
}

export function issueStatusTone(status: string): string {
  if (status === "resolved") return "tone-good"
  if (status === "regressed" || status === "open") return "tone-bad"
  if (status === "in_fix") return "tone-brand"
  return "tone-muted"
}

const ISSUE_TYPE_KEYS: Record<string, string> = {
  blocker: "issueTypeBlocker",
  gap: "issueTypeGap",
  gate: "issueTypeGate",
  pattern: "issueTypePattern",
}

export function issueTypeKey(type: string): string {
  return ISSUE_TYPE_KEYS[type] ?? type
}

/** Round ids that carry pattern proposals, newest first. */
export function roundsWithProposals(data: ReportData): string[] {
  const out: string[] = []
  for (let i = data.rounds.length - 1; i >= 0; i--) {
    const p = data.rounds[i]?.patternProposals
    if (p && Array.isArray(p.proposals) && p.proposals.length) out.push(data.rounds[i].round)
  }
  return out
}

declare global {
  interface Window {
    __OUMARA_REPORT__?: ReportData
  }
}

export const report: ReportData | null = typeof window !== "undefined" && window.__OUMARA_REPORT__ ? window.__OUMARA_REPORT__ : null

export function isQuick(data: ReportData): boolean {
  return data.meta.mode === "quick"
}

export function isSuperQuick(data: ReportData): boolean {
  return data.meta.mode === "quick" && data.meta.quickVariant === "super"
}

export function scorePrecision(data: ReportData = report as ReportData): number {
  return data?.meta?.mode === "quick" ? 2 : 1
}

export function fmt(value: number | null | undefined, digits = scorePrecision()): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—"
  return Number(value).toFixed(digits)
}

export function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length
}

export function roundByNo(data: ReportData, round: string | null | undefined): RoundData | null {
  if (!round) return null
  return data.rounds.find((r) => r.round === round) ?? null
}

export function roundName(round: string, role?: string): string {
  const r = String(round)
  if (r === "00") return t("roundBaseline")
  if (r === "00b") return t("roundRecheck")
  const m = r.match(/^(\d+)(r?)$/)
  if (!m) return role ? `${role} ${r}` : r
  return t(m[2] ? "roundSurvivor" : "roundCandidate", { n: Number(m[1]) })
}

export function roundTick(round: string): string {
  if (round === "00") return t("roundTickBaseline")
  const m = String(round).match(/^(\d+)(r?)$/)
  return m ? `${Number(m[1])}${m[2] ?? ""}` : round
}

export function criterionName(c: Criterion): string {
  return locale.value === "ar" ? c.ar : c.short || c.key
}

export { criterionShortName } from "./i18n"

export function panelName(panel: string | null | undefined): string {
  switch (panel) {
    case "all":
      return t("panelAll")
    case "image":
      return t("panelImage")
    case "skill":
      return t("panelSkill")
    case "dual":
      return t("panelDual")
    default:
      return panel ?? "—"
  }
}

export function panelShort(panel: string): string {
  return panel === "image" ? t("panelImageShort") : panel === "skill" ? t("panelSkillShort") : panel
}

export function kindName(kind: string): string {
  if (kind === "image") return t("kindImage")
  if (kind === "overall") return t("kindOverall")
  return t("kindSkill")
}

export function confidenceName(value: string | undefined): string {
  if (value === "high") return t("confHigh")
  if (value === "low") return t("confLow")
  return t("confMedium")
}

const STATE_AR: Record<string, string> = { default: "افتراضي", loading: "تحميل", empty: "فاضي", error: "خطأ", success: "نجاح", disabled: "معطّل", offline: "أوفلاين", "long-content": "محتوى طويل" }
const STATE_EN: Record<string, string> = { default: "Default", loading: "Loading", empty: "Empty", error: "Error", success: "Success", disabled: "Disabled", offline: "Offline", "long-content": "Long content" }

export function stateName(state: string): string {
  const map = locale.value === "ar" ? STATE_AR : STATE_EN
  return map[state] ?? state
}

const VIEWPORT_AR: Record<string, string> = { mobile: "موبايل", tablet: "تابلت", web: "ويب", desktop: "ديسكتوب" }
const VIEWPORT_EN: Record<string, string> = { mobile: "Mobile", tablet: "Tablet", web: "Web", desktop: "Desktop" }
export function viewportName(v: string): string {
  return (locale.value === "ar" ? VIEWPORT_AR : VIEWPORT_EN)[v] ?? v
}

const THEME_AR: Record<string, string> = { light: "نهاري", dark: "ليلي", auto: "تلقائي" }
const THEME_EN: Record<string, string> = { light: "Light", dark: "Dark", auto: "Auto" }
export function themeName(th: string): string {
  return (locale.value === "ar" ? THEME_AR : THEME_EN)[th] ?? th
}

export function effectivePanel(filterPanel: string, data: ReportData): "all" | "image" | "skill" {
  if (filterPanel !== "all") return filterPanel as "all" | "image" | "skill"
  return data.meta.panel === "dual" ? "all" : (data.meta.panel as "image" | "skill")
}

export function isDual(data: ReportData): boolean {
  return data.meta.panel === "dual"
}

export function roundMetric(round: RoundData, filterPanel: string, data: ReportData): { value: number; min: number; max: number; seats: SeatStat[] } | null {
  const sum = round.summary
  if (!sum || !sum.complete || !sum.seats) return null
  const panel = effectivePanel(filterPanel, data)
  if (panel === "all") {
    const all = sum.seats.map((s) => s.overall)
    return { value: sum.headline ?? mean(all), min: Math.min(...all), max: Math.max(...all), seats: sum.seats }
  }
  const seats = sum.seats.filter((s) => s.kind === panel)
  if (!seats.length || !sum.indicators) return null
  const inds: number[] = []
  for (const c of data.criteria) {
    const ind = sum.indicators[c.key]
    if (ind && ind.panels && ind.panels[panel] !== null && ind.panels[panel] !== undefined) inds.push(ind.panels[panel] as number)
  }
  if (!inds.length) return null
  const overalls = seats.map((s) => s.overall)
  return { value: mean(inds), min: Math.min(...overalls), max: Math.max(...overalls), seats }
}

export function criterionMean(round: RoundData, key: string, filterPanel: string, data: ReportData): number | null {
  const sum = round.summary
  if (!sum || !sum.indicators) return null
  const ind = sum.indicators[key]
  if (!ind) return null
  if (key === "overall_look") return ind.mean
  const panel = effectivePanel(filterPanel, data)
  if (panel === "all") return ind.mean
  return ind.panels && ind.panels[panel] !== null && ind.panels[panel] !== undefined ? (ind.panels[panel] as number) : null
}

export function latestRoundWith<T>(data: ReportData, pick: (r: RoundData) => T | null | undefined): { round: RoundData; value: T } | null {
  const last = roundByNo(data, data.lastRound)
  if (last) {
    const value = pick(last)
    if (value) return { round: last, value }
  }
  for (let i = data.rounds.length - 1; i >= 0; i--) {
    const r = data.rounds[i]
    const value = pick(r)
    if (value) return { round: r, value }
  }
  return null
}

export function scoreClass(score: number): "hi" | "lo" | "" {
  if (score >= 8) return "hi"
  if (score < 5) return "lo"
  return ""
}

export function roundDisplayLabel(round: RoundData): string {
  return roundName(round.round, round.role)
}

export function roundsForChart(data: ReportData): RoundData[] {
  return data.rounds.filter((r) => r.summary && r.summary.complete)
}

export function targetRuleLabel(data: ReportData): string {
  if (data.meta.targetRule === "both-panels" && data.meta.panel === "dual") return t("ruleBoth")
  if (data.meta.panel === "dual") return t("ruleCombinedDual")
  return t("ruleSingle")
}

export function statusKey(data: ReportData): string {
  if (data.meta.runType === "review") return "statusReview"
  if (data.meta.achieved) return "statusAchieved"
  if (data.meta.status === "stopped-budget" || data.meta.status === "stopped") return "statusStopped"
  return "statusNotYet"
}

export function formatDateTime(value: string | null | undefined, locale: string, fallback = "-"): string {
  if (!value) return fallback
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US", { dateStyle: "medium", timeStyle: "short" })
}
