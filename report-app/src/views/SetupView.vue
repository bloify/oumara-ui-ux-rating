<script setup lang="ts">
import { computed } from "vue"
import { Settings2, Shield, SlidersHorizontal, Waves, Database, Info, Ban, Layers, Code2, CalendarClock } from "lucide-vue-next"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import PageHeader from "@/components/PageHeader.vue"
import { useI18n } from "@/lib/i18n"
import { compact } from "@/lib/viewMode"
import {
  report,
  fmt,
  stateName,
  viewportName,
  themeName,
  panelName,
  targetRuleLabel,
  roundName,
} from "@/lib/report"

const { t, locale } = useI18n()
const data = report!

const scope = computed(() => data.scope ?? {})
const surfaces = computed(() => scope.value.surfaces ?? [])
const viewports = computed(() => (scope.value.viewports ?? []).map(viewportName))
const themes = computed(() => (scope.value.themes ?? []).map(themeName))
const states = computed(() => (scope.value.states ?? []).map(stateName))
const locales = computed(() => scope.value.locales ?? [])

const dateLocale = computed(() => (locale.value === "ar" ? "ar-EG" : "en-US"))
function prettyDate(v?: string): string {
  if (!v) return "—"
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString(dateLocale.value, { dateStyle: "medium", timeStyle: "short" })
}
const prettyGenerated = computed(() => prettyDate(data.generatedAt))
const prettyCreated = computed(() => prettyDate(data.meta.createdAt))

const qualityEngineVersion = computed(() => data.rounds.map((r) => r.gate?.impeccableVersion).find(Boolean) || data.meta.impeccableMinVersion || "")

const metaRows = computed(() => [
  { label: t("metaSlug"), value: data.meta.slug, ltr: true },
  { label: t("metaRunType"), value: data.meta.runType === "climb" ? t("climbLabel") : t("reviewLabel") },
  { label: t("metaPanel"), value: panelName(data.meta.panel) },
  { label: t("modeLabel"), value: data.meta.mode === "quick" && data.meta.quickVariant === "super" ? t("modeSuperQuickChip") : data.meta.mode === "quick" ? t("modeQuickChip") : t("modeDeepChip") },
  { label: t("overallJudgesLabel"), value: String(data.meta.overallJudges ?? 1) },
  ...(qualityEngineVersion.value ? [{ label: t("qualityEngineLabel"), value: `Impeccable ${qualityEngineVersion.value}`, ltr: true }] : []),
  { label: t("targetRuleTitle"), value: targetRuleLabel(data) },
  { label: t("statLastKept"), value: roundName(data.lastRound, data.rounds.find((r) => r.round === data.lastRound)?.role) },
  ...(data.project?.root ? [{ label: t("projectRootLabel"), value: data.project.root, ltr: true }] : []),
])
</script>

