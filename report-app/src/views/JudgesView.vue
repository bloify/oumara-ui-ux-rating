<script setup lang="ts">
import { computed, ref, watch } from "vue"
import { Gavel, Bot, Sparkles, Quote, Check, X, TriangleAlert, Info, Eye } from "lucide-vue-next"
import PageHeader from "@/components/PageHeader.vue"
import PanelFilter from "@/components/PanelFilter.vue"
import CalibrationPanel from "@/components/CalibrationPanel.vue"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useI18n } from "@/lib/i18n"
import { compact } from "@/lib/viewMode"
import {
  report,
  roundName,
  criterionName,
  kindName,
  scoreClass,
  confidenceName,
  fmt,
  isDual,
  isQuick,
} from "@/lib/report"
import type { Criterion, Seat } from "@/lib/report"

const { t, locale } = useI18n()
const data = report!
const dual = isDual(data)
const quick = isQuick(data)

const roundIds = computed(() => data.rounds.map((r) => r.round))
const selectedRound = ref<string>(data.rounds.some((r) => r.round === data.lastRound) ? data.lastRound : (roundIds.value[roundIds.value.length - 1] ?? ""))
const panel = ref<"all" | "image" | "skill">("all")

const round = computed(() => data.rounds.find((r) => r.round === selectedRound.value) ?? data.rounds[0] ?? null)
const critMap = computed(() => Object.fromEntries(data.criteria.map((c) => [c.key, c])) as Record<string, Criterion>)

const seats = computed<Seat[]>(() => {
  const base = round.value?.legacySeats?.length ? round.value.legacySeats : data.seats
  if (!dual || panel.value === "all") return base
  return base.filter((s) => s.kind === panel.value)
})

watch(roundIds, (ids) => {
  if (!ids.includes(selectedRound.value) && ids.length) selectedRound.value = ids[ids.length - 1]
})

function overallOf(seatId: string): number | null {
  const s = round.value?.summary?.seats?.find((x) => x.id === seatId)
  return s ? s.overall : null
}
function critName(key: string): string {
  const c = critMap.value[key]
  return c ? criterionName(c) : key
}
function seatLabel(seat: Seat): string {
  return locale.value === "en" && seat.labelEn ? seat.labelEn : seat.label
}
function judgeCommands(seatId: string): string[] {
  return round.value?.details?.[seatId]?.impeccable?.commands ?? []
}
function skillsFor(seat: Seat): string[] {
  if (!quick || seat.kind !== "skill") return seat.skills || []
  const det = round.value?.details?.[seat.id]
  const firstScore = det ? Object.values(det.scores)[0] : null
  const chosen = firstScore?.bySkill?.map((s) => s.skill) || []
  return chosen.length ? chosen : (seat.skills || [])
}
function badgeClass(score: number): string {
  const c = scoreClass(score)
  return c === "hi" ? "tone-good" : c === "lo" ? "tone-bad" : "tone-brand"
}
function chosenText(resolved: string): string {
  if (resolved === "candidate") return t("choseCandidate")
  if (resolved === "kept") return t("choseKept")
  return t("choseTie")
}
function onRoundChange(v: unknown) {
  if (typeof v === "string") selectedRound.value = v
}
</script>

