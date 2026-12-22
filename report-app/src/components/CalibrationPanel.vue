<script setup lang="ts">
import { computed } from "vue"
import { report, fmt } from "@/lib/report"
import type { CalibrationData, CalibrationSeat } from "@/lib/report"
import { useI18n } from "@/lib/i18n"

defineProps<{ compact: boolean }>()

const { t } = useI18n()
const data = report!
const cal = computed<CalibrationData | null>(() => data.calibration ?? null)

const seats = computed<CalibrationSeat[]>(() => cal.value?.seats ?? [])
const warnings = computed(() => cal.value?.warnings ?? [])
const compare = computed(() => cal.value?.compareAgreement ?? null)

const avgBias = computed(() => {
  const list = seats.value.map((s) => s.meanBias).filter((v) => typeof v === "number" && Number.isFinite(v))
  return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null
})

function num(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—"
  return Number(value).toFixed(digits)
}
function biasTone(v: number | undefined): string {
  if (v === undefined || !Number.isFinite(v)) return "tone-muted"
  const threshold = cal.value?.thresholds?.bias ?? 0.5
  return Math.abs(v) <= threshold ? "tone-good" : "tone-warn"
}
function devTone(v: number | undefined): string {
  if (v === undefined || !Number.isFinite(v)) return "tone-muted"
  const threshold = cal.value?.thresholds?.deviation ?? 1
  return v <= threshold ? "tone-good" : "tone-warn"
}
function rate(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—"
  const n = Number(value) <= 1 ? Number(value) * 100 : Number(value)
  return `${Math.round(n * 10) / 10}%`
}
</script>

