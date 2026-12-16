<script setup lang="ts">
import { computed, ref, watch } from "vue"
import { ShieldCheck, ChevronDown, ListChecks, ScanSearch } from "lucide-vue-next"
import { report, roundName, activeGateBlockers, gateAllFindings } from "@/lib/report"
import type { GateFinding, RoundData } from "@/lib/report"
import { useI18n } from "@/lib/i18n"

const { t } = useI18n()
const data = report!

const gatedRounds = computed<RoundData[]>(() => data.rounds.filter((r) => r.gate))
const initialRound = computed(() => {
  const last = gatedRounds.value.find((r) => r.round === data.lastRound)
  return last?.round ?? gatedRounds.value[gatedRounds.value.length - 1]?.round ?? ""
})
const selectedRound = ref<string>(initialRound.value)
watch(gatedRounds, (list) => {
  if (!list.some((r) => r.round === selectedRound.value)) selectedRound.value = list[list.length - 1]?.round ?? ""
})

const selected = computed(() => gatedRounds.value.find((r) => r.round === selectedRound.value) ?? gatedRounds.value[0] ?? null)
const gate = computed(() => selected.value?.gate ?? null)
const findings = computed<GateFinding[]>(() => gateAllFindings(gate.value))
const activeBlockers = computed(() => (selected.value ? activeGateBlockers(data, selected.value.round, gate.value) : []))
const detectSummary = computed<{ label: string; value: number }[]>(() => {
  const s = gate.value?.detect?.summary
  if (!s || typeof s !== "object") return []
  return Object.entries(s)
    .filter(([, v]) => typeof v === "number")
    .map(([k, v]) => ({ label: k, value: v as number }))
})
const detectFindings = computed<unknown[]>(() => {
  const f = gate.value?.detect?.findings
  return Array.isArray(f) ? f : []
})
const dismissedIds = computed(() => {
  if (!selected.value) return new Set<string>()
  return new Set(
    (data.dismissedGateFindings ?? [])
      .filter((d) => String(d.round) === String(selected.value!.round))
      .map((d) => String(d.id)),
  )
})

function sevClass(sev: string | undefined): string {
  if (sev === "P0" || sev === "P1") return "tone-bad"
  if (sev === "P2") return "tone-warn"
  return "tone-muted"
}
function isDismissed(f: GateFinding): boolean {
  return dismissedIds.value.has(String(f.id))
}
function scoreTone(score: number, max: number): string {
  const pct = max ? score / max : 0
  if (pct >= 0.85) return "tone-good"
  if (pct >= 0.65) return "tone-warn"
  return "tone-bad"
}
function prettyJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}
</script>

