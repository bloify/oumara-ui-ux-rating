<script setup lang="ts">
import { computed, ref } from "vue"
import { Activity, ArrowUpRight, ArrowDownRight, Minus, Target, Gauge, Layers, Trophy, CircleCheck, CircleX, Flag, Grid3X3, ListChecks, Wallet, ShieldAlert } from "lucide-vue-next"
import PageHeader from "@/components/PageHeader.vue"
import PanelFilter from "@/components/PanelFilter.vue"
import ScoreChart from "@/components/ScoreChart.vue"
import DumbbellChart from "@/components/DumbbellChart.vue"
import JudgeSeatCards from "@/components/JudgeSeatCards.vue"
import TargetChecklist from "@/components/TargetChecklist.vue"
import UISetStat from "@/components/UISetStat.vue"
import UISetHeatmap from "@/components/UISetHeatmap.vue"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useI18n } from "@/lib/i18n"
import { compact } from "@/lib/viewMode"
import {
  report,
  fmt,
  roundByNo,
  roundName,
  roundMetric,
  isDual,
  panelName,
  criterionName,
  criterionShortName,
  statusKey,
  targetRuleLabel,
  latestRoundWith,
  roundsForChart,
  activeGateBlockers,
  issuesNeedingAttention,
  budgetPrimaryPercent,
} from "@/lib/report"

const { t, locale, dir } = useI18n()
const data = report!

const panel = ref<"all" | "image" | "skill">("all")
const dual = isDual(data)

const first = computed(() => roundByNo(data, data.firstRound))
const last = computed(() => roundByNo(data, data.lastRound) || first.value)
const lastHeadline = computed(() => last.value?.headline ?? null)
const firstHeadline = computed(() => first.value?.headline ?? null)
const delta = computed(() => {
  if (lastHeadline.value === null || firstHeadline.value === null) return null
  return Math.round((lastHeadline.value - firstHeadline.value) * 10) / 10
})

const chips = computed(() => {
  const m = data.meta
  const out: { key: string; text: string; tone: string }[] = []
  const superQuick = m.mode === "quick" && m.quickVariant === "super"
  const modeText = superQuick ? t("modeSuperQuickChip") : m.mode === "quick" ? t("modeQuickChip") : t("modeDeepChip")
  out.push({
    key: "mode",
    text: last.value ? `${modeText} · ${roundName(last.value.round, last.value.role)}` : modeText,
    tone: "tone-brand",
  })
  out.push({ key: "panel", text: panelName(m.panel), tone: "tone-muted" })
  out.push({ key: "target", text: `${t("statTarget")} ${fmt(m.target)} / 10`, tone: "tone-muted" })
  if (m.noise !== null && m.noise !== undefined) out.push({ key: "noise", text: `${t("statNoise")} ±${fmt(m.noise)}`, tone: "tone-muted" })
  return out
})

const statusBadge = computed(() => {
  const k = statusKey(data)
  const achieved = data.meta.runType !== "review" && data.meta.achieved
  const stopped = data.meta.status === "stopped-budget" || data.meta.status === "stopped"
  return { text: t(k), cls: achieved ? "tone-good" : stopped ? "tone-bad" : data.meta.runType === "review" ? "tone-brand" : "tone-warn" }
})

// KPI values (UISet stats)
const kpi = computed(() => {
  const m = data.meta
  const d = delta.value
  const direction = d === null || d === 0 ? undefined : d > 0 ? "up" : "down"
  const deltaText = d !== null && d !== 0 ? fmt(Math.abs(d)) : undefined
  return {
    direction: direction as "up" | "down" | undefined,
    deltaText,
    noiseValue: m.noise !== null && m.noise !== undefined ? `±${fmt(m.noise)}` : "—",
    noiseHint: data.noise ? t("statNoiseHint", { maxDelta: fmt(data.noise.maxDelta) }) : t("statNoNoise"),
    roundsValue: `${m.roundsUsed}/${m.maxRounds}`,
    targetValue: `\u2066${fmt(m.target)} / 10\u2069`,
  }
})

