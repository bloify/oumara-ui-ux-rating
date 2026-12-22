<script setup lang="ts">
import { computed } from "vue"
import { ScanLine, ImageDown, TerminalSquare, ChevronDown, CircleAlert } from "lucide-vue-next"
import { report, roundName } from "@/lib/report"
import type { CoverageData, VisualDiffData, VisualDiffFile, VerifyData, RoundData } from "@/lib/report"
import { useI18n } from "@/lib/i18n"

defineProps<{ compact: boolean }>()

const { t } = useI18n()
const data = report!

type Entry<T> = { round: RoundData; value: T }

function newest<T>(pick: (r: RoundData) => T | null | undefined): Entry<T>[] {
  const out: Entry<T>[] = []
  for (let i = data.rounds.length - 1; i >= 0; i--) {
    const value = pick(data.rounds[i])
    if (value) out.push({ round: data.rounds[i], value })
  }
  return out
}

const coverageEntries = computed<Entry<CoverageData>[]>(() => newest((r) => r.coverage))
const visualEntries = computed<Entry<VisualDiffData>[]>(() => newest((r) => r.visualDiff))
const verifyEntries = computed<Entry<VerifyData>[]>(() => newest((r) => r.verify))

const latestCoverage = computed(() => coverageEntries.value[0] ?? null)
const latestVisual = computed(() => visualEntries.value[0] ?? null)
const latestVerify = computed(() => verifyEntries.value[0] ?? null)

const hasAny = computed(() => coverageEntries.value.length || visualEntries.value.length || verifyEntries.value.length)

function coverageTone(c: CoverageData): string {
  return c.ok ? "tone-good" : "tone-bad"
}
function verifyTone(s: string): string {
  if (s === "pass") return "tone-good"
  if (s === "fail") return "tone-bad"
  return "tone-muted"
}
function verifyLabel(s: string): string {
  if (s === "pass") return t("verifyPass")
  if (s === "fail") return t("verifyFail")
  return t("verifyMissing")
}
function diffLabel(s: string): string {
  const map: Record<string, string> = {
    same: "visualDiffStatusSame",
    identical: "visualDiffStatusSame",
    changed: "visualDiffStatusChanged",
    added: "visualDiffStatusAdded",
    removed: "visualDiffStatusRemoved",
    resized: "visualDiffStatusResized",
    unsupported: "visualDiffStatusUnsupported",
  }
  const key = map[s]
  return key ? t(key) : s || "—"
}
function diffTone(s: string): string {
  if (s === "same" || s === "identical") return "tone-good"
  if (s === "added" || s === "unsupported") return "tone-warn"
  return "tone-bad"
}
function pct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—"
  const n = Number(value) <= 1 ? Number(value) * 100 : Number(value)
  return `${Math.round(n * 10) / 10}%`
}
function gridCols(file: VisualDiffFile): number {
  return file.grid?.[0]?.length ?? 0
}
function cellStyle(value: number): Record<string, string> {
  const n = Math.max(0, Math.min(1, Number(value) || 0))
  const color = n < 0.5 ? "var(--primary)" : "var(--bad)"
  const alpha = 0.12 + n * 0.78
  return { backgroundColor: `color-mix(in srgb, ${color} ${Math.round(alpha * 100)}%, transparent)` }
}
function duration(ms: number | undefined): string {
  if (ms === undefined || ms === null || !Number.isFinite(Number(ms))) return "—"
  return Number(ms) >= 1000 ? `${Math.round((Number(ms) / 1000) * 100) / 100}s` : `${Math.round(Number(ms))}ms`
}
</script>