<template>
  <section class="surface rounded-2xl p-5 sm:p-6">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="flex items-center gap-2 text-base font-extrabold">
          <ShieldCheck class="size-4.5 text-primary" />
          {{ t("qualityTitle") }}
        </h2>
        <p class="mt-1.5 max-w-3xl text-xs leading-relaxed text-muted-foreground">{{ t("qualitySub") }}</p>
      </div>
      <div v-if="gatedRounds.length > 1" class="flex flex-wrap gap-1.5">
        <button
          v-for="r in gatedRounds"
          :key="r.round"
          type="button"
          class="inline-flex min-h-11 items-center rounded-xl border px-3 text-xs font-bold transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          :class="r.round === selectedRound ? 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-primary' : 'border-border text-muted-foreground hover:text-foreground'"
          @click="selectedRound = r.round"
        >
          {{ roundName(r.round, r.role) }}
        </button>
      </div>
    </div>

    <p v-if="!gate" class="mt-4 rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">{{ t("qualityNoGate") }}</p>

    <div v-else class="mt-5 flex flex-col gap-4">
      <div class="grid gap-3 sm:grid-cols-3">
        <div class="rounded-xl border border-border/70 bg-muted/20 p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ t("qualityCritique") }}</p>
          <p class="num mt-1 text-3xl font-extrabold text-foreground" dir="ltr">{{ gate.critique.score }}<span class="text-sm font-bold text-muted-foreground"> / {{ gate.critique.maxScore }}</span></p>
          <p class="mt-1 text-xs text-muted-foreground">{{ t("qualityCritiqueScore", { score: gate.critique.score, max: gate.critique.maxScore }) }}</p>
        </div>
        <div class="rounded-xl border border-border/70 bg-muted/20 p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ t("qualityAudit") }}</p>
          <p class="num mt-1 text-3xl font-extrabold text-foreground" dir="ltr">{{ gate.audit.score }}<span class="text-sm font-bold text-muted-foreground"> / {{ gate.audit.maxScore }}</span></p>
          <p class="mt-1 text-xs text-muted-foreground">{{ t("qualityAuditScore", { score: gate.audit.score, max: gate.audit.maxScore }) }}</p>
        </div>
        <div class="rounded-xl border border-border/70 bg-muted/20 p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ t("overviewQualityGate") }}</p>
          <p class="mt-2">
            <span class="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold" :class="activeBlockers.length ? 'tone-bad' : 'tone-good'">
              {{ activeBlockers.length ? t("qualityGateOpen", { n: activeBlockers.length }) : t("qualityGateClear") }}
            </span>
          </p>
          <p class="mt-1.5 text-xs text-muted-foreground">{{ t("qualityFindings") }}: {{ findings.length }}</p>
        </div>
      </div>

      <div class="grid gap-4 lg:grid-cols-2">
        <div class="rounded-xl border border-border/70 bg-background/25 p-4">
          <h3 class="flex items-center gap-2 text-sm font-extrabold">
            <ListChecks class="size-4 text-primary" />
            {{ t("qualityHeuristics") }}
          </h3>
          <div class="mt-3 hidden overflow-x-auto sm:block">
            <table class="w-full min-w-[520px] text-start text-xs">
              <thead class="text-muted-foreground">
                <tr class="border-b border-border/60">
                  <th class="py-2 pe-2 text-start font-semibold">#</th>
                  <th class="py-2 pe-2 text-start font-semibold">{{ t("qualityHeuristicCol") }}</th>
                  <th class="py-2 pe-2 text-start font-semibold">{{ t("qualityScoreCol") }}</th>
                  <th class="py-2 text-start font-semibold">{{ t("qualityIssueCol") }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(h, i) in gate.critique.heuristics" :key="i" class="border-b border-border/40 last:border-b-0">
                  <td class="num py-2 pe-2 text-muted-foreground" dir="ltr">{{ h.n ?? i + 1 }}</td>
                  <td class="py-2 pe-2 font-semibold leading-snug">{{ h.name }}</td>
                  <td class="py-2 pe-2"><span class="num inline-flex min-w-9 justify-center rounded-lg px-1.5 py-0.5 font-extrabold" :class="scoreTone(h.score, 4)" dir="ltr">{{ h.score }}/4</span></td>
                  <td class="py-2 leading-relaxed text-muted-foreground">{{ h.keyIssue || "—" }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="mt-3 flex flex-col gap-2 sm:hidden">
            <div v-for="(h, i) in gate.critique.heuristics" :key="i" class="rounded-lg border border-border/60 bg-muted/10 p-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="min-w-0 text-xs font-bold leading-snug [overflow-wrap:anywhere]"><span class="num text-muted-foreground" dir="ltr">{{ h.n ?? i + 1 }}.</span> {{ h.name }}</p>
                <span class="num inline-flex min-w-9 justify-center rounded-lg px-1.5 py-0.5 text-xs font-extrabold" :class="scoreTone(h.score, 4)" dir="ltr">{{ h.score }}/4</span>
              </div>
              <p class="mt-1.5 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{{ h.keyIssue || "—" }}</p>
            </div>
          </div>
        </div>

        <div class="flex flex-col gap-4">
          <div class="rounded-xl border border-border/70 bg-background/25 p-4">
            <h3 class="flex items-center gap-2 text-sm font-extrabold">
              <ScanSearch class="size-4 text-primary" />
              {{ t("qualityDimensions") }}
            </h3>
            <div class="mt-3 flex flex-col">
              <div v-for="(d, i) in gate.audit.dimensions" :key="i" class="flex items-start justify-between gap-3 border-b border-border/40 py-2.5 last:border-b-0">
                <div class="min-w-0">
                  <p class="text-xs font-bold">{{ d.name }}</p>
                  <p v-if="d.keyFinding" class="mt-0.5 text-xs leading-relaxed text-muted-foreground">{{ d.keyFinding }}</p>
                </div>
                <span class="num inline-flex min-w-10 justify-center rounded-lg px-2 py-1 text-xs font-extrabold" :class="scoreTone(d.score, 4)" dir="ltr">{{ d.score }}/4</span>
              </div>
            </div>
          </div>

          <div class="rounded-xl border border-border/70 bg-background/25 p-4">
            <h3 class="text-sm font-extrabold">{{ t("qualityDetect") }}</h3>
            <div v-if="detectSummary.length" class="mt-2 flex flex-wrap gap-1.5">
              <span v-for="s in detectSummary" :key="s.label" class="num rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-muted-foreground">{{ s.label }}: {{ s.value }}</span>
            </div>
            <p v-if="detectFindings.length" class="mt-2 text-xs text-muted-foreground">{{ t("qualityDetectorFindings") }}: {{ detectFindings.length }}</p>
            <p v-else class="mt-2 text-xs text-muted-foreground">{{ t("qualityDetectorClean") }}</p>
          </div>
        </div>
      </div>

      <div class="rounded-xl border border-border/70 bg-background/25 p-4">
        <h3 class="text-sm font-extrabold">{{ t("qualityFindings") }} ({{ findings.length }})</h3>
        <p v-if="!findings.length" class="mt-2 text-xs text-muted-foreground">{{ t("qualityNone") }}</p>
        <div v-else class="mt-3 flex flex-col gap-2">
          <div v-for="f in findings" :key="`${f.source}-${f.id}`" class="rounded-xl border border-border/60 bg-muted/15 p-3">
            <div class="flex flex-wrap items-center gap-2">
              <span class="num rounded-lg px-2 py-0.5 text-xs font-extrabold" :class="sevClass(f.severity)" dir="ltr">{{ f.severity }}</span>
              <span class="ev-chip font-bold" dir="ltr">{{ f.id }}</span>
              <span class="ev-chip" dir="ltr">{{ f.source }}</span>
              <span v-if="f.overridden" class="tone-muted rounded-full px-2 py-0.5 text-xs font-semibold">{{ t("qualityOverridden") }}</span>
              <span v-else-if="isDismissed(f)" class="tone-muted rounded-full px-2 py-0.5 text-xs font-semibold">{{ t("qualityDismissed") }}</span>
            </div>
            <p class="mt-2 text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]" dir="auto">{{ f.what }}</p>
            <p v-if="f.where" class="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]" dir="auto">{{ t("qualityWhereCol") }}: {{ f.where }}</p>
            <p v-if="f.fix" class="mt-1 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]" dir="auto">{{ t("qualityFixCol") }}: {{ f.fix }}</p>
          </div>
        </div>
      </div>

      <details class="rounded-xl border border-border/70 bg-muted/10 p-3">
        <summary class="flex min-h-11 cursor-pointer list-none items-center gap-2 text-xs font-bold text-muted-foreground">
          <ChevronDown class="size-3.5" />
          {{ t("qualityRaw") }}
        </summary>
        <pre class="mt-3 max-h-80 overflow-auto rounded-lg bg-background/60 p-3 text-xs leading-relaxed" dir="ltr">{{ prettyJson(gate) }}</pre>
      </details>
    </div>
  </section>
</template>