// Heatmap (last complete round, honors panel filter).
// Quick mode renders indicators × independent skills so every skill's result is visible.
const heatmap = computed(() => {
  const found = latestRoundWith(data, (r) => (r.summary && r.summary.complete && r.summary.seats ? r : null))
  if (!found) return null
  const round = found.value
  const seatsAll = round.summary.seats ?? []
  // Mirror criterion order in RTL so the first criterion sits on the right, matching the rest of the page.
  const ordered = dir.value === "rtl" ? [...data.criteria].reverse() : data.criteria
  if (data.meta.mode === "quick" && data.meta.quickVariant !== "super") {
    const rows = ordered.map((c) => criterionShortName(c))
    const skillSeats = seatsAll.filter((s) => s.kind === "skill")
    const imageSeats = seatsAll.filter((s) => s.kind === "image")
    const showImage = panel.value === "image" || (panel.value === "all" && data.meta.panel === "image")
    let columns: string[] = []
    if (!showImage) {
      for (const c of ordered) {
        for (const st of skillSeats) {
          const d = round.details?.[st.id]?.scores?.[c.key]
          for (const sk of d?.bySkill || []) if (!columns.includes(sk.skill)) columns.push(sk.skill)
        }
      }
    }
    if (!columns.length) {
      const col = t("quickHeatmapImageCol")
      const cells = ordered.map((c) => {
        const st = imageSeats.find((x) => (x.owns || []).includes(c.key))
        return { r: criterionShortName(c), c: col, v: st && st.criteria && st.criteria[c.key] !== undefined ? st.criteria[c.key] : null }
      })
      return { round, rows, columns: [col], cells }
    }
    const cells = []
    for (const c of ordered) {
      const r = criterionShortName(c)
      for (const sk of columns) {
        const vals: number[] = []
        for (const st of skillSeats) {
          const d = round.details?.[st.id]?.scores?.[c.key]
          const hit = d?.bySkill?.find((x) => x.skill === sk)
          if (hit) vals.push(hit.score)
        }
        cells.push({ r, c: sk, v: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null })
      }
    }
    return { round, rows, columns, cells }
  }
  const seats = seatsAll.filter((s) => panel.value === "all" || s.kind === panel.value)
  const columns = ordered.map((c) => criterionShortName(c))
  const rows = seats.map((s) => s.label)
  const cells = seats.flatMap((s) =>
    ordered.map((c, idx) => ({
      r: s.label,
      c: columns[idx],
      v: s.criteria && s.criteria[c.key] !== undefined ? s.criteria[c.key] : null,
    })),
  )
  return { round, rows, columns, cells }
})

// Quick mode: average score per independent skill across the latest complete round.
const quickSkillStats = computed(() => {
  if (data.meta.mode !== "quick" || data.meta.quickVariant === "super") return []
  const found = latestRoundWith(data, (r) => (r.summary && r.summary.complete && r.summary.seats ? r : null))
  if (!found) return []
  const round = found.value
  const map = new Map<string, { skill: string; sum: number; count: number }>()
  for (const seat of round.summary.seats ?? []) {
    if (seat.kind !== "skill") continue
    for (const key of Object.keys(seat.criteria || {})) {
      const d = round.details?.[seat.id]?.scores?.[key]
      for (const sk of d?.bySkill || []) {
        const cur = map.get(sk.skill) || { skill: sk.skill, sum: 0, count: 0 }
        cur.sum += sk.score
        cur.count += 1
        map.set(sk.skill, cur)
      }
    }
  }
  return [...map.values()]
    .map((x) => ({ skill: x.skill, avg: x.sum / x.count, count: x.count }))
    .sort((a, b) => b.avg - a.avg || a.skill.localeCompare(b.skill))
})

