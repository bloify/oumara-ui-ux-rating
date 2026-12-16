<script setup lang="ts">
import { computed, ref, watch } from "vue"
import { Images, Filter, ExternalLink } from "lucide-vue-next"
import PageHeader from "@/components/PageHeader.vue"
import CompareSlider from "@/components/CompareSlider.vue"
import ChangelogTimeline from "@/components/ChangelogTimeline.vue"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useI18n } from "@/lib/i18n"
import { compact } from "@/lib/viewMode"
import { report, roundName, stateName, themeName, viewportName } from "@/lib/report"
import type { GallerySlot } from "@/lib/report"

const { t } = useI18n()
const data = report!
const slots = computed<GallerySlot[]>(() => data.gallery?.slots ?? [])

function defaultSlotId(): string | null {
  if (!slots.value.length) return null
  const pref = slots.value.find((s) => s.kind === "screen") ?? slots.value[0]
  return pref.id
}

const slotId = ref<string | null>(defaultSlotId())
const surfaceId = ref<string>("all")

const surfaces = computed(() => {
  const seen = new Map<string, string>()
  for (const s of slots.value) {
    if (s.surface && !seen.has(s.surface)) seen.set(s.surface, s.surfaceName || s.surface)
  }
  return [...seen.entries()].map(([id, name]) => ({ id, name }))
})

const visibleSlots = computed(() => {
  if (surfaceId.value === "all") return slots.value
  return slots.value.filter((s) => s.surface === surfaceId.value)
})

watch(surfaceId, () => {
  if (!visibleSlots.value.some((s) => s.id === slotId.value)) {
    const next = visibleSlots.value[0]
    slotId.value = next ? next.id : null
  }
})

const currentSlot = computed<GallerySlot | null>(() => {
  const found = slots.value.find((s) => s.id === slotId.value)
  if (found) return found
  return visibleSlots.value[0] ?? null
})

watch(
  currentSlot,
  (s) => {
    if (s && surfaceId.value !== "all" && s.surface !== surfaceId.value) surfaceId.value = "all"
  },
  { immediate: true },
)

function slotOptionLabel(s: GallerySlot): string {
  const bits: string[] = [s.label]
  if (s.kind === "behavior") bits.push(t("behaviorStrip"))
  const meta: string[] = []
  if (s.viewport) meta.push(viewportName(s.viewport))
  if (s.theme) meta.push(themeName(s.theme))
  if (s.state) meta.push(stateName(s.state))
  return meta.length ? `${bits.join(" · ")} (${meta.join(" · ")})` : bits.join(" · ")
}

function onSlotChange(v: unknown) {
  slotId.value = v === null || v === undefined ? null : String(v)
}
function onSurfaceChange(v: unknown) {
  surfaceId.value = v === null || v === undefined ? "all" : String(v)
}
</script>

<template>
  <div class="animate-fade">
    <PageHeader :title="t('galleryTitle')" :subtitle="t('gallerySubtitle')" :eyebrow="t('beforeAfterColumn')" />

    <div v-if="!slots.length" class="surface rounded-2xl p-10 text-center">
      <div class="mx-auto grid size-12 place-items-center rounded-2xl bg-[var(--brand-soft)] text-primary"><Images class="size-5" /></div>
      <p class="mt-3 text-sm text-muted-foreground">{{ t("emptyGallery") }}</p>
    </div>

    <template v-else>
      <div class="surface mb-4 flex flex-wrap items-end gap-3 rounded-2xl p-4">
        <div class="hidden size-9 shrink-0 place-items-center rounded-xl bg-[var(--brand-soft)] text-primary sm:grid">
          <Filter class="size-4" />
        </div>
        <div v-if="surfaces.length > 1" class="flex w-full min-w-0 flex-col gap-1.5 sm:w-[180px]">
          <label for="surface-filter" class="text-xs font-semibold text-muted-foreground">{{ t("surfaceLabel") }}</label>
          <Select :model-value="surfaceId" @update:model-value="onSurfaceChange">
            <SelectTrigger id="surface-filter" class="min-h-11 w-full min-w-0 rounded-xl bg-background/60 text-sm font-semibold">
              <SelectValue />
            </SelectTrigger>
            <SelectContent class="rounded-xl">
              <SelectItem value="all">{{ t("panelAll") }}</SelectItem>
              <SelectItem v-for="s in surfaces" :key="s.id" :value="s.id">{{ s.name }}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div class="flex w-full min-w-0 flex-1 flex-col gap-1.5">
          <label for="slot-filter" class="text-xs font-semibold text-muted-foreground">{{ t("slotLabel") }}</label>
          <Select :model-value="currentSlot?.id" @update:model-value="onSlotChange">
            <SelectTrigger id="slot-filter" class="min-h-11 w-full min-w-0 rounded-xl bg-background/60 text-sm font-semibold">
              <SelectValue />
            </SelectTrigger>
            <SelectContent class="max-w-[min(560px,var(--reka-select-content-available-width))] rounded-xl">
              <SelectItem v-for="s in visibleSlots" :key="s.id" :value="s.id">{{ slotOptionLabel(s) }}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div class="grid items-start gap-4" :class="compact ? '' : 'xl:grid-cols-[1.35fr_.8fr]'">
        <div class="flex flex-col gap-4">
          <h2 class="sr-only">{{ t("beforeAfterColumn") }}</h2>
          <CompareSlider v-if="currentSlot" :slot="currentSlot" />
          <div v-if="!compact && currentSlot && currentSlot.series.length > 1" class="surface rounded-2xl p-4">
            <div class="mb-3 flex items-center gap-2 text-xs font-bold text-foreground">
              <Images class="size-4 text-primary" />
              {{ t("seriesTitle") }}
            </div>
            <div class="flex flex-wrap gap-3">
              <a
                v-for="sr in currentSlot.series"
                :key="sr.round"
                :href="sr.files[0]"
                target="_blank"
                rel="noopener"
                class="group block w-[132px] overflow-hidden rounded-xl border bg-background/50 transition-colors"
                :class="sr.round === currentSlot.series[currentSlot.series.length - 1].round ? 'border-[var(--brand-border)]' : 'border-border hover:border-border/90'"
              >
                <img :src="sr.files[0]" :alt="roundName(sr.round)" class="block h-[84px] w-full object-cover object-top" loading="lazy" />
                <span class="flex items-center justify-between gap-1 px-2.5 py-1.5 text-xs font-semibold text-muted-foreground">
                  <span class="truncate">{{ roundName(sr.round) }}</span>
                  <ExternalLink class="size-3 opacity-0 transition-opacity group-hover:opacity-70" />
                </span>
              </a>
            </div>
          </div>
        </div>
        <ChangelogTimeline v-if="!compact" />
      </div>
    </template>
  </div>
</template>
