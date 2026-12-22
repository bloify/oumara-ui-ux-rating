<script setup lang="ts">
import { computed, ref, watch } from "vue"
import { ChevronLeft, ChevronRight, MoveHorizontal } from "lucide-vue-next"
import type { GallerySlot } from "@/lib/report"
import { stateName, themeName, viewportName, roundName } from "@/lib/report"
import { useI18n } from "@/lib/i18n"

const props = defineProps<{ slot: GallerySlot }>()
const { t, dir } = useI18n()

const pos = ref(55)
const frame = ref(0)
const dragging = ref(false)
const stageEl = ref<HTMLElement | null>(null)
const handleEl = ref<HTMLElement | null>(null)

watch(
  () => props.slot.id,
  () => {
    pos.value = 55
    frame.value = 0
  },
)

const comparable = computed(() => props.slot.series.length > 1)
const before = computed(() => props.slot.series[0])
const after = computed(() => props.slot.series[props.slot.series.length - 1])
const maxFrames = computed(() => Math.max(before.value?.files.length ?? 1, after.value?.files.length ?? 1))
const frameIndex = computed(() => Math.max(0, Math.min(frame.value, maxFrames.value - 1)))
const beforeFile = computed(() => {
  const files = before.value?.files ?? []
  return files[Math.min(frameIndex.value, files.length - 1)] ?? ""
})
const afterFile = computed(() => {
  const files = after.value?.files ?? []
  return files[Math.min(frameIndex.value, files.length - 1)] ?? ""
})

const clipStyle = computed(() => ({
  clipPath: dir.value === "rtl" ? `inset(0 ${pos.value}% 0 0)` : `inset(0 0 0 ${pos.value}%)`,
}))
const stageStyle = computed(() => ({ "--pos": `${pos.value}%` }))
const showBefore = computed(() => pos.value >= 50)

function clamp(v: number) {
  return Math.max(0, Math.min(100, Math.round(v)))
}
function setPos(v: number) {
  pos.value = clamp(v)
}
function logicalFromEvent(ev: PointerEvent): number {
  const el = stageEl.value
  if (!el) return pos.value
  const rect = el.getBoundingClientRect()
  const ratio = dir.value === "rtl" ? (rect.right - ev.clientX) / rect.width : (ev.clientX - rect.left) / rect.width
  return clamp(ratio * 100)
}
function onDown(ev: PointerEvent) {
  if (ev.pointerType === "mouse" && ev.button !== 0) return
  dragging.value = true
  try {
    handleEl.value?.setPointerCapture?.(ev.pointerId)
  } catch {
    /* ignore */
  }
  setPos(logicalFromEvent(ev))
  ev.preventDefault()
}
function onMove(ev: PointerEvent) {
  if (!dragging.value) return
  setPos(logicalFromEvent(ev))
}
function onUp(ev: PointerEvent) {
  dragging.value = false
  try {
    handleEl.value?.releasePointerCapture?.(ev.pointerId)
  } catch {
    /* ignore */
  }
}
function onKey(ev: KeyboardEvent) {
  const rtl = dir.value === "rtl"
  if (ev.key === "ArrowRight") {
    setPos(pos.value + (rtl ? -4 : 4))
    ev.preventDefault()
  } else if (ev.key === "ArrowLeft") {
    setPos(pos.value + (rtl ? 4 : -4))
    ev.preventDefault()
  } else if (ev.key === "Home") {
    setPos(0)
    ev.preventDefault()
  } else if (ev.key === "End") {
    setPos(100)
    ev.preventDefault()
  }
}

const caption = computed(() => {
  const s = props.slot
  const parts: string[] = []
  if (s.surfaceName) parts.push(s.surfaceName)
  if (s.viewport) parts.push(viewportName(s.viewport))
  if (s.theme) parts.push(themeName(s.theme))
  if (s.state) parts.push(stateName(s.state))
  return parts.join(" · ")
})
const beforeLabel = computed(() => (before.value ? roundName(before.value.round) : ""))
const afterLabel = computed(() => (after.value ? roundName(after.value.round) : ""))