// Neutral quality-review summary from the shared gate of the latest kept/latest gated round.
const qualitySummary = computed(() => {
  const gated = data.rounds.filter((r) => r.gate)
  if (!gated.length) return null
  const r = gated.find((x) => x.round === data.lastRound) ?? gated[gated.length - 1]
  const open = activeGateBlockers(data, r.round, r.gate)
  return { round: r, gate: r.gate!, open: open.length }
})

const summaryFacts = computed(() => {
  const cl = data.changelog ?? []
  return {
    kept: cl.filter((c) => c.outcome === "keep").length,
    reverted: cl.filter((c) => c.outcome === "revert").length,
    hasCandidates: cl.length > 0,
  }
})

// Optional v4.0 health strip — every value guards for missing data.
const issueAttention = computed(() => issuesNeedingAttention(data))
const calibWarnings = computed(() => data.calibration?.warnings?.length ?? 0)
const hasHealthStrip = computed(() => Boolean(data.issues || data.budget || data.calibration))

const budgetCard = computed(() => {
  const b = data.budget
  if (!b) return null
  const cur = b.currency ?? ""
  const costUsed = typeof b.used?.cost === "number" ? b.used.cost : null
  const costLimit = typeof b.limits?.maxCost === "number" ? b.limits.maxCost : null
  // Keep the percentage and the caption on the same metric: cost when a cost cap exists (and
  // cost data is present), otherwise judge calls.
  const money = Boolean(cur && costLimit !== null && costUsed !== null)
  const fallbackPct = budgetPrimaryPercent(b)
  const rawPct = money ? (b.percent?.cost ?? fallbackPct) : (b.percent?.calls ?? b.percent?.workerCalls ?? fallbackPct)
  const pct = typeof rawPct === "number" && Number.isFinite(rawPct) ? Math.round(Math.max(0, Math.min(100, rawPct)) * 10) / 10 : null
  const fmtMoney = (n: number) => String(Math.round(n * 10000) / 10000)
  const used = money ? `${cur} ${fmtMoney(costUsed as number)}` : String(b.used?.calls ?? 0)
  const limit = money && costLimit !== null ? `${cur} ${fmtMoney(costLimit)}` : b.limits?.maxCalls != null ? String(b.limits.maxCalls) : "—"
  const tone = b.status === "exhausted" ? "tone-bad" : b.status === "warning" ? "tone-warn" : b.configured ? "tone-good" : "tone-muted"
  return { pct, used, limit, tone, configured: b.configured, exhausted: b.exhausted === true }
})

const facts = computed(() => {
  const out: { label: string; value: string; primary?: boolean }[] = []
  const f = first.value
  const l = last.value
  for (const p of ["image", "skill"] as const) {
    const cur = l?.summary?.panels?.[p]
    const prev = f?.summary?.panels?.[p]
    if (!cur) continue
    out.push({
      label: panelName(p),
      value: prev ? `${fmt(prev.mean)} → ${fmt(cur.mean)}` : fmt(cur.mean),
      primary: p === "image",
    })
  }
  return out
})

const chartRounds = computed(() => roundsForChart(data).map((r) => r.round))
const dateLocale = computed(() => (locale.value === "ar" ? "ar-EG" : "en-US"))
const prettyGenerated = computed(() => {
  const d = new Date(data.generatedAt)
  return Number.isNaN(d.getTime()) ? data.generatedAt : d.toLocaleString(dateLocale.value, { dateStyle: "medium", timeStyle: "short" })
})
</script>

