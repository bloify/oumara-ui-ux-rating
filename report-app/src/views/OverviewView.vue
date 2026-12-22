<script setup lang="ts">
import { computed, ref } from "vue"
import { ArrowUp, ArrowDown, Minus, CircleCheck, CircleX, Flag } from "lucide-vue-next"
import PageHeader from "@/components/PageHeader.vue"
import PanelFilter from "@/components/PanelFilter.vue"
import ScoreChart from "@/components/ScoreChart.vue"
import DumbbellChart from "@/components/DumbbellChart.vue"
import JudgeSeatCards from "@/components/JudgeSeatCards.vue"
import TargetChecklist from "@/components/TargetChecklist.vue"
import UISetHeatmap from "@/components/UISetHeatmap.vue"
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
        <span class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold" :class="statusBadge.cls">
          <CircleCheck v-if="statusBadge.cls === 'tone-good'" class="size-3.5" />
          <CircleX v-else-if="statusBadge.cls === 'tone-bad'" class="size-3.5" />
          <Flag v-else class="size-3.5" />
          {{ statusBadge.text }}
        </span>
      </template>
    </PageHeader>

    <!-- Report masthead -->
    <section class="surface animate-rise rounded-xl">
      <div class="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span class="eyebrow">OUMARA UI &amp; UX RATING</span>
            <span aria-hidden="true">·</span>
            <span class="num" dir="ltr">{{ data.meta.slug }}</span>
          </div>
          <h2 class="mt-2.5 text-xl font-bold leading-snug text-foreground sm:text-2xl">{{ data.meta.title }}</h2>
          <p v-if="!compact" class="mt-2.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">{{ data.meta.productBrief }}</p>
          <div class="mt-4 flex flex-wrap gap-1.5">
            <span v-for="chip in chips" :key="chip.key" class="rounded-md px-2 py-0.5 text-[11.5px] font-semibold" :class="chip.tone">{{ chip.text }}</span>
          </div>
        </div>

        <div class="flex flex-row flex-wrap items-end justify-between gap-x-8 gap-y-3 border-t border-border pt-4 lg:flex-col lg:items-end lg:border-s lg:border-t-0 lg:ps-8 lg:pt-0">
          <div class="text-end">
            <div class="flex items-baseline justify-end gap-1.5" dir="ltr">
              <span class="num text-[46px] font-semibold leading-none tracking-tight text-foreground sm:text-[54px]">{{ fmt(lastHeadline) }}</span>
              <span class="num text-sm font-medium text-muted-foreground">/ 10</span>
            </div>
            <p class="mt-2 text-xs text-muted-foreground">{{ t("statLastKept", { round: last ? roundName(last.round, last.role) : "—" }) }}</p>
          </div>
          <div class="flex flex-col items-start gap-1.5 lg:items-end">
            <span v-if="delta !== null" class="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-semibold" :class="delta > 0 ? 'tone-good' : delta < 0 ? 'tone-bad' : 'tone-muted'">
              <ArrowUp v-if="delta > 0" class="size-3.5" />
              <ArrowDown v-else-if="delta < 0" class="size-3.5" />
              <Minus v-else class="size-3.5" />
              <bdi class="num" dir="ltr">{{ delta > 0 ? "+" : "" }}{{ fmt(delta) }}</bdi>
              <span class="font-medium">{{ t("statFromBaseline") }}</span>
            </span>
            <span class="num text-[11px] text-muted-foreground" dir="ltr">{{ prettyGenerated }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Key metrics -->
    <section class="surface mt-4 overflow-hidden rounded-xl">
      <dl class="grid grid-cols-2 gap-px bg-border lg:grid-cols-4">
        <div class="bg-card p-4">
          <dt class="text-[11.5px] font-semibold text-muted-foreground">{{ t("statCurrentScore") }}</dt>
          <dd class="mt-1.5 flex items-baseline gap-1" dir="ltr">
            <span class="num text-2xl font-bold leading-none text-foreground">{{ fmt(lastHeadline) }}</span>
            <span class="num text-xs text-muted-foreground">/ 10</span>
          </dd>
          <p class="mt-1.5 truncate text-[11px] text-muted-foreground">{{ last ? roundName(last.round, last.role) : "—" }}</p>
        </div>
        <div class="bg-card p-4">
          <dt class="text-[11.5px] font-semibold text-muted-foreground">{{ t("statTarget") }}</dt>
          <dd class="mt-1.5 flex items-baseline gap-1" dir="ltr">
            <span class="num text-2xl font-bold leading-none text-foreground">{{ fmt(data.meta.target) }}</span>
            <span class="num text-xs text-muted-foreground">/ 10</span>
          </dd>
          <p class="mt-1.5 truncate text-[11px] text-muted-foreground">{{ t("statTargetFloor", { floor: fmt(data.meta.floor) }) }}</p>
        </div>
        <div class="bg-card p-4">
          <dt class="text-[11.5px] font-semibold text-muted-foreground">{{ t("statNoise") }}</dt>
          <dd class="num mt-1.5 text-2xl font-bold leading-none text-foreground" dir="ltr">{{ kpi.noiseValue }}</dd>
          <p class="mt-1.5 truncate text-[11px] text-muted-foreground">{{ kpi.noiseHint }}</p>
        </div>
        <div class="bg-card p-4">
          <dt class="text-[11.5px] font-semibold text-muted-foreground">{{ t("statRounds") }}</dt>
          <dd class="num mt-1.5 text-2xl font-bold leading-none text-foreground" dir="ltr">{{ kpi.roundsValue }}</dd>
          <p class="mt-1.5 truncate text-[11px] text-muted-foreground">{{ t("statRoundsOf", { max: data.meta.maxRounds }) }}</p>
        </div>
      </dl>
    </section>

    <!-- Report health: issues, budget, calibration -->
    <section v-if="hasHealthStrip" class="surface mt-4 overflow-hidden rounded-xl" :aria-label="t('quickFactsTitle')">
      <dl class="grid gap-px bg-border sm:grid-cols-3">
        <div v-if="data.issues" class="bg-card p-4">
          <dt class="text-[11.5px] font-semibold text-muted-foreground">{{ t("overviewIssueAttention") }}</dt>
          <dd class="num mt-1.5 text-2xl font-bold leading-none" :class="issueAttention ? 'text-[var(--bad)]' : 'text-foreground'" dir="ltr">{{ issueAttention }}</dd>
          <p class="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
            <template v-if="issueAttention">
              {{ data.issues?.summary.open ?? 0 }} {{ t("issueOpen") }} · {{ data.issues?.summary.regressed ?? 0 }} {{ t("issueRegressed") }}
            </template>
            <template v-else>{{ t("overviewIssueNone") }}</template>
          </p>
        </div>
        <div v-if="budgetCard" class="bg-card p-4">
          <dt class="text-[11.5px] font-semibold text-muted-foreground">{{ t("overviewBudgetUsed") }}</dt>
          <dd class="num mt-1.5 text-2xl font-bold leading-none text-foreground" dir="ltr">{{ budgetCard.pct !== null ? `${budgetCard.pct}%` : "—" }}</dd>
          <p class="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
            {{ budgetCard.configured ? t("overviewBudgetOf", { used: budgetCard.used, limit: budgetCard.limit }) : t("overviewBudgetNone") }}
          </p>
          <div v-if="budgetCard.pct !== null" class="mt-2.5 h-1 w-full overflow-hidden rounded-sm bg-muted" role="presentation">
            <div class="h-full bg-primary transition-[width] duration-300" :style="{ width: `${budgetCard.pct}%` }" />
          </div>
        </div>
        <div v-if="data.calibration" class="bg-card p-4">
          <dt class="text-[11.5px] font-semibold text-muted-foreground">{{ t("overviewCalibrationWarnings") }}</dt>
          <dd class="num mt-1.5 text-2xl font-bold leading-none" :class="calibWarnings ? 'text-[var(--warn)]' : 'text-foreground'" dir="ltr">{{ calibWarnings }}</dd>
          <p class="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
            <template v-if="calibWarnings">{{ data.calibration?.rounds?.length ?? 0 }} {{ t("calibRounds") }}</template>
            <template v-else>{{ t("overviewCalibrationNone") }}</template>
          </p>
        </div>
      </dl>
    </section>

    <!-- Score trajectory -->
    <section class="surface mt-4 rounded-xl p-5 sm:p-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="section-title">{{ t("chartTitle") }}</h2>
          <p v-if="!compact" class="section-desc mt-1 max-w-2xl">{{ t("chartDesc") }}</p>
        </div>
        <PanelFilter v-if="dual" v-model:value="panel" />
      </div>
      <div class="mt-4"><ScoreChart :panel="panel" /></div>
    </section>

    <!-- Indicators + judges -->
    <div class="mt-4 grid gap-4" :class="compact ? '' : 'xl:grid-cols-[1.25fr_.75fr]'">
      <section class="surface rounded-xl p-5 sm:p-6">
        <h2 class="section-title">{{ t("dumbbellTitle") }}</h2>
        <p v-if="!compact" class="section-desc mt-1">{{ t("dumbbellSub", { first: first ? roundName(first.round, first.role) : "—", last: last ? roundName(last.round, last.role) : "—" }) }}</p>
        <div class="mt-4"><DumbbellChart :panel="panel" /></div>
      </section>

      <section v-if="!compact" class="surface rounded-xl p-5 sm:p-6">
        <h2 class="section-title">{{ t("judgesTitle") }}</h2>
        <p class="section-desc mt-1">{{ t("judgesSub") }}</p>
        <div class="mt-4"><JudgeSeatCards :panel="panel" /></div>
      </section>
    </div>

    <!-- Target + report facts -->
    <div class="mt-4 grid gap-4" :class="compact ? '' : 'xl:grid-cols-[1.35fr_.65fr]'">
      <section class="surface rounded-xl p-5 sm:p-6">
        <h2 class="section-title">{{ t("targetTitle") }}</h2>
        <p v-if="!compact" class="section-desc mt-1">
          {{ t("targetSub", { target: fmt(data.meta.target), floor: fmt(data.meta.floor), rule: targetRuleLabel(data) }) }}
        </p>
        <div class="mt-4"><TargetChecklist /></div>
      </section>

      <section v-if="!compact" class="surface rounded-xl p-5 sm:p-6">
        <h2 class="section-title">{{ t("quickFactsTitle") }}</h2>
        <div class="mt-4 flex flex-col gap-4">
          <div>
            <p class="text-[11.5px] font-semibold text-muted-foreground">{{ t("firstToLast") }}</p>
            <div class="mt-1.5 flex items-baseline gap-2" dir="ltr">
              <span class="num text-lg font-semibold text-muted-foreground">{{ fmt(firstHeadline) }}</span>
              <span class="text-muted-foreground">→</span>
              <span class="num text-[28px] font-bold leading-none text-foreground">{{ fmt(lastHeadline) }}</span>
              <span v-if="delta !== null" class="num text-xs font-semibold" :class="delta > 0 ? 'text-[var(--good)]' : delta < 0 ? 'text-[var(--bad)]' : 'text-muted-foreground'">
                {{ delta > 0 ? "+" : "" }}{{ fmt(delta) }}
              </span>
            </div>
          </div>
          <div v-if="facts.length" class="flex flex-col border-t border-border pt-2">
            <div v-for="f in facts" :key="f.label" class="flex items-center justify-between gap-3 py-1.5">
              <span class="text-xs text-muted-foreground">{{ f.label }}</span>
              <span class="num text-sm font-bold" :class="f.primary ? 'text-foreground' : 'text-foreground'" dir="ltr">{{ f.value }}</span>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 border-t border-border pt-3 text-xs">
            <template v-if="summaryFacts.hasCandidates">
              <span class="rounded-md px-2 py-0.5 font-semibold tone-good">{{ t("keptRoundsLabel") }}: {{ summaryFacts.kept }}</span>
              <span class="rounded-md px-2 py-0.5 font-semibold tone-bad">{{ t("revertedRoundsLabel") }}: {{ summaryFacts.reverted }}</span>
            </template>
            <span v-else class="text-muted-foreground">{{ t("noRoundsYet") }}</span>
          </div>
          <div class="flex items-center justify-between gap-3 border-t border-border pt-3 text-xs">
            <span class="text-muted-foreground">{{ t("targetRuleTitle") }}</span>
            <span class="font-semibold text-foreground">{{ targetRuleLabel(data) }}</span>
          </div>
        </div>
      </section>
    </div>

    <!-- Quality review summary -->
    <section v-if="qualitySummary && !compact" class="surface mt-4 rounded-xl p-5 sm:p-6">
      <h2 class="section-title">{{ t("overviewQualityTitle") }}</h2>
      <p class="section-desc mt-1">{{ roundName(qualitySummary.round.round, qualitySummary.round.role) }}</p>
      <div class="mt-4">
        <div class="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3">
          <div class="bg-card p-4">
            <p class="text-[11.5px] font-semibold text-muted-foreground">{{ t("overviewQualityCritique") }}</p>
            <p class="num mt-1.5 text-xl font-bold text-foreground" dir="ltr">{{ qualitySummary.gate.critique.score }}<span class="text-xs font-medium text-muted-foreground"> / {{ qualitySummary.gate.critique.maxScore }}</span></p>
          </div>
          <div class="bg-card p-4">
            <p class="text-[11.5px] font-semibold text-muted-foreground">{{ t("overviewQualityAudit") }}</p>
            <p class="num mt-1.5 text-xl font-bold text-foreground" dir="ltr">{{ qualitySummary.gate.audit.score }}<span class="text-xs font-medium text-muted-foreground"> / {{ qualitySummary.gate.audit.maxScore }}</span></p>
          </div>
          <div class="bg-card p-4">
            <p class="text-[11.5px] font-semibold text-muted-foreground">{{ t("overviewQualityGate") }}</p>
            <p class="mt-2">
              <span class="inline-flex items-center rounded-md px-2 py-0.5 text-[11.5px] font-semibold" :class="qualitySummary.open ? 'tone-bad' : 'tone-good'">
                {{ qualitySummary.open ? t("qualityGateOpen", { n: qualitySummary.open }) : t("overviewQualityClear") }}
              </span>
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- Seat × indicator heatmap -->
    <section v-if="!compact" class="surface mt-4 rounded-xl p-5 sm:p-6">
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
        <div v-else class="rounded-lg border border-border p-7 text-center text-sm text-muted-foreground">{{ t("heatmapEmpty") }}</div>
    </section>

    <!-- Quick mode: average per independent skill -->
    <section v-if="quickSkillStats.length && !compact" class="surface mt-4 rounded-xl p-5 sm:p-6">
      <h2 class="section-title">{{ t("quickSkillAverageTitle") }}</h2>
      <p class="section-desc mt-1">
        {{ t("quickSkillAverageSub", { round: roundName(last?.round ?? "", last?.role) }) }}
      </p>
      <div class="mt-4">
        <div class="flex flex-wrap gap-2">
          <span v-for="s in quickSkillStats" :key="s.skill" class="inline-flex items-center gap-2 rounded-md border border-border bg-muted px-2.5 py-1.5 text-xs">
            <span class="font-mono font-semibold text-foreground" dir="ltr">{{ s.skill }}</span>
            <span class="num rounded px-1.5 py-0.5 font-bold" :class="s.avg >= 8 ? 'tone-good' : s.avg < 6 ? 'tone-bad' : 'tone-brand'">{{ fmt(s.avg) }}</span>
            <span class="num text-muted-foreground" dir="ltr">×{{ s.count }}</span>
          </span>
        </div>
      </div>
    </section>
  </div>
</template>