<template>
  <section v-if="cal" class="surface rounded-xl p-5 sm:p-6">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="section-title">{{ t("calibrationTitle") }}</h2>
        <p class="mt-1.5 max-w-3xl text-xs leading-relaxed text-muted-foreground">{{ t("calibrationSub") }}</p>
      </div>
      <span v-if="!compact && cal.rounds?.length" class="rounded-full px-2.5 py-1 text-[11.5px] font-semibold tone-brand">
        {{ t("calibRounds") }}: <bdi class="num" dir="ltr">{{ cal.rounds.length }}</bdi>
      </span>
    </div>

    <!-- Compact: summary chips only -->
    <div v-if="compact" class="mt-4 flex flex-wrap gap-2">
      <span v-if="compare" class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold tone-brand">
        {{ t("calibCompareAgreement") }}: <bdi class="num" dir="ltr">{{ rate(compare.rate) }}</bdi>
      </span>
      <span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold" :class="warnings.length ? 'tone-warn' : 'tone-good'">
        {{ t("calibWarnings") }}: <bdi class="num" dir="ltr">{{ warnings.length }}</bdi>
      </span>
      <span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold tone-muted">
        {{ t("calibMeanBias") }}: <bdi class="num" dir="ltr">{{ num(avgBias) }}</bdi>
      </span>
      <span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold tone-muted">
        {{ t("colJudge") }}: <bdi class="num" dir="ltr">{{ seats.length }}</bdi>
      </span>
    </div>

    <!-- Full: thresholds, compare agreement, seat table and warnings -->
    <div v-else class="mt-5 flex flex-col gap-5">
      <div class="flex flex-wrap items-center gap-2">
        <span class="ev-chip" dir="auto">{{ t("calibThresholds", { bias: fmt(cal.thresholds?.bias ?? 0, 2), deviation: fmt(cal.thresholds?.deviation ?? 0, 2) }) }}</span>
        <span v-if="compare" class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold tone-brand">
          {{ t("calibCompareAgreement") }}: <bdi class="num" dir="ltr">{{ compare.agreements }}/{{ compare.votes }} ({{ rate(compare.rate) }})</bdi>
        </span>
        <span v-if="cal.rounds?.length" class="flex flex-wrap items-center gap-1.5">
          <span class="text-xs font-semibold text-muted-foreground">{{ t("calibRounds") }}:</span>
          <span v-for="r in cal.rounds" :key="r" class="ev-chip" dir="ltr">{{ r }}</span>
        </span>
      </div>

      <div v-if="seats.length" class="overflow-x-auto rounded-lg border border-border">
        <table class="w-full min-w-[860px] border-collapse text-start text-xs">
          <thead>
            <tr class="bg-muted text-[11px] uppercase tracking-wide text-muted-foreground">
              <th class="px-3 py-2.5 text-start font-semibold">{{ t("colJudge") }}</th>
              <th class="px-3 py-2.5 text-start font-semibold">{{ t("calibScores") }}</th>
              <th class="px-3 py-2.5 text-start font-semibold">{{ t("calibMeanBias") }}</th>
              <th class="px-3 py-2.5 text-start font-semibold">{{ t("calibAbsDeviation") }}</th>
              <th class="px-3 py-2.5 text-start font-semibold">{{ t("calibSpread") }}</th>
              <th class="px-3 py-2.5 text-start font-semibold">{{ t("calibConfidence") }}</th>
              <th class="px-3 py-2.5 text-start font-semibold">{{ t("calibCompareAgreement") }}</th>
              <th class="px-3 py-2.5 text-start font-semibold">{{ t("calibFlags") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in seats" :key="s.seat" class="border-t border-border align-top">
              <td class="px-3 py-2.5">
                <p class="font-semibold leading-snug" dir="auto">{{ s.label || s.seat }}</p>
                <p class="mt-0.5 ev-chip" dir="ltr">{{ s.kind }} · {{ s.seat }}</p>
              </td>
              <td class="num px-3 py-2.5 font-semibold" dir="ltr">{{ s.scores }}</td>
              <td class="whitespace-nowrap px-3 py-2.5"><span class="num inline-flex rounded-md px-2 py-0.5 font-semibold" :class="biasTone(s.meanBias)" dir="ltr">{{ num(s.meanBias) }}</span></td>
              <td class="whitespace-nowrap px-3 py-2.5"><span class="num inline-flex rounded-md px-2 py-0.5 font-semibold" :class="devTone(s.meanAbsDeviation)" dir="ltr">{{ num(s.meanAbsDeviation) }}</span></td>
              <td class="num px-3 py-2.5 text-muted-foreground" dir="ltr">{{ num(s.spread) }}</td>
              <td class="px-3 py-2.5">
                <div class="flex flex-wrap gap-1 text-[11px]">
                  <span class="rounded-md px-1.5 py-0.5 tone-good" :title="t('confHigh')">{{ t("confHigh") }} {{ s.confidence?.high ?? 0 }}</span>
                  <span class="rounded-md px-1.5 py-0.5 tone-warn" :title="t('confMedium')">{{ t("confMedium") }} {{ s.confidence?.medium ?? 0 }}</span>
                  <span class="rounded-md px-1.5 py-0.5 tone-bad" :title="t('confLow')">{{ t("confLow") }} {{ s.confidence?.low ?? 0 }}</span>
                </div>
              </td>
              <td class="num whitespace-nowrap px-3 py-2.5 text-muted-foreground" dir="ltr">
                <template v-if="s.compareVotes !== undefined">{{ s.compareAgreements ?? 0 }}/{{ s.compareVotes }}</template>
                <template v-else>—</template>
              </td>
              <td class="px-3 py-2.5">
                <div v-if="s.flags?.length" class="flex flex-wrap gap-1">
                  <span v-for="f in s.flags" :key="f" class="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold tone-warn"><span dir="auto">{{ f }}</span></span>
                </div>
                <span v-else class="text-muted-foreground">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="rounded-lg border border-border p-6 text-center text-xs text-muted-foreground">{{ t("calibNone") }}</p>

      <div class="border-t border-border pt-5">
        <h3 class="text-[15px] font-bold leading-snug text-foreground">{{ t("calibWarnings") }} <span class="num font-semibold text-muted-foreground" dir="ltr">({{ warnings.length }})</span></h3>
        <p v-if="!warnings.length" class="mt-2 text-xs leading-relaxed text-muted-foreground">{{ t("calibNoWarnings") }}</p>
        <ul v-else class="mt-3 flex flex-col gap-2">
          <li v-for="(w, i) in warnings" :key="i" class="tone-warn flex flex-wrap items-start gap-2 rounded-lg px-3 py-2 text-xs leading-relaxed">
            <span class="ev-chip" dir="ltr">{{ w.seat }}</span>
            <span class="ev-chip" dir="ltr">{{ w.code }}</span>
            <span class="min-w-0 [overflow-wrap:anywhere]" dir="auto">{{ w.message }}</span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
