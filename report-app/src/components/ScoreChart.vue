<script setup lang="ts">
import { computed, ref } from "vue"
import { report, fmt, roundName, roundTick, roundMetric, roundsForChart } from "@/lib/report"
import { useI18n } from "@/lib/i18n"

const props = defineProps<{ panel: "all" | "image" | "skill" }>()
const { t, dir, locale } = useI18n()
const data = report!

const W = 1000
const H = 348
const L = 66
const R = W - 26
const T = 30
const B = 270

const rounds = computed(() => roundsForChart(data))
const rtl = computed(() => dir.value === "rtl")

function tx(logical: number): number {
  return rtl.value ? W - logical : logical
}

const geom = computed(() => {
  const list = rounds.value
  const n = list.length
  const xs = (i: number) => (n === 1 ? (L + R) / 2 : L + (i * (R - L)) / (n - 1))
  const ys = (v: number) => B - (v / 10) * (B - T)
  const points = list.map((r, i) => {
    const m = roundMetric(r, props.panel, data)
    return { r, i, lx: xs(i), vx: tx(xs(i)), m }
  })
  const valid = points.filter((p) => p.m)
  const gridValues = [0, 2, 4, 6, 8, 10]
  const grid = gridValues.map((v) => ({
    v,
    y: ys(v),
    x1: Math.min(tx(L), tx(R)),
    x2: Math.max(tx(L), tx(R)),
    labelX: tx(L - 16),
    anchor: rtl.value ? "start" : "end",
  }))
  let band = ""
  let line = ""
  if (valid.length >= 2) {
    const top = valid.map((p) => `${p.vx},${ys(p.m!.max)}`)
    const bottom = valid
      .slice()
      .reverse()
      .map((p) => `${p.vx},${ys(p.m!.min)}`)
    band = top.concat(bottom).join(" ")
    line = valid.map((p) => `${p.vx},${ys(p.m!.value)}`).join(" ")
  }
  const slotW = (R - L) / Math.max(n, 1)
  const hits = points.map((p) => ({
    i: p.i,
    x: Math.min(p.vx - slotW / 2, p.vx + slotW / 2),
    width: slotW,
  }))
  return { list, n, ys, points, valid, grid, band, line, hits, tickY: B + 24, tickSubY: B + 42 }
})

const hover = ref<number | null>(null)
const hoverPoint = computed(() => {
  if (hover.value === null) return null
  return geom.value.points.find((p) => p.i === hover.value) ?? null
})
const hoverPct = computed(() => {
  const p = hoverPoint.value
  return p ? (p.vx / W) * 100 : 50
})
const hoverTitle = computed(() => {
  const p = hoverPoint.value
  return p ? roundName(p.r.round, p.r.role) : ""
})

function outcomeMark(i: number): string {
  const r = geom.value.list[i]
  if (!r || !r.decision) return ""
  return r.decision.outcome === "keep" ? " ✓" : r.decision.outcome === "revert" ? " ↺" : ""
}
function tickColor(i: number): string {
  const r = geom.value.list[i]
  return r && (r.kept || r.round === "00") ? "var(--foreground)" : "var(--muted-foreground)"
}
function roundRoleTick(i: number): string {
  const r = geom.value.list[i]
  if (!r) return ""
  const role = r.role === "baseline" ? (locale.value === "ar" ? "أساس" : "baseline") : r.role === "candidate" ? (locale.value === "ar" ? "جولة" : "round") : r.role
  const m = String(r.round).match(/^(\d+)(r?)$/)
  return r.round === "00" ? role : `${role} ${m ? Number(m[1]) + (m[2] ?? "") : r.round}`
}
</script>

