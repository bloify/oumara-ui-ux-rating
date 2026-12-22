<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue"
import { theme } from "@/lib/theme"
import { locale } from "@/lib/i18n"

const props = defineProps<{
  rows: string[]
  columns: string[]
  cells: { r: string; c: string; v: number | null }[]
  label: string
  description?: string
  measure: string
  format?: (n: number) => string
}>()

const el = ref<(HTMLElement & Record<string, unknown>) | null>(null)

// Sequential brand ramps (low → high) replacing UISet's default blue chart sequence.
const palettes = {
  dark: ["#161616", "#261d16", "#3c2a1c", "#593620", "#7c4524", "#a85325", "#ff8a3d"],
  light: ["#f1efea", "#f3e7dc", "#efd2b9", "#e8b993", "#de9a68", "#cf773d", "#b93a06"],
} as const

const keyStyle = computed(() => {
  const ramp = palettes[theme.value] ?? palettes.dark
  const style: Record<string, string> = {
    "--uiset-key-l": "0.68",
    "--uiset-key-c": "0.19",
    "--uiset-key-h": "48",
  }
  ramp.forEach((value, index) => {
    style[`--chart-seq-${index + 1}`] = value
  })
  return style
})

function apply() {
  const node = el.value
  if (!node) return
  node.rows = props.rows
  node.columns = props.columns
  node.data = props.cells
  node.row = (d: { r: string }) => d.r
  node.column = (d: { c: string }) => d.c
  node.value = (d: { v: number | null }) => d.v
  node.measure = props.measure
  node.label = props.label
  node.description = props.description ?? ""
  node.locale = locale.value === "ar" ? "ar-EG" : "en-US"
  if (props.format) node.format = props.format
  localize()
}

// UISet's chart header toggle is hard-coded in English; translate it after render.
function localize() {
  const node = el.value
  if (!node) return
  const labels: Record<string, string> =
    locale.value === "ar" ? { chart: "مخطط", table: "جدول" } : { chart: "Chart", table: "Table" }
  node.querySelectorAll<HTMLElement>("ui-segmented-control-item").forEach((item) => {
    const value = item.getAttribute("value")
    if (!value || !labels[value]) return
    if (item.textContent !== labels[value]) item.textContent = labels[value]
  })
  const seg = node.querySelector("ui-segmented-control")
  if (seg) {
    seg.setAttribute(
      "aria-label",
      locale.value === "ar" ? `اعرض ${props.label} كمخطط أو جدول` : `Show ${props.label} as chart or table`,
    )
  }
}

onMounted(() =>
  nextTick(() => {
    apply()
    window.setTimeout(localize, 80)
  }),
)
watch(
  [() => props.rows, () => props.columns, () => props.cells, () => props.label, () => props.description, () => props.measure, locale],
  () =>
    nextTick(() => {
      apply()
      window.setTimeout(localize, 80)
    }),
  { deep: true },
)
</script>

<template>
  <div class="heatmap-shell">
    <div class="uiset-island heatmap-island">
      <uiset-root skin="base" :theme="theme" data-key :style="keyStyle">
        <uiset-heatmap ref="el" />
      </uiset-root>
    </div>
    <p class="heatmap-hint" aria-hidden="true">
      {{ locale === "ar" ? "اسحب الخريطة أفقيًا لعرض كل الأعمدة" : "Swipe the heatmap sideways to see every column" }}
    </p>
  </div>
</template>

<style scoped>
.heatmap-island {
  min-height: 240px;
  max-width: 100%;
}
.heatmap-hint {
  display: none;
}
@media (max-width: 640px) {
  .heatmap-island {
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: thin;
  }
  .heatmap-island :deep(uiset-root) {
    display: block;
    min-width: 640px;
  }
  .heatmap-hint {
    display: block;
    margin-top: 8px;
    font-size: 12px;
    color: var(--muted-foreground);
  }
}
:deep(figure.chart) {
  margin: 0;
  color: var(--foreground);
}
:deep(.chart-title) {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--foreground);
}
:deep(.chart-description) {
  font-size: 12px;
  color: var(--muted-foreground);
}
:deep(ui-segmented-control-item) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding-inline: 14px;
}
:deep(.heatmap-cell) {
  transition: opacity 0.16s ease;
}
:deep(.heatmap-cell[data-active]) {
  stroke: var(--foreground) !important;
  stroke-width: 2px;
}
:deep(svg text) {
  font-family: var(--font-sans);
  fill: var(--muted-foreground);
  font-size: 12px;
}
:deep(svg text:not(.heatmap-scale-label)) {
  fill: var(--foreground);
  font-weight: 600;
}
</style>
