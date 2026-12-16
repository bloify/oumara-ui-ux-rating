<script setup lang="ts">
import { computed, ref } from "vue"
import { Activity, ArrowUpRight, ArrowDownRight, Minus, Target, Gauge, Layers, Trophy, CircleCheck, CircleX, Flag, Grid3X3 } from "lucide-vue-next"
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
  out.push({ key: "mode", text: m.runType === "climb" ? t("climbLabel") : t("reviewLabel"), tone: "tone-muted" })
  out.push({ key: "panel", text: panelName(m.panel), tone: "tone-brand" })
  out.push({ key: "target", text: `${t("statTarget")} ${fmt(m.target)} / 10`, tone: "tone-muted" })
  if (last.value) out.push({ key: "last", text: roundName(last.value.round, last.value.role), tone: "tone-muted" })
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

// Heatmap (last complete round, honors panel filter)
const heatmap = computed(() => {
  const found = latestRoundWith(data, (r) => (r.summary && r.summary.complete && r.summary.seats ? r : null))
  if (!found) return null
  const round = found.value
  const seats = (round.summary.seats ?? []).filter((s) => panel.value === "all" || s.kind === panel.value)
  // Mirror column order in RTL so the first criterion sits on the right, matching the rest of the page.
  const ordered = dir.value === "rtl" ? [...data.criteria].reverse() : data.criteria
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

const summaryFacts = computed(() => {
  const cl = data.changelog ?? []
  return {
    kept: cl.filter((c) => c.outcome === "keep").length,
    reverted: cl.filter((c) => c.outcome === "revert").length,
    hasCandidates: cl.length > 0,
  }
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
        <span class="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11.5px] font-bold" :class="statusBadge.cls">
          <CircleCheck v-if="statusBadge.cls === 'tone-good'" class="size-3.5" />
          <CircleX v-else-if="statusBadge.cls === 'tone-bad'" class="size-3.5" />
          <Flag v-else class="size-3.5" />
          {{ statusBadge.text }}
        </span>
      </template>
    </PageHeader>

    <!-- Hero -->
    <section class="surface animate-rise relative overflow-hidden rounded-3xl p-6 sm:p-8">
      <div class="pointer-events-none absolute -top-28 end-[-40px] size-72 rounded-full bg-primary/15 blur-3xl" />
      <div class="relative flex flex-wrap items-start justify-between gap-7">
        <div class="min-w-0 max-w-3xl">
          <div class="flex flex-wrap items-center gap-2 text-[11px] font-bold text-muted-foreground">
            <Trophy class="size-3.5 text-primary" />
            <span class="uppercase tracking-[0.16em]">OUMARA UI &amp; UX RATING</span>
            <span class="opacity-50">·</span>
            <span class="num" dir="ltr">{{ data.meta.slug }}</span>
          </div>
          <h1 class="mt-3 text-2xl font-extrabold leading-tight tracking-tight sm:text-[34px]">{{ data.meta.title }}</h1>
          <p class="mt-3 text-[13.5px] leading-relaxed text-muted-foreground">{{ data.meta.productBrief }}</p>
          <div class="mt-5 flex flex-wrap gap-2">
            <span v-for="chip in chips" :key="chip.key" class="rounded-full px-2.5 py-1 text-[11.5px] font-semibold" :class="chip.tone">{{ chip.text }}</span>
          </div>
        </div>

        <div class="flex shrink-0 flex-col items-end gap-2">
          <div class="flex items-baseline gap-2" dir="ltr">
            <span class="num text-gradient-brand text-[64px] font-extrabold leading-none">{{ fmt(lastHeadline) }}</span>
            <span class="num text-sm font-semibold text-muted-foreground">/ 10</span>
          </div>
          <span class="text-[11.5px] text-muted-foreground">{{ t("statLastKept", { round: last ? roundName(last.round, last.role) : "—" }) }}</span>
          <span v-if="delta !== null" class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-bold" :class="delta > 0 ? 'tone-good' : delta < 0 ? 'tone-bad' : 'tone-muted'">
            <ArrowUpRight v-if="delta > 0" class="size-3.5" />
            <ArrowDownRight v-else-if="delta < 0" class="size-3.5" />
            <Minus v-else class="size-3.5" />
            <bdi class="num" dir="ltr">{{ delta > 0 ? "+" : "" }}{{ fmt(delta) }}</bdi>
            <span class="font-medium opacity-80">{{ t("statFromBaseline") }}</span>
          </span>
          <span class="num text-[10.5px] text-muted-foreground/80" dir="ltr">{{ prettyGenerated }}</span>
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

    <!-- Score chart -->
    <Card class="surface mt-4 rounded-2xl border-0 ring-0">
      <CardHeader class="flex flex-wrap items-start justify-between gap-3 pb-2">
        <div>
          <CardTitle class="text-[17px] font-extrabold">{{ t("chartTitle") }}</CardTitle>
          <CardDescription class="mt-1 max-w-3xl text-[12px] leading-relaxed">{{ t("chartDesc") }}</CardDescription>
        </div>
        <PanelFilter v-if="dual" v-model:value="panel" />
      </CardHeader>
      <CardContent class="pt-2">
        <ScoreChart :panel="panel" />
      </CardContent>
    </Card>

    <!-- Dumbbell + judge cards -->
    <div class="mt-4 grid gap-4 xl:grid-cols-2">
      <Card class="surface rounded-2xl border-0 ring-0">
        <CardHeader class="pb-2">
          <CardTitle class="flex items-center gap-2 text-[16px] font-extrabold">
            <Gauge class="size-4.5 text-primary" />
            {{ t("dumbbellTitle") }}
          </CardTitle>
          <CardDescription class="text-[12px]">{{ t("dumbbellSub", { first: first ? roundName(first.round, first.role) : "—", last: last ? roundName(last.round, last.role) : "—" }) }}</CardDescription>
        </CardHeader>
        <CardContent><DumbbellChart :panel="panel" /></CardContent>
      </Card>

      <Card class="surface rounded-2xl border-0 ring-0">
        <CardHeader class="pb-2">
          <CardTitle class="flex items-center gap-2 text-[16px] font-extrabold">
            <Layers class="size-4.5 text-primary" />
            {{ t("judgesTitle") }}
          </CardTitle>
          <CardDescription class="text-[12px]">{{ t("judgesSub") }}</CardDescription>
        </CardHeader>
        <CardContent><JudgeSeatCards :panel="panel" /></CardContent>
      </Card>
    </div>

    <!-- Target + quick facts -->
    <div class="mt-4 grid gap-4 xl:grid-cols-[1.3fr_.7fr]">
      <Card class="surface rounded-2xl border-0 ring-0">
        <CardHeader class="pb-3">
          <CardTitle class="flex items-center gap-2 text-[16px] font-extrabold">
            <Target class="size-4.5 text-primary" />
            {{ t("targetTitle") }}
          </CardTitle>
          <CardDescription class="text-[12px]">
            {{ t("targetSub", { target: fmt(data.meta.target), floor: fmt(data.meta.floor), rule: targetRuleLabel(data) }) }}
          </CardDescription>
        </CardHeader>
        <CardContent><TargetChecklist /></CardContent>
      </Card>

      <Card class="surface rounded-2xl border-0 ring-0">
        <CardHeader class="pb-3">
          <CardTitle class="flex items-center gap-2 text-[16px] font-extrabold">
            <Activity class="size-4.5 text-primary" />
            {{ t("quickFactsTitle") }}
          </CardTitle>
        </CardHeader>
        <CardContent class="flex flex-col gap-5">
          <div>
            <p class="text-[11px] font-semibold text-muted-foreground">{{ t("firstToLast") }}</p>
            <div class="mt-1.5 flex items-baseline gap-2" dir="ltr">
              <span class="num text-xl font-bold text-muted-foreground/85">{{ fmt(firstHeadline) }}</span>
              <span class="text-muted-foreground/40">→</span>
              <span class="num text-[30px] font-extrabold leading-none text-primary">{{ fmt(lastHeadline) }}</span>
              <span v-if="delta !== null" class="num text-[12px] font-bold" :class="delta > 0 ? 'text-[var(--good)]' : delta < 0 ? 'text-[var(--bad)]' : 'text-muted-foreground'">
                {{ delta > 0 ? "+" : "" }}{{ fmt(delta) }}
              </span>
            </div>
          </div>
          <div v-if="facts.length" class="flex flex-col gap-3 border-t border-dashed border-border/70 pt-4">
            <div v-for="f in facts" :key="f.label" class="flex items-center justify-between gap-3">
              <span class="text-[12px] text-muted-foreground">{{ f.label }}</span>
              <span class="num text-[15px] font-extrabold" :class="f.primary ? 'text-primary' : 'text-foreground'" dir="ltr">{{ f.value }}</span>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2 border-t border-dashed border-border/70 pt-4 text-[11.5px]">
            <template v-if="summaryFacts.hasCandidates">
              <span class="rounded-full px-2.5 py-1 font-bold tone-good">{{ t("keptRoundsLabel") }}: {{ summaryFacts.kept }}</span>
              <span class="rounded-full px-2.5 py-1 font-bold tone-bad">{{ t("revertedRoundsLabel") }}: {{ summaryFacts.reverted }}</span>
            </template>
            <span v-else class="text-muted-foreground">{{ t("noRoundsYet") }}</span>
          </div>
          <div class="flex items-center justify-between gap-3 border-t border-dashed border-border/70 pt-4 text-[11.5px]">
            <span class="text-muted-foreground">{{ t("targetRuleTitle") }}</span>
            <span class="font-bold text-foreground">{{ targetRuleLabel(data) }}</span>
          </div>
        </CardContent>
      </Card>
    </div>

    <!-- UISet heatmap -->
    <Card class="surface mt-4 rounded-2xl border-0 ring-0">
      <CardContent class="pt-5">
        <UISetHeatmap
          v-if="heatmap"
          :rows="heatmap.rows"
          :columns="heatmap.columns"
          :cells="heatmap.cells"
          :label="t('heatmapTitle')"
          :description="t('heatmapSub', { round: roundName(heatmap.round.round, heatmap.round.role) })"
          :measure="t('heatmapMeasure')"
          :format="(n: number) => fmt(n)"
        />
        <div v-else class="rounded-xl border border-dashed border-border p-7 text-center text-[12.5px] text-muted-foreground">{{ t("heatmapEmpty") }}</div>
      </CardContent>
    </Card>
  </div>
</template>