<template>
  <div v-if="!geom.points.length" class="rounded-2xl border border-dashed border-border p-10 text-center text-[13px] text-muted-foreground">
    {{ t("chartEmpty") }}
  </div>
  <div v-else class="relative" dir="ltr">
    <svg :viewBox="`0 0 ${W} ${H}`" class="block h-auto w-full overflow-visible" role="img" :aria-label="t('chartAria')">
      <defs>
        <linearGradient id="bandFill" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#ff7a1a" stop-opacity="0.2" />
          <stop offset="0.55" stop-color="#ff7a1a" stop-opacity="0.14" />
          <stop offset="1" stop-color="#ffb27a" stop-opacity="0.26" />
        </linearGradient>
        <linearGradient id="lineStroke" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#ff9a4d" />
          <stop offset="1" stop-color="#ff6a00" />
        </linearGradient>
      </defs>

      <g>
        <line
          v-for="g in geom.grid"
          :key="g.v"
          :x1="g.x1"
          :x2="g.x2"
          :y1="g.y"
          :y2="g.y"
          stroke="currentColor"
          class="text-border"
          stroke-width="1"
          stroke-dasharray="3 6"
        />
        <text
          v-for="g in geom.grid"
          :key="`l-${g.v}`"
          :x="g.labelX"
          :y="g.y + 4"
          :text-anchor="g.anchor"
          fill="var(--muted-foreground)"
          font-size="12"
          class="num"
        >
          {{ g.v }}
        </text>
      </g>

      <polygon v-if="geom.band" :points="geom.band" fill="url(#bandFill)" />
      <polyline
        v-if="geom.line"
        :points="geom.line"
        fill="none"
        stroke="url(#lineStroke)"
        stroke-width="3"
        stroke-linecap="round"
        stroke-linejoin="round"
      />

      <g v-for="p in geom.points" :key="p.r.round">
        <template v-if="p.m">
          <circle
            :cx="p.vx"
            :cy="geom.ys(p.m.value)"
            :r="p.r.kept || p.r.round === '00' ? 7 : 5.5"
            :fill="p.r.kept || p.r.round === '00' ? 'var(--primary)' : 'var(--card)'"
            stroke="var(--primary)"
            stroke-width="2.6"
            :class="hover === p.i ? 'drop-shadow-[0_0_10px_rgba(255,122,26,.65)]' : ''"
          />
          <text
            :x="p.vx"
            :y="geom.ys(p.m.value) - 16"
            text-anchor="middle"
            fill="var(--foreground)"
            font-size="13"
            font-weight="800"
            class="num"
          >
            {{ fmt(p.m.value) }}
          </text>
        </template>
        <text :x="p.vx" :y="geom.tickY" text-anchor="middle" :fill="tickColor(p.i)" font-size="13" font-weight="700">
          {{ roundTick(p.r.round) }}{{ outcomeMark(p.i) }}
        </text>
        <text :x="p.vx" :y="geom.tickSubY" text-anchor="middle" fill="var(--muted-foreground)" font-size="10.5" opacity="0.85">
          {{ roundRoleTick(p.i) }}
        </text>
      </g>

      <rect
        v-for="h in geom.hits"
        :key="`hit-${h.i}`"
        :x="h.x"
        :y="T - 10"
        :width="h.width"
        :height="B - T + 62"
        fill="transparent"
        class="cursor-crosshair"
        @mouseenter="hover = h.i"
        @mousemove="hover = h.i"
        @mouseleave="hover = null"
        @focus="hover = h.i"
        @blur="hover = null"
        tabindex="0"
        :aria-label="`${t('chartTooltipRound')} ${roundName(geom.list[h.i].round, geom.list[h.i].role)}`"
      />
    </svg>

    <div
      v-if="hoverPoint && hoverPoint.m"
      class="pointer-events-none absolute top-1 z-10 w-[212px] -translate-x-1/2 rounded-2xl border border-border bg-popover p-3.5 text-[12px] text-popover-foreground shadow-2xl"
      :style="{ left: `clamp(112px, ${hoverPct}%, calc(100% - 112px))` }"
      :dir="dir"
    >
      <p class="mb-2 text-[12.5px] font-extrabold">{{ hoverTitle }}</p>
      <div class="flex items-center justify-between gap-3 border-b border-border/70 pb-2">
        <span class="text-muted-foreground">{{ t("chartTooltipPanel") }}</span>
        <span class="num text-[15px] font-extrabold text-primary">{{ fmt(hoverPoint.m.value) }}</span>
      </div>
      <div class="mt-2 flex flex-col gap-1">
        <div v-for="s in hoverPoint.m.seats" :key="s.id" class="flex items-center justify-between gap-3">
          <span class="truncate text-[11.5px] text-muted-foreground">{{ s.label }}</span>
          <span class="num text-[12px] font-bold">{{ fmt(s.overall) }}</span>
        </div>
      </div>
    </div>

    <div class="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11.5px] text-muted-foreground" :dir="dir">
      <span class="inline-flex items-center gap-2">
        <span class="inline-block h-[3px] w-5 rounded-full bg-gradient-to-r from-[#ff9a4d] to-[#ff6a00]" />
        {{ t("chartLegendAvg") }}
      </span>
      <span class="inline-flex items-center gap-2">
        <span class="inline-block h-2.5 w-5 rounded bg-[rgba(255,122,26,0.22)]" />
        {{ t("chartLegendBand") }}
      </span>
      <span class="inline-flex items-center gap-1.5 opacity-80">
        <span class="num">✓</span> {{ locale === "ar" ? "مقبولة" : "kept" }}
        <span class="num ms-2">↺</span> {{ locale === "ar" ? "مرجّعة" : "reverted" }}
      </span>
    </div>
  </div>
</template>