<template>
  <div class="animate-fade">
    <PageHeader :title="t('setupTitle')" :subtitle="t('setupSubtitle')" :eyebrow="t('navSetup')" />

    <div class="grid gap-4 xl:grid-cols-2">
      <!-- Scope -->
      <Card v-if="!compact" class="surface rounded-2xl border-0 ring-0 xl:col-span-2">
        <CardHeader class="pb-3">
          <CardTitle class="flex items-center gap-2 text-base font-extrabold">
            <Layers class="size-4.5 text-primary" />
            {{ t("scopeTitle") }}
          </CardTitle>
        </CardHeader>
        <CardContent class="flex flex-col gap-5">
          <div>
            <p class="mb-2 text-xs font-bold text-muted-foreground">{{ t("surfacesLabel") }}</p>
            <div class="flex flex-wrap gap-2">
              <span v-for="s in surfaces" :key="s.id" class="inline-flex items-center gap-2 rounded-xl border border-border bg-muted/25 px-3 py-1.5 text-sm font-semibold">
                <span>{{ s.name }}</span>
                <span class="num text-xs font-medium text-muted-foreground" dir="ltr">{{ s.id }}</span>
                <span v-if="s.kind" class="rounded-md border border-border px-1.5 py-0.5 text-xs font-medium text-muted-foreground" dir="ltr">{{ s.kind }}</span>
              </span>
            </div>
            <p v-for="s in surfaces.filter((x) => x.notes)" :key="`n-${s.id}`" class="mt-1.5 text-xs text-muted-foreground">
              <span class="font-bold">{{ s.name }}</span> — {{ s.notes }}
            </p>
          </div>

          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p class="mb-2 text-xs font-bold text-muted-foreground">{{ t("viewportsLabel") }}</p>
              <div class="flex flex-wrap gap-1.5">
                <span v-for="v in viewports" :key="v" class="rounded-full border border-border px-2.5 py-1 text-xs font-semibold">{{ v }}</span>
              </div>
            </div>
            <div>
              <p class="mb-2 text-xs font-bold text-muted-foreground">{{ t("themesLabel") }}</p>
              <div class="flex flex-wrap gap-1.5">
                <span v-for="th in themes" :key="th" class="rounded-full border border-border px-2.5 py-1 text-xs font-semibold">{{ th }}</span>
              </div>
            </div>
            <div>
              <p class="mb-2 text-xs font-bold text-muted-foreground">{{ t("statesLabel") }}</p>
              <div class="flex flex-wrap gap-1.5">
                <span v-for="st in states" :key="st" class="rounded-full border border-border px-2.5 py-1 text-xs font-semibold">{{ st }}</span>
              </div>
            </div>
            <div>
              <p class="mb-2 text-xs font-bold text-muted-foreground">{{ t("localesLabel") }}</p>
              <div class="flex flex-wrap gap-1.5">
                <span v-for="lc in locales" :key="lc" class="ev-chip" dir="ltr">{{ lc }}</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- Protected + overrides -->
      <Card v-if="!compact" class="surface rounded-2xl border-0 ring-0">
        <CardHeader class="pb-3">
          <CardTitle class="flex items-center gap-2 text-base font-extrabold">
            <Shield class="size-4.5 text-primary" />
            {{ t("protectedTitle") }}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul v-if="data.protected?.length" class="flex flex-col gap-2">
            <li v-for="(item, i) in data.protected" :key="i" class="flex items-start gap-2.5 rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5 text-sm leading-relaxed">
              <span class="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
              <span dir="auto">{{ item }}</span>
            </li>
          </ul>
          <p v-else class="text-sm text-muted-foreground">{{ t("protectedEmpty") }}</p>
        </CardContent>
      </Card>

      <Card v-if="!compact" class="surface rounded-2xl border-0 ring-0">
        <CardHeader class="pb-3">
          <CardTitle class="flex items-center gap-2 text-base font-extrabold">
            <SlidersHorizontal class="size-4.5 text-primary" />
            {{ t("overridesTitle") }}
          </CardTitle>
        </CardHeader>
        <CardContent class="flex flex-col gap-2">
          <p class="rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5 text-sm leading-relaxed">{{ t("reducedMotionNote") }}</p>
          <ul v-if="data.overrides?.length" class="flex flex-col gap-2">
            <li v-for="(item, i) in data.overrides" :key="i" class="flex items-start gap-2.5 rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5 text-sm leading-relaxed">
              <span class="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
              <span dir="auto">{{ item }}</span>
            </li>
          </ul>
          <p v-else class="text-xs text-muted-foreground">{{ t("overridesEmpty") }}</p>
        </CardContent>
      </Card>

      <!-- Noise + meta -->
      <Card class="surface rounded-2xl border-0 ring-0">
        <CardHeader class="pb-3">
          <CardTitle class="flex items-center gap-2 text-base font-extrabold">
            <Waves class="size-4.5 text-primary" />
            {{ t("noiseTitle") }}
          </CardTitle>
        </CardHeader>
        <CardContent class="flex flex-col gap-4">
          <template v-if="data.noise">
            <div class="flex items-baseline gap-2">
              <span class="num text-3xl font-extrabold text-primary" dir="ltr">±{{ fmt(data.noise.noise) }}</span>
              <span class="text-xs text-muted-foreground">{{ t("statNoiseHint", { maxDelta: fmt(data.noise.maxDelta) }) }}</span>
            </div>
            <p v-if="!compact" class="rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">{{ t("noiseDesc", { noise: fmt(data.noise.noise), maxDelta: fmt(data.noise.maxDelta) }) }}</p>
          </template>
          <p v-else class="text-sm text-muted-foreground">{{ t("statNoNoise") }}</p>
          <div class="grid gap-2.5 border-t border-dashed border-border/70 pt-4 sm:grid-cols-2">
            <div v-for="row in metaRows" :key="row.label" class="flex items-center justify-between gap-3 text-xs">
              <span class="text-muted-foreground">{{ row.label }}</span>
              <span class="truncate font-semibold" :class="row.ltr ? 'num text-xs' : ''" :dir="row.ltr ? 'ltr' : undefined" :title="row.value">{{ row.value }}</span>
            </div>
          </div>
          <p class="rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
            {{ data.meta.mode === "quick" && data.meta.quickVariant === "super" ? t("modeSuperQuickDesc") : data.meta.mode === "quick" ? t("modeQuickDesc") : t("modeDeepDesc") }}
          </p>
        </CardContent>
      </Card>

      <!-- Dismissed blockers + stack -->
      <Card v-if="!compact" class="surface rounded-2xl border-0 ring-0">
        <CardHeader class="pb-3">
          <CardTitle class="flex items-center gap-2 text-base font-extrabold">
            <Ban class="size-4.5 text-primary" />
            {{ t("dismissedTitle") }}
          </CardTitle>
          <CardDescription class="text-xs">
            {{ t("statTarget") }} {{ fmt(data.meta.target) }} / 10 · {{ t("statTargetFloor", { floor: fmt(data.meta.floor) }) }}
          </CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-3">
          <ul v-if="data.dismissedBlockers?.length" class="flex flex-col gap-2">
            <li v-for="(b, i) in data.dismissedBlockers" :key="i" class="rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5 text-xs leading-relaxed">
              <span class="num me-1.5 text-xs text-muted-foreground" dir="ltr">{{ b.round }}</span>
              <span class="font-bold">{{ b.title }}</span>
              <span class="text-muted-foreground"> — {{ b.reason }}</span>
            </li>
          </ul>
          <p v-else class="text-sm text-muted-foreground">—</p>

          <div class="mt-2 flex items-start gap-2.5 rounded-xl border border-border/70 bg-muted/15 px-3.5 py-3">
            <Code2 class="mt-0.5 size-4 shrink-0 text-primary" />
            <div>
              <p class="text-xs font-bold">{{ t("stackTitle") }}</p>
              <p class="mt-1 text-xs leading-relaxed text-muted-foreground">{{ t("stackDesc") }}</p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span class="inline-flex items-center gap-1.5"><CalendarClock class="size-3.5" /> {{ t("createdLabel") }}: <span class="num" dir="ltr">{{ prettyCreated }}</span></span>
            <span class="inline-flex items-center gap-1.5"><Database class="size-3.5" /> {{ t("generatedAt") }}: <span class="num" dir="ltr">{{ prettyGenerated }}</span></span>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