<template>
  <div class="animate-fade">
    <PageHeader :title="t('judgesPageTitle')" :subtitle="t('judgesSubtitle')" :eyebrow="t('judgeNotesTitle')" />

    <div class="surface mb-4 flex flex-col gap-3 rounded-2xl p-4">
      <Tabs :model-value="selectedRound" @update:model-value="onRoundChange">
        <TabsList class="grid h-auto! w-full grid-cols-2 gap-1.5 rounded-xl bg-muted/35 p-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <TabsTrigger
            v-for="rid in roundIds"
            :key="rid"
            :value="rid"
            class="min-h-11 w-full justify-center rounded-lg px-3.5 text-sm font-bold text-muted-foreground transition-colors hover:text-foreground data-[state=active]:bg-primary! data-[state=active]:text-primary-foreground! data-[state=active]:shadow-[0_6px_16px_rgba(255,122,26,0.28)] sm:w-auto"
          >
            {{ roundName(rid, data.rounds.find((r) => r.round === rid)?.role) }}
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <PanelFilter v-if="dual" v-model:value="panel" />
        <p class="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Info class="size-3.5 shrink-0" />
          {{ t("notesLangHint") }}
        </p>
      </div>
    </div>

    <CalibrationPanel class="mb-4" :compact="compact" />

    <div v-if="!seats.length" class="surface rounded-2xl p-10 text-center text-sm text-muted-foreground">{{ t("noJudges") }}</div>

    <div v-else class="flex flex-col gap-4">
      <h2 class="sr-only">{{ t("judgeNotesTitle") }}</h2>
      <article v-for="seat in seats" :key="seat.id" class="surface rounded-2xl p-5 sm:p-6">
        <template v-if="round && round.details && round.details[seat.id]">
          <header class="flex flex-wrap items-start justify-between gap-4">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-base font-extrabold">{{ seatLabel(seat) }}</h3>
                <span class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold" :class="seat.kind === 'image' ? 'tone-brand' : 'tone-good'">
                  <Bot v-if="seat.kind === 'image'" class="size-3" />
                  <Sparkles v-else class="size-3" />
                  {{ kindName(seat.kind) }}
                </span>
                <span v-if="seat.maker" class="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">{{ seat.maker }}</span>
              </div>
              <div v-if="!compact" class="mt-2 flex flex-wrap items-center gap-1.5">
                <span v-if="seat.model" class="ev-chip" dir="ltr">{{ seat.model }}</span>
                <span v-for="skill in skillsFor(seat)" :key="skill" class="ev-chip" dir="ltr">{{ skill }}</span>
              </div>
            </div>
            <div class="text-end">
              <div class="num text-[32px] font-extrabold leading-none text-primary" dir="ltr">{{ fmt(overallOf(seat.id)) }}</div>
              <div class="mt-1 text-xs text-muted-foreground">{{ t("judgeAverage") }}</div>
            </div>
          </header>

          <div v-if="!compact && round.details[seat.id].impeccable?.commands?.length" class="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span class="text-xs font-semibold text-muted-foreground">{{ t("judgeToolsLabel") }}</span>
            <span v-for="cmd in judgeCommands(seat.id)" :key="cmd" class="ev-chip" dir="ltr">{{ cmd }}</span>
          </div>

          <div class="mt-4 flex items-start gap-2.5 rounded-xl border-s-[3px] border-[var(--primary)] bg-muted/25 px-3.5 py-3 text-sm leading-relaxed" :class="compact ? 'py-2.5' : ''">
            <Quote class="mt-1 size-3.5 shrink-0 text-primary/70" />
            <p class="min-w-0 [overflow-wrap:anywhere]" dir="auto">{{ round.details[seat.id].verdict }}</p>
          </div>

          <div class="mt-4 flex flex-col">
            <div
              v-for="key in seat.owns || []"
              :key="key"
              class="grid gap-x-4 gap-y-2 border-t border-dashed border-border/60 first:border-t-0"
              :class="compact ? 'py-2.5 first:pt-0' : 'py-3.5 first:pt-1.5 sm:grid-cols-[172px_1fr]'"
            >
              <div class="flex items-start gap-2.5">
                <span class="num grid h-8 min-w-11 shrink-0 place-items-center rounded-lg px-1.5 text-sm font-extrabold" :class="badgeClass(round.details[seat.id].scores[key]?.score ?? 0)">
                  {{ fmt(round.details[seat.id].scores[key]?.score) }}
                </span>
                <div class="min-w-0 pt-0.5">
                  <p class="text-sm font-bold leading-snug text-foreground">{{ critName(key) }}</p>
                  <p class="num text-xs font-medium text-muted-foreground" dir="ltr">{{ key }}{{ key === 'overall_look' ? ' · ×2' : '' }}</p>
                </div>
              </div>
              <div v-if="!compact && round.details[seat.id].scores[key]" class="min-w-0">
                <p class="text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]" dir="auto">
                  {{
                    round.details[seat.id].scores[key].bySkill?.length
                      ? t("quickAggregateNote", { n: round.details[seat.id].scores[key].bySkill?.length || 0 })
                      : round.details[seat.id].scores[key].note
                  }}
                </p>
                <p v-if="round.details[seat.id].scores[key].suggestion && !round.details[seat.id].scores[key].bySkill?.length" class="mt-1.5 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]" dir="auto">
                  <span class="font-bold text-foreground">{{ t("suggestion") }}</span>
                  {{ round.details[seat.id].scores[key].suggestion }}
                </p>

                <template v-if="round.details[seat.id].scores[key].bySkill?.length">
                  <div v-if="round.details[seat.id].scores[key].mergedSuggestions?.length" class="mt-2.5 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] p-3">
                    <p class="text-xs font-extrabold text-foreground">{{ t("quickMergedTitle", { n: round.details[seat.id].scores[key].mergedSuggestions?.length || 0 }) }}</p>
                    <ul class="mt-2 flex flex-col gap-2">
                      <li v-for="(m, mi) in round.details[seat.id].scores[key].mergedSuggestions" :key="mi" class="flex flex-col gap-1 text-xs leading-relaxed text-foreground">
                        <span class="[overflow-wrap:anywhere]" dir="auto">{{ m.text }}</span>
                        <span class="flex flex-wrap items-center gap-1.5">
                          <span class="text-xs font-semibold text-muted-foreground">{{ t("quickSources") }}</span>
                          <span v-for="src in m.sources" :key="src" class="ev-chip" dir="ltr">{{ src }}</span>
                        </span>
                      </li>
                    </ul>
                  </div>
                  <div class="mt-2.5 flex flex-col gap-2">
                    <p class="text-xs font-extrabold text-foreground">{{ t("quickBySkillTitle", { n: round.details[seat.id].scores[key].bySkill?.length || 0 }) }}</p>
                    <div v-for="sk in round.details[seat.id].scores[key].bySkill" :key="sk.skill" class="rounded-xl border border-border/70 bg-muted/15 p-3">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <span class="ev-chip font-bold text-foreground" dir="ltr">{{ sk.skill }}</span>
                        <span class="flex items-center gap-2">
                          <span class="text-xs text-muted-foreground">{{ t("confidence") }} {{ confidenceName(sk.confidence) }}</span>
                          <span class="num grid h-8 min-w-11 place-items-center rounded-lg px-1.5 text-xs font-extrabold" :class="badgeClass(sk.score)">{{ fmt(sk.score) }}</span>
                        </span>
                      </div>
                      <p class="mt-2 text-xs leading-relaxed text-foreground [overflow-wrap:anywhere]" dir="auto">{{ sk.note }}</p>
                      <p class="mt-1 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]" dir="auto">
                        <span class="font-bold text-foreground">{{ t("suggestion") }}</span>
                        {{ sk.suggestion }}
                      </p>
                      <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span v-for="ev in sk.evidence || []" :key="ev" class="ev-chip" dir="auto">{{ ev }}</span>
                      </div>
                    </div>
                  </div>
                </template>
                <div v-else class="mt-2 flex flex-wrap items-center gap-1.5">
                  <span v-for="ev in round.details[seat.id].scores[key].evidence || []" :key="ev" class="ev-chip" dir="auto">{{ ev }}</span>
                  <span class="ev-chip">{{ t("confidence") }} {{ confidenceName(round.details[seat.id].scores[key].confidence) }}</span>
                </div>
              </div>
            </div>
          </div>

          <div v-if="!compact && round.details[seat.id].topFixes?.length" class="mt-4 rounded-xl border border-border/70 bg-muted/15 p-4">
            <h4 class="text-xs font-extrabold text-foreground">{{ t("topFixes") }}</h4>
            <ol class="mt-2 flex list-decimal flex-col gap-1.5 ps-5 text-sm leading-relaxed text-muted-foreground marker:font-bold marker:text-primary">
              <li v-for="(fix, i) in round.details[seat.id].topFixes" :key="i" class="[overflow-wrap:anywhere]" dir="auto">{{ fix }}</li>
            </ol>
          </div>

          <div v-for="(b, i) in round.details[seat.id].blockers || []" :key="`b-${i}`" class="tone-bad mt-3 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs leading-relaxed">
            <TriangleAlert class="mt-0.5 size-3.5 shrink-0" />
            <span dir="auto"><b>{{ critName(b.criterion) }}:</b> {{ b.title }} <template v-if="b.where">({{ b.where }})</template> — {{ b.why }}</span>
          </div>

          <div v-if="!compact && round.details[seat.id].gaps?.length" class="tone-warn mt-3 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs leading-relaxed">
            <Info class="mt-0.5 size-3.5 shrink-0" />
            <span dir="auto"><b>{{ t("gapsTitle") }}</b> {{ round.details[seat.id].gaps.join(" • ") }}</span>
          </div>

          <div v-if="!compact && round.compareDetails && round.compareDetails[seat.id]" class="mt-3 flex items-start gap-2 rounded-xl border border-border/70 bg-background/30 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
            <Eye class="mt-0.5 size-3.5 shrink-0 text-primary/80" />
            <span dir="auto">
              <b class="text-foreground">{{ t("compareBlind") }}</b>
              {{ t("picked", { pick: round.compareDetails[seat.id].pick }) }} → {{ chosenText(round.compareDetails[seat.id].resolved) }}
              ({{ confidenceName(round.compareDetails[seat.id].confidence) }}) — {{ round.compareDetails[seat.id].reason }}
            </span>
          </div>
        </template>

        <template v-else>
          <header class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-base font-extrabold">{{ seat.label }}</h3>
              <span class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold" :class="seat.kind === 'image' ? 'tone-brand' : 'tone-good'">
                <Bot v-if="seat.kind === 'image'" class="size-3" /><Sparkles v-else class="size-3" />
                {{ kindName(seat.kind) }}
              </span>
            </div>
          </header>
          <p class="mt-3 text-sm text-muted-foreground">{{ t("noResponse") }}</p>
        </template>
      </article>
    </div>
  </div>
</template>