<template>
  <div class="animate-fade">
    <PageHeader :title="t('overviewTitle')" :subtitle="t('overviewSubtitle')" :eyebrow="t('appTag')">
      <template #actions>
        <span class="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold" :class="statusBadge.cls">
          <CircleCheck v-if="statusBadge.cls === 'tone-good'" class="size-3.5" />
          <CircleX v-else-if="statusBadge.cls === 'tone-bad'" class="size-3.5" />
          <Flag v-else class="size-3.5" />
          {{ statusBadge.text }}
        </span>
      </template>
    </PageHeader>

    <!-- Hero -->
    <section class="surface animate-rise relative overflow-hidden rounded-3xl" :class="compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'">
      <div v-if="!compact" class="pointer-events-none absolute -top-28 end-[-40px] size-72 rounded-full bg-primary/15 blur-3xl" />
      <div class="relative flex flex-wrap items-start justify-between gap-7">
        <div class="min-w-0 max-w-3xl">
          <div class="flex flex-wrap items-center gap-2 text-xs font-bold text-muted-foreground">
            <Trophy class="size-3.5 text-primary" />
            <span class="uppercase tracking-[0.16em]">OUMARA UI &amp; UX RATING</span>
            <span class="opacity-50">·</span>
            <span class="num" dir="ltr">{{ data.meta.slug }}</span>
          </div>
          <h2 class="mt-3 font-extrabold leading-tight tracking-tight" :class="compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-[32px]'">{{ data.meta.title }}</h2>
          <p v-if="!compact" class="mt-3 text-sm leading-relaxed text-muted-foreground">{{ data.meta.productBrief }}</p>
          <div class="mt-5 flex flex-wrap gap-2">
            <span v-for="chip in chips" :key="chip.key" class="rounded-full px-2.5 py-1 text-xs font-semibold" :class="chip.tone">{{ chip.text }}</span>
          </div>
        </div>

        <div class="flex shrink-0 flex-col items-end gap-2">
          <div class="flex items-baseline gap-2" dir="ltr">
            <span class="num text-gradient-brand text-[64px] font-extrabold leading-none">{{ fmt(lastHeadline) }}</span>
            <span class="num text-sm font-semibold text-muted-foreground">/ 10</span>
          </div>
          <span class="text-xs text-muted-foreground">{{ t("statLastKept", { round: last ? roundName(last.round, last.role) : "—" }) }}</span>
          <span v-if="delta !== null" class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold" :class="delta > 0 ? 'tone-good' : delta < 0 ? 'tone-bad' : 'tone-muted'">
            <ArrowUpRight v-if="delta > 0" class="size-3.5" />
            <ArrowDownRight v-else-if="delta < 0" class="size-3.5" />
            <Minus v-else class="size-3.5" />
            <bdi class="num" dir="ltr">{{ delta > 0 ? "+" : "" }}{{ fmt(delta) }}</bdi>
            <span class="font-medium">{{ t("statFromBaseline") }}</span>
          </span>
          <span class="num text-xs text-muted-foreground" dir="ltr">{{ prettyGenerated }}</span>
        </div>
      </div>
    </section>

    <!-- KPI row (UISet stats) -->
    <section class="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <UISetStat :label="t('statCurrentScore')" :value="fmt(lastHeadline)" :change="kpi.deltaText" :direction="kpi.direction" :period="t('statFromBaseline')" :trend="chartRounds.length > 1 ? [] : undefined" />
      <UISetStat :label="t('statTarget')" :value="kpi.targetValue" :description="t('statTargetFloor', { floor: fmt(data.meta.floor) })" />
      <UISetStat :label="t('statNoise')" :value="kpi.noiseValue" :description="kpi.noiseHint" />
      <UISetStat :label="t('statRounds')" :value="kpi.roundsValue" :description="t('statRoundsOf', { max: data.meta.maxRounds })" />
    </section>

    <!-- Optional health strip: issues needing attention, budget, calibration warnings -->
    <section v-if="hasHealthStrip" class="mt-4 grid gap-3 sm:grid-cols-3" :aria-label="t('quickFactsTitle')">
      <div v-if="data.issues" class="surface animate-rise rounded-2xl border-0 ring-0 p-4">
        <div class="flex items-center gap-2 text-xs font-bold text-muted-foreground">
          <ListChecks class="size-4 text-primary" />
          <span>{{ t("overviewIssueAttention") }}</span>
        </div>
        <p class="num mt-1.5 text-3xl font-extrabold" :class="issueAttention ? 'text-[var(--bad)]' : 'text-[var(--good)]'" dir="ltr">{{ issueAttention }}</p>
        <p class="mt-1 text-xs leading-relaxed text-muted-foreground">
          <template v-if="issueAttention">
            {{ data.issues?.summary.open ?? 0 }} {{ t("issueOpen") }} · {{ data.issues?.summary.regressed ?? 0 }} {{ t("issueRegressed") }}
          </template>
          <template v-else>{{ t("overviewIssueNone") }}</template>
        </p>
      </div>

      <div v-if="budgetCard" class="surface animate-rise rounded-2xl border-0 ring-0 p-4">
        <div class="flex items-center gap-2 text-xs font-bold text-muted-foreground">
          <Wallet class="size-4 text-primary" />
          <span>{{ t("overviewBudgetUsed") }}</span>
        </div>
        <p class="num mt-1.5 text-3xl font-extrabold text-foreground" dir="ltr">{{ budgetCard.pct !== null ? `${budgetCard.pct}%` : "—" }}</p>
        <p class="mt-1 text-xs leading-relaxed text-muted-foreground">
          {{ budgetCard.configured ? t("overviewBudgetOf", { used: budgetCard.used, limit: budgetCard.limit }) : t("overviewBudgetNone") }}
        </p>
        <div v-if="!compact && budgetCard.pct !== null" class="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-muted" :class="budgetCard.tone" role="presentation">
          <div class="h-full rounded-full bg-primary transition-[width] duration-300" :style="{ width: `${budgetCard.pct}%` }" />
        </div>
      </div>

      <div v-if="data.calibration" class="surface animate-rise rounded-2xl border-0 ring-0 p-4">
        <div class="flex items-center gap-2 text-xs font-bold text-muted-foreground">
          <ShieldAlert class="size-4 text-primary" />
          <span>{{ t("overviewCalibrationWarnings") }}</span>
        </div>
        <p class="num mt-1.5 text-3xl font-extrabold" :class="calibWarnings ? 'text-[var(--warn)]' : 'text-[var(--good)]'" dir="ltr">{{ calibWarnings }}</p>
        <p class="mt-1 text-xs leading-relaxed text-muted-foreground">
          <template v-if="calibWarnings">{{ data.calibration?.rounds?.length ?? 0 }} {{ t("calibRounds") }}</template>
          <template v-else>{{ t("overviewCalibrationNone") }}</template>
        </p>
      </div>
    </section>

    <!-- Score chart -->
    <Card class="surface mt-4 rounded-2xl border-0 ring-0">
      <CardHeader class="flex flex-wrap items-start justify-between gap-3 pb-2">
        <div>
          <CardTitle class="text-base font-extrabold">{{ t("chartTitle") }}</CardTitle>
          <CardDescription v-if="!compact" class="mt-1 max-w-3xl text-xs leading-relaxed">{{ t("chartDesc") }}</CardDescription>
        </div>
        <PanelFilter v-if="dual" v-model:value="panel" />
      </CardHeader>
      <CardContent class="pt-2">
        <ScoreChart :panel="panel" />
      </CardContent>
    </Card>

    <!-- Dumbbell + judge cards -->
    <div class="mt-4 grid gap-4" :class="compact ? '' : 'xl:grid-cols-2'">
      <Card class="surface rounded-2xl border-0 ring-0">
        <CardHeader class="pb-2">
          <CardTitle class="flex items-center gap-2 text-base font-extrabold">
            <Gauge class="size-4.5 text-primary" />
            {{ t("dumbbellTitle") }}
          </CardTitle>
          <CardDescription v-if="!compact" class="text-xs">{{ t("dumbbellSub", { first: first ? roundName(first.round, first.role) : "—", last: last ? roundName(last.round, last.role) : "—" }) }}</CardDescription>
        </CardHeader>
        <CardContent><DumbbellChart :panel="panel" /></CardContent>
      </Card>

      <Card v-if="!compact" class="surface rounded-2xl border-0 ring-0">
        <CardHeader class="pb-2">
          <CardTitle class="flex items-center gap-2 text-base font-extrabold">
            <Layers class="size-4.5 text-primary" />
            {{ t("judgesTitle") }}
          </CardTitle>
          <CardDescription class="text-xs">{{ t("judgesSub") }}</CardDescription>
        </CardHeader>
        <CardContent><JudgeSeatCards :panel="panel" /></CardContent>
      </Card>
    </div>

    <!-- Target + quick facts -->
    <div class="mt-4 grid gap-4" :class="compact ? '' : 'xl:grid-cols-[1.3fr_.7fr]'">
      <Card class="surface rounded-2xl border-0 ring-0">
        <CardHeader class="pb-3">
          <CardTitle class="flex items-center gap-2 text-base font-extrabold">
            <Target class="size-4.5 text-primary" />
            {{ t("targetTitle") }}
          </CardTitle>
          <CardDescription v-if="!compact" class="text-xs">
            {{ t("targetSub", { target: fmt(data.meta.target), floor: fmt(data.meta.floor), rule: targetRuleLabel(data) }) }}
          </CardDescription>
        </CardHeader>
        <CardContent><TargetChecklist /></CardContent>
      </Card>

      <Card v-if="!compact" class="surface rounded-2xl border-0 ring-0">
        <CardHeader class="pb-3">
          <CardTitle class="flex items-center gap-2 text-base font-extrabold">
            <Activity class="size-4.5 text-primary" />
            {{ t("quickFactsTitle") }}
          </CardTitle>
        </CardHeader>
        <CardContent class="flex flex-col gap-5">
          <div>
            <p class="text-xs font-semibold text-muted-foreground">{{ t("firstToLast") }}</p>
            <div class="mt-1.5 flex items-baseline gap-2" dir="ltr">
              <span class="num text-xl font-bold text-muted-foreground">{{ fmt(firstHeadline) }}</span>
              <span class="text-muted-foreground/40">→</span>
              <span class="num text-[32px] font-extrabold leading-none text-primary">{{ fmt(lastHeadline) }}</span>
              <span v-if="delta !== null" class="num text-xs font-bold" :class="delta > 0 ? 'text-[var(--good)]' : delta < 0 ? 'text-[var(--bad)]' : 'text-muted-foreground'">
                {{ delta > 0 ? "+" : "" }}{{ fmt(delta) }}
              </span>
            </div>
          </div>
          <div v-if="facts.length" class="flex flex-col gap-3 border-t border-dashed border-border/70 pt-4">
            <div v-for="f in facts" :key="f.label" class="flex items-center justify-between gap-3">
              <span class="text-xs text-muted-foreground">{{ f.label }}</span>
              <span class="num text-base font-extrabold" :class="f.primary ? 'text-primary' : 'text-foreground'" dir="ltr">{{ f.value }}</span>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2 border-t border-dashed border-border/70 pt-4 text-xs">
            <template v-if="summaryFacts.hasCandidates">
              <span class="rounded-full px-2.5 py-1 font-bold tone-good">{{ t("keptRoundsLabel") }}: {{ summaryFacts.kept }}</span>
              <span class="rounded-full px-2.5 py-1 font-bold tone-bad">{{ t("revertedRoundsLabel") }}: {{ summaryFacts.reverted }}</span>
            </template>
            <span v-else class="text-muted-foreground">{{ t("noRoundsYet") }}</span>
          </div>
          <div class="flex items-center justify-between gap-3 border-t border-dashed border-border/70 pt-4 text-xs">
            <span class="text-muted-foreground">{{ t("targetRuleTitle") }}</span>
            <span class="font-bold text-foreground">{{ targetRuleLabel(data) }}</span>
          </div>
        </CardContent>
      </Card>
    </div>

    <!-- Neutral quality review summary -->
    <Card v-if="qualitySummary && !compact" class="surface mt-4 rounded-2xl border-0 ring-0">
      <CardHeader class="pb-3">
        <CardTitle class="text-base font-extrabold">{{ t("overviewQualityTitle") }}</CardTitle>
        <CardDescription class="text-xs">{{ roundName(qualitySummary.round.round, qualitySummary.round.role) }}</CardDescription>
      </CardHeader>
      <CardContent class="grid gap-3 sm:grid-cols-3">
        <div class="rounded-xl border border-border/70 bg-muted/20 p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ t("overviewQualityCritique") }}</p>
          <p class="num mt-1 text-2xl font-extrabold text-foreground" dir="ltr">{{ qualitySummary.gate.critique.score }}<span class="text-sm font-bold text-muted-foreground"> / {{ qualitySummary.gate.critique.maxScore }}</span></p>
        </div>
        <div class="rounded-xl border border-border/70 bg-muted/20 p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ t("overviewQualityAudit") }}</p>
          <p class="num mt-1 text-2xl font-extrabold text-foreground" dir="ltr">{{ qualitySummary.gate.audit.score }}<span class="text-sm font-bold text-muted-foreground"> / {{ qualitySummary.gate.audit.maxScore }}</span></p>
        </div>
        <div class="rounded-xl border border-border/70 bg-muted/20 p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ t("overviewQualityGate") }}</p>
          <p class="mt-2">
            <span class="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold" :class="qualitySummary.open ? 'tone-bad' : 'tone-good'">
              {{ qualitySummary.open ? t("qualityGateOpen", { n: qualitySummary.open }) : t("overviewQualityClear") }}
            </span>
          </p>
        </div>
      </CardContent>
    </Card>

    <!-- UISet heatmap -->
    <Card v-if="!compact" class="surface mt-4 rounded-2xl border-0 ring-0">
      <CardContent class="pt-5">
        <UISetHeatmap
          v-if="heatmap"
          :rows="heatmap.rows"
          :columns="heatmap.columns"
          :cells="heatmap.cells"
          :label="data.meta.mode === 'quick' && data.meta.quickVariant !== 'super' ? t('quickHeatmapTitle') : t('heatmapTitle')"
          :description="data.meta.mode === 'quick' && data.meta.quickVariant !== 'super' ? t('quickHeatmapSub', { round: roundName(heatmap.round.round, heatmap.round.role) }) : t('heatmapSub', { round: roundName(heatmap.round.round, heatmap.round.role) })"
          :measure="t('heatmapMeasure')"
          :format="(n: number) => fmt(n)"
        />
        <div v-else class="rounded-xl border border-dashed border-border p-7 text-center text-sm text-muted-foreground">{{ t("heatmapEmpty") }}</div>
      </CardContent>
    </Card>

    <!-- Quick mode: average per independent skill -->
    <Card v-if="quickSkillStats.length && !compact" class="surface mt-4 rounded-2xl border-0 ring-0">
      <CardHeader class="pb-3">
        <CardTitle class="text-base font-extrabold">{{ t("quickSkillAverageTitle") }}</CardTitle>
        <CardDescription class="text-xs">
          {{ t("quickSkillAverageSub", { round: roundName(last?.round ?? "", last?.role) }) }}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div class="flex flex-wrap gap-2">
          <span
            v-for="s in quickSkillStats"
            :key="s.skill"
            class="inline-flex items-center gap-2 rounded-xl border border-border bg-muted/25 px-3 py-2 text-xs"
          >
            <span class="font-mono font-bold text-foreground" dir="ltr">{{ s.skill }}</span>
            <span class="num rounded-lg px-1.5 py-0.5 font-extrabold" :class="s.avg >= 8 ? 'tone-good' : s.avg < 6 ? 'tone-bad' : 'tone-brand'">{{ fmt(s.avg) }}</span>
            <span class="num text-muted-foreground" dir="ltr">×{{ s.count }}</span>
          </span>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
