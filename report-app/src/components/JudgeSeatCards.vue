<script setup lang="ts">
import { computed } from "vue"
import { ArrowUp, ArrowDown, Minus } from "lucide-vue-next"
import { report, fmt, roundByNo, kindName } from "@/lib/report"

const props = withDefaults(defineProps<{ panel?: "all" | "image" | "skill" }>(), { panel: "all" })

const data = report!
const first = roundByNo(data, data.firstRound)
const last = roundByNo(data, data.lastRound) || first

const cards = computed(() => {
  const seats = props.panel === "all" ? data.seats : data.seats.filter((seat) => seat.kind === props.panel)
  return seats.map((seat) => {
    const fs = first?.summary?.seats?.find((s) => s.id === seat.id)
    const ls = last?.summary?.seats?.find((s) => s.id === seat.id)
    const a = fs?.overall ?? null
    const b = ls?.overall ?? null
    const d = a !== null && b !== null ? Math.round((b - a) * 100) / 100 : null
    const skills = ls?.skills?.length ? ls.skills : (seat.skills || [])
    return { seat, a, b, d, skills }
  })
})
</script>

<template>
  <div class="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2">
    <div v-for="card in cards" :key="card.seat.id" class="bg-card p-4">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h3 class="truncate text-[13.5px] font-semibold text-foreground">{{ card.seat.label }}</h3>
          <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span class="inline-flex items-center rounded-md px-2 py-0.5 text-[11.5px] font-semibold" :class="card.seat.kind === 'image' ? 'tone-brand' : 'tone-good'">
              {{ kindName(card.seat.kind) }}
            </span>
            <span v-if="card.seat.maker" class="rounded-md border border-border px-2 py-0.5 text-[11.5px] text-muted-foreground">{{ card.seat.maker }}</span>
          </div>
        </div>
        <span v-if="card.seat.model" class="num max-w-[46%] truncate text-end text-xs text-muted-foreground" dir="ltr">{{ card.seat.model }}</span>
      </div>

      <div v-if="card.skills.length" class="mt-2.5 flex flex-wrap gap-1">
        <span v-for="skill in card.skills" :key="skill" class="ev-chip" dir="ltr">{{ skill }}</span>
      </div>

      <div class="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
        <div class="flex items-baseline gap-2" dir="ltr">
          <span class="num text-lg font-semibold text-muted-foreground">{{ fmt(card.a) }}</span>
          <span class="text-muted-foreground">→</span>
          <span class="num text-2xl font-bold leading-none text-foreground">{{ fmt(card.b) }}</span>
        </div>
        <span
          v-if="card.d !== null"
          class="num inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-semibold"
          :class="card.d > 0 ? 'tone-good' : card.d < 0 ? 'tone-bad' : 'tone-muted'"
          dir="ltr"
        >
          <ArrowUp v-if="card.d > 0" class="size-3" />
          <ArrowDown v-else-if="card.d < 0" class="size-3" />
          <Minus v-else class="size-3" />
          {{ card.d > 0 ? "+" : "" }}{{ fmt(card.d) }}
        </span>
      </div>
    </div>
  </div>
</template>
