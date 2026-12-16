<script setup lang="ts">
import { computed } from "vue"
import { report, fmt, roundByNo, roundName, criterionName, criterionMean } from "@/lib/report"
import { useI18n } from "@/lib/i18n"

const props = defineProps<{ panel: "all" | "image" | "skill" }>()
const { t, locale } = useI18n()
const data = report!

const first = roundByNo(data, data.firstRound)
const last = roundByNo(data, data.lastRound) || first

const rows = computed(() => {
  return data.criteria.map((c) => {
    const a = first ? criterionMean(first, c.key, props.panel, data) : null
    const b = last ? criterionMean(last, c.key, props.panel, data) : null
    const single = !first || !last || first.round === last.round || a === null || b === null
    const lo = a !== null && b !== null ? Math.min(a, b) : 0
    const hi = a !== null && b !== null ? Math.max(a, b) : 0
    return { key: c.key, name: criterionName(c), a, b, single, lo, hi }
  })
})

const firstLabel = computed(() => (first ? roundName(first.round, first.role) : ""))
const lastLabel = computed(() => (last ? roundName(last.round, last.role) : ""))
</script>

<template>
  <div class="flex flex-col">
    <div class="flex flex-col gap-1">
      <div
        v-for="row in rows"
        :key="row.key"
        class="grid grid-cols-[minmax(118px,180px)_1fr_92px] items-center gap-3 border-b border-dashed border-border/60 py-2.5 last:border-b-0 max-sm:grid-cols-[minmax(98px,1fr)_84px] max-sm:gap-x-2"
      >
        <div class="min-w-0 text-sm font-semibold leading-snug text-foreground">
          <span class="flex min-w-0 items-center gap-1.5" :title="row.name" :dir="locale === 'ar' ? 'rtl' : 'ltr'">
            <span class="truncate">{{ row.name }}</span>
            <span v-if="row.key === 'overall_look'" class="tone-brand shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none" dir="ltr">×2</span>
          </span>
          <span class="num block text-xs font-medium tracking-tight text-muted-foreground" dir="ltr">{{ row.key }}</span>
        </div>
        <div class="num relative h-6 max-sm:col-start-1 max-sm:row-start-2 max-sm:col-span-2" dir="ltr">
          <div class="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border" />
          <template v-if="row.a !== null && row.b !== null">
            <template v-if="!row.single">
              <div
                class="absolute top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-gradient-to-r from-[var(--chart-muted)] to-[var(--score-grad-b)]"
                :style="{ left: `${row.lo * 10}%`, width: `${(row.hi - row.lo) * 10}%` }"
              />
              <span
                class="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-[var(--chart-muted)]"
                :style="{ left: `${row.a * 10}%` }"
              />
              <span
                class="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary shadow-[0_0_0_4px_var(--glow-a)]"
                :style="{ left: `${row.b * 10}%` }"
              />
            </template>
            <span v-else class="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary" :style="{ left: `${row.b * 10}%` }" />
          </template>
        </div>
        <div class="whitespace-nowrap text-end text-xs font-bold text-muted-foreground" dir="ltr">
          <template v-if="row.a !== null && row.b !== null">
            <template v-if="!row.single">
              <span class="text-muted-foreground">{{ fmt(row.a) }}</span>
              <span class="mx-1 text-muted-foreground/50">→</span>
              <span class="text-primary">{{ fmt(row.b) }}</span>
            </template>
            <span v-else class="text-primary">{{ fmt(row.b) }}</span>
          </template>
          <span v-else>—</span>
        </div>
      </div>
    </div>
    <div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      <span>{{ t("dumbbellSub", { first: firstLabel, last: lastLabel }) }}</span>
      <span class="inline-flex items-center gap-3">
        <span class="inline-flex items-center gap-1.5"><i class="inline-block size-2.5 rounded-full bg-[var(--chart-muted)]" />{{ firstLabel }}</span>
        <span class="inline-flex items-center gap-1.5"><i class="inline-block size-2.5 rounded-full bg-primary" />{{ lastLabel }}</span>
      </span>
    </div>
  </div>
</template>