<template>
  <div v-if="hasAny" class="flex flex-col gap-5">
    <!-- Compact: three essential summary cards only -->
    <template v-if="compact">
      <div class="surface rounded-2xl p-5 sm:p-6">
        <div class="grid gap-3 sm:grid-cols-3">
          <div class="rounded-xl border border-border/70 bg-muted/20 p-4">
            <p class="flex items-center gap-2 text-xs font-bold text-muted-foreground"><ScanLine class="size-4 text-primary" /> {{ t("evidenceCoverageTitle") }}</p>
            <template v-if="latestCoverage">
              <p class="mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-extrabold" :class="coverageTone(latestCoverage.value)">
                {{ latestCoverage.value.ok ? t("coverageOk") : t("coverageNotOk") }}
              </p>
              <p class="num mt-1.5 text-lg font-extrabold text-foreground" dir="ltr">{{ t("coverageCount", { covered: latestCoverage.value.covered, expected: latestCoverage.value.expected }) }}</p>
              <p class="mt-1 text-xs text-muted-foreground">{{ roundName(latestCoverage.round.round, latestCoverage.round.role) }}</p>
            </template>
            <p v-else class="mt-2 text-xs text-muted-foreground">—</p>
          </div>
          <div class="rounded-xl border border-border/70 bg-muted/20 p-4">
            <p class="flex items-center gap-2 text-xs font-bold text-muted-foreground"><ImageDown class="size-4 text-primary" /> {{ t("visualDiffTitle") }}</p>
            <template v-if="latestVisual">
              <p class="num mt-2 text-2xl font-extrabold text-foreground" dir="ltr">{{ pct(latestVisual.value.overallRatio) }}</p>
              <p class="mt-1 text-xs text-muted-foreground">{{ t("visualDiffFiles", { n: latestVisual.value.changedFiles }) }}</p>
            </template>
            <p v-else class="mt-2 text-xs text-muted-foreground">—</p>
          </div>
          <div class="rounded-xl border border-border/70 bg-muted/20 p-4">
            <p class="flex items-center gap-2 text-xs font-bold text-muted-foreground"><TerminalSquare class="size-4 text-primary" /> {{ t("verifyTitle") }}</p>
            <template v-if="latestVerify">
              <p class="mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-extrabold" :class="verifyTone(latestVerify.value.status)">{{ verifyLabel(latestVerify.value.status) }}</p>
              <p class="num mt-1.5 text-sm font-extrabold text-foreground" dir="ltr">{{ latestVerify.value.commands?.length ?? 0 }} · {{ t("verifyDetails") }}</p>
            </template>
            <p v-else class="mt-2 text-xs text-muted-foreground">—</p>
          </div>
        </div>
      </div>
    </template>

    <!-- Full: coverage -->
    <template v-else>
      <section v-if="coverageEntries.length" class="surface rounded-2xl p-5 sm:p-6">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="flex items-center gap-2 text-base font-extrabold"><ScanLine class="size-4.5 text-primary" /> {{ t("evidenceCoverageTitle") }}</h2>
            <p class="mt-1.5 max-w-3xl text-xs leading-relaxed text-muted-foreground">{{ t("evidenceCoverageSub") }}</p>
          </div>
        </div>
        <div class="mt-5 flex flex-col gap-3">
          <article v-for="entry in coverageEntries" :key="entry.round.round" class="rounded-xl border border-border/80 bg-muted/15 p-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-sm font-extrabold">{{ roundName(entry.round.round, entry.round.role) }}</h3>
                <span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-extrabold" :class="coverageTone(entry.value)">
                  <CircleAlert v-if="!entry.value.ok" class="size-3.5" />
                  {{ entry.value.ok ? t("coverageOk") : t("coverageNotOk") }}
                </span>
              </div>
              <p class="num text-sm font-bold text-foreground" dir="ltr">{{ t("coverageCount", { covered: entry.value.covered, expected: entry.value.expected }) }}</p>
            </div>
            <p class="mt-2 text-xs text-muted-foreground">{{ t("coverageBehaviorStrips", { n: entry.value.behaviorStrips ?? 0 }) }}</p>
            <div v-if="entry.value.missing?.length" class="mt-2.5 flex flex-wrap items-start gap-1.5">
              <span class="text-xs font-bold text-[var(--bad)]">{{ t("coverageMissing") }}</span>
              <span v-for="m in entry.value.missing" :key="m" class="ev-chip" dir="auto">{{ m }}</span>
            </div>
            <div v-if="entry.value.extra?.length" class="mt-2 flex flex-wrap items-start gap-1.5">
              <span class="text-xs font-bold text-muted-foreground">{{ t("coverageExtra") }}</span>
              <span v-for="x in entry.value.extra" :key="x" class="ev-chip" dir="auto">{{ x }}</span>
            </div>
            <div v-if="entry.value.warnings?.length" class="mt-2 flex flex-col gap-1">
              <p v-for="(w, i) in entry.value.warnings" :key="i" class="tone-warn flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-xs leading-relaxed"><CircleAlert class="mt-0.5 size-3.5 shrink-0" /><span dir="auto">{{ w }}</span></p>
            </div>
          </article>
        </div>
      </section>

      <!-- Visual regression -->
      <section v-if="visualEntries.length" class="surface rounded-2xl p-5 sm:p-6">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="flex items-center gap-2 text-base font-extrabold"><ImageDown class="size-4.5 text-primary" /> {{ t("visualDiffTitle") }}</h2>
            <p class="mt-1.5 max-w-3xl text-xs leading-relaxed text-muted-foreground">{{ t("visualDiffSub") }}</p>
          </div>
        </div>
        <div class="mt-5 flex flex-col gap-5">
          <article v-for="entry in visualEntries" :key="entry.round.round" class="rounded-xl border border-border/80 bg-muted/15 p-4">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 class="text-sm font-extrabold">{{ t("visualDiffRound", { round: roundName(entry.round.round, entry.round.role), base: entry.value.baseRound ? roundName(entry.value.baseRound) : "—" }) }}</h3>
                <p class="mt-1 text-xs text-muted-foreground">{{ t("visualDiffFiles", { n: entry.value.changedFiles }) }} · {{ t("visualDiffThreshold", { n: pct(entry.value.threshold) }) }}</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="num rounded-full px-2.5 py-1 text-xs font-extrabold" :class="entry.value.identical ? 'tone-good' : 'tone-bad'" dir="ltr">{{ t("visualDiffRatio", { n: pct(entry.value.overallRatio) }) }}</span>
                <span v-if="entry.value.identical" class="rounded-full px-2.5 py-1 text-xs font-bold tone-good">{{ t("visualDiffIdentical") }}</span>
              </div>
            </div>

            <!-- CSS heatmaps from files[*].grid -->
            <div v-if="entry.value.files?.some((f) => f.grid?.length)" class="mt-4 flex flex-wrap gap-4">
              <div v-for="file in entry.value.files.filter((f) => f.grid?.length)" :key="file.id" class="min-w-0">
                <p class="ev-chip mb-1.5 max-w-48" dir="ltr">{{ file.file || file.id }}</p>
                <div
                  class="grid w-full max-w-56 gap-[2px] rounded-lg border border-border/70 bg-background/40 p-1.5"
                  :style="{ gridTemplateColumns: `repeat(${gridCols(file) || 1}, minmax(0, 1fr))` }"
                  role="img"
                  :aria-label="`${t('visualDiffTitle')} — ${file.file || file.id}`"
                >
                  <span v-for="(row, ri) in file.grid" :key="ri" class="contents">
                    <span v-for="(cell, ci) in row" :key="ci" class="aspect-square min-w-0 rounded-[2px] transition-colors duration-200" :style="cellStyle(cell)" />
                  </span>
                </div>
              </div>
            </div>
            <div v-if="entry.value.files?.some((f) => f.grid?.length)" class="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
              <span>{{ t("heatmapLegendLow") }}</span>
              <span class="h-2.5 w-20 rounded-full" style="background: linear-gradient(to right, var(--primary), var(--bad))" />
              <span>{{ t("heatmapLegendHigh") }}</span>
            </div>

            <!-- Changed files table -->
            <div v-if="entry.value.files?.length" class="mt-4 overflow-x-auto rounded-xl border border-border/70">
              <table class="w-full min-w-[420px] border-collapse text-start text-xs">
                <thead>
                  <tr class="bg-muted/35 text-xs uppercase tracking-wide text-muted-foreground">
                    <th class="px-3 py-2 text-start font-bold">{{ t("colFile") }}</th>
                    <th class="px-3 py-2 text-start font-bold">{{ t("colStatus") }}</th>
                    <th class="px-3 py-2 text-start font-bold">{{ t("colRatio") }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="file in entry.value.files" :key="file.id" class="border-t border-border/60 align-top">
                    <td class="px-3 py-2"><span class="ev-chip" dir="ltr">{{ file.file || file.id }}</span></td>
                    <td class="whitespace-nowrap px-3 py-2"><span class="rounded-full px-2 py-0.5 text-xs font-bold" :class="diffTone(file.status)">{{ diffLabel(file.status) }}</span></td>
                    <td class="num whitespace-nowrap px-3 py-2 font-bold" dir="ltr">{{ pct(file.ratio) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </article>
        </div>
      </section>

      <!-- Fix verification -->
      <section v-if="verifyEntries.length" class="surface rounded-2xl p-5 sm:p-6">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="flex items-center gap-2 text-base font-extrabold"><TerminalSquare class="size-4.5 text-primary" /> {{ t("verifyTitle") }}</h2>
            <p class="mt-1.5 max-w-3xl text-xs leading-relaxed text-muted-foreground">{{ t("verifySub") }}</p>
          </div>
        </div>
        <div class="mt-5 flex flex-col gap-5">
          <article v-for="entry in verifyEntries" :key="entry.round.round" class="rounded-xl border border-border/80 bg-muted/15 p-4">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 class="text-sm font-extrabold">{{ roundName(entry.round.round, entry.round.role) }}</h3>
                <p v-if="entry.value.ranAt" class="num mt-1 text-xs text-muted-foreground" dir="ltr">{{ t("verifyRanAt") }}: {{ entry.value.ranAt }}</p>
                <p v-if="entry.value.cwd" class="mt-1 truncate text-xs text-muted-foreground" dir="auto">{{ t("verifyCwd") }}: {{ entry.value.cwd }}</p>
              </div>
              <span class="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-extrabold" :class="verifyTone(entry.value.status)">{{ verifyLabel(entry.value.status) }}</span>
            </div>

            <div v-if="entry.value.commands?.length" class="mt-4 overflow-x-auto rounded-xl border border-border/70">
              <table class="w-full min-w-[640px] border-collapse text-start text-xs">
                <thead>
                  <tr class="bg-muted/35 text-xs uppercase tracking-wide text-muted-foreground">
                    <th class="px-3 py-2 text-start font-bold">{{ t("colCommand") }}</th>
                    <th class="px-3 py-2 text-start font-bold">{{ t("colResult") }}</th>
                    <th class="px-3 py-2 text-start font-bold">{{ t("colExit") }}</th>
                    <th class="px-3 py-2 text-start font-bold">{{ t("colDuration") }}</th>
                    <th class="px-3 py-2 text-start font-bold">{{ t("verifyDetails") }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(cmd, ci) in entry.value.commands" :key="ci" class="border-t border-border/60 align-top">
                    <td class="px-3 py-2"><code class="ev-chip" dir="ltr">{{ cmd.command }}</code></td>
                    <td class="whitespace-nowrap px-3 py-2"><span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold" :class="cmd.ok ? 'tone-good' : 'tone-bad'">{{ cmd.ok ? t("resPass") : t("resFail") }}</span></td>
                    <td class="num whitespace-nowrap px-3 py-2 text-muted-foreground" dir="ltr">{{ cmd.exitCode }}</td>
                    <td class="num whitespace-nowrap px-3 py-2 text-muted-foreground" dir="ltr">{{ duration(cmd.durationMs) }}</td>
                    <td class="px-3 py-2">
                      <details v-if="cmd.stdoutTail || cmd.stderrTail" class="group rounded-lg border border-border/70 bg-background/30">
                        <summary class="flex min-h-11 cursor-pointer list-none items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
                          <ChevronDown class="size-3.5 transition-transform duration-200 group-open:rotate-180" />
                          {{ t("verifyDetails") }}
                        </summary>
                        <div class="space-y-2 border-t border-border/60 p-2.5">
                          <div v-if="cmd.stdoutTail">
                            <p class="text-[11px] font-bold text-muted-foreground">{{ t("verifyStdout") }}</p>
                            <pre class="max-h-52 overflow-auto whitespace-pre-wrap rounded-md bg-muted/30 p-2 text-[11px] leading-relaxed" dir="ltr">{{ cmd.stdoutTail }}</pre>
                          </div>
                          <div v-if="cmd.stderrTail">
                            <p class="text-[11px] font-bold text-muted-foreground">{{ t("verifyStderr") }}</p>
                            <pre class="max-h-52 overflow-auto whitespace-pre-wrap rounded-md bg-muted/30 p-2 text-[11px] leading-relaxed" dir="ltr">{{ cmd.stderrTail }}</pre>
                          </div>
                        </div>
                      </details>
                      <span v-else class="text-muted-foreground">—</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-else class="mt-4 rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">{{ t("verifyNoCommands") }}</p>
          </article>
        </div>
      </section>
    </template>
  </div>
</template>