function frameLabel(i: number): string {
  if (props.slot.kind === "behavior" && maxFrames.value > 1) {
    if (i === 0) return `${i + 1} · ${t("frameBeforeAction")}`
    if (i === maxFrames.value - 1) return `${i + 1} · ${t("frameAfterAction")}`
  }
  return `${i + 1}`
}
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-border bg-card">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
      <div v-if="comparable" class="inline-flex rounded-lg border border-border bg-muted p-1" role="group" :aria-label="t('sliderAria')">
        <button
          type="button"
          class="inline-flex min-h-11 items-center justify-center rounded-md px-3.5 py-2 text-[13px] font-semibold transition-colors"
          :class="showBefore ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground'"
          :aria-pressed="showBefore"
          @click="setPos(100)"
        >
          {{ t("before") }}
        </button>
        <button
          type="button"
          class="inline-flex min-h-11 items-center justify-center rounded-md px-3.5 py-2 text-[13px] font-semibold transition-colors"
          :class="!showBefore ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'"
          :aria-pressed="!showBefore"
          @click="setPos(0)"
        >
          {{ t("after") }}
        </button>
      </div>
      <span class="inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
        <MoveHorizontal class="size-3.5 shrink-0" :stroke-width="1.75" />
        {{ comparable ? t("dragHint") : t("singleHint") }}
      </span>
    </div>

    <div v-if="comparable" class="relative select-none overflow-hidden bg-muted">
      <div
        ref="stageEl"
        class="relative touch-pan-y overflow-hidden"
        :class="dragging ? 'select-none' : ''"
        :style="stageStyle"
      >
        <img :src="beforeFile" :alt="`${t('before')} — ${slot.label}`" class="pointer-events-none block max-h-[72vh] w-full object-contain" draggable="false" />
        <div class="pointer-events-none absolute inset-0" :style="clipStyle">
          <img :src="afterFile" :alt="`${t('after')} — ${slot.label}`" class="pointer-events-none absolute inset-0 block h-full w-full object-contain object-top" draggable="false" />
        </div>

        <span class="absolute start-3 top-3 inline-flex rounded-md border border-border bg-card px-2.5 py-1 text-[11.5px] font-semibold text-foreground">
          {{ t("before") }} · {{ beforeLabel }}
        </span>
        <span class="absolute end-3 top-3 inline-flex rounded-md bg-primary px-2.5 py-1 text-[11.5px] font-semibold text-primary-foreground">
          {{ t("after") }} · {{ afterLabel }}
        </span>

        <div
          ref="handleEl"
          class="group absolute inset-y-0 z-10 w-[2px] cursor-ew-resize touch-none bg-primary before:absolute before:left-1/2 before:top-0 before:h-full before:w-11 before:-translate-x-1/2 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--ring)]"
          :style="{ insetInlineStart: 'var(--pos)' }"
          role="slider"
          tabindex="0"
          :aria-valuemin="0"
          :aria-valuemax="100"
          :aria-valuenow="pos"
          :aria-orientation="'horizontal'"
          :aria-label="t('sliderAria')"
          :aria-valuetext="`${pos}%`"
          @pointerdown="onDown"
          @pointermove="onMove"
          @pointerup="onUp"
          @pointercancel="onUp"
          @keydown="onKey"
        >
          <span
            class="pointer-events-none absolute left-1/2 top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-lg bg-primary text-primary-foreground transition-transform duration-200 group-focus-visible:scale-110 group-focus-visible:ring-[3px] group-focus-visible:ring-[var(--ring)] group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-background"
          >
            <span class="flex items-center" dir="ltr">
              <ChevronLeft class="size-4 -mx-0.5" :stroke-width="1.75" />
              <ChevronRight class="size-4 -mx-0.5" :stroke-width="1.75" />
            </span>
          </span>
        </div>
      </div>
    </div>

    <div v-else class="relative overflow-hidden bg-muted">
      <img :src="beforeFile" :alt="slot.label" class="mx-auto block max-h-[72vh] w-full object-contain" />
    </div>

    <div class="border-t border-border px-4 py-3.5 sm:px-5">
      <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h3 class="section-title">{{ slot.label }}</h3>
        <span class="text-[12.5px] leading-relaxed text-muted-foreground">— {{ caption }}</span>
        <span v-if="slot.kind === 'behavior'" class="rounded-full px-2 py-0.5 text-[11.5px] font-semibold tone-brand">{{ t("behaviorStrip") }}</span>
      </div>
      <p v-if="slot.description" class="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">{{ slot.description }}</p>
      <p v-if="slot.trigger" class="mt-1 text-[12.5px] text-muted-foreground"><span class="font-semibold text-foreground">{{ t("triggerLabel") }}:</span> {{ slot.trigger }}</p>

      <div v-if="maxFrames > 1" class="mt-3 flex flex-wrap items-center gap-1.5">
        <span class="me-1 text-[12.5px] text-muted-foreground">{{ t("frameLabel") }}:</span>
        <button
          v-for="i in maxFrames"
          :key="i"
          type="button"
          class="inline-flex min-h-11 items-center rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-colors"
          :class="frameIndex === i - 1 ? 'tone-brand' : 'border border-border text-muted-foreground hover:text-foreground'"
          @click="frame = i - 1"
        >
          {{ frameLabel(i - 1) }}
        </button>
      </div>
    </div>
  </div>
</template>
