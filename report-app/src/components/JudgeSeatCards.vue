<script setup lang="ts">
import { computed } from "vue"
import { Bot, Sparkles, ArrowUpRight, ArrowDownRight, Minus } from "lucide-vue-next"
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
  <div class="grid gap-3 sm:grid-cols-2">
    <article
      v-for="card in cards"
      :key="card.seat.id"
      class="group rounded-2xl border border-border/80 bg-muted/20 p-4 transition-colors duration-200 hover:border-[var(--brand-border)]"
    >
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h3 class="truncate text-sm font-extrabold">{{ card.seat.label }}</h3>
          <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold" :class="card.seat.kind === 'image' ? 'tone-brand' : 'tone-good'">
              <Bot v-if="card.seat.kind === 'image'" class="size-3" />
              <Sparkles v-else class="size-3" />
              {{ kindName(card.seat.kind) }}
            </span>
            <span v-if="card.seat.maker" class="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">{{ card.seat.maker }}</span>
          </div>
        </div>
        <span v-if="card.seat.model" class="num max-w-[46%] truncate text-end text-xs text-muted-foreground/80" dir="ltr">{{ card.seat.model }}</span>
      </div>

      <div v-if="card.skills.length" class="mt-2.5 flex flex-wrap gap-1">
        <span v-for="skill in card.skills" :key="skill" class="rounded-md border border-border px-1.5 py-0.5 font-mono text-xs text-muted-foreground" dir="ltr">{{ skill }}</span>
      </div>

      <div class="mt-4 flex items-center justify-between gap-2">
        <div class="flex items-baseline gap-2" dir="ltr">
          <span class="num text-xl font-bold text-muted-foreground/85">{{ fmt(card.a) }}</span>
          <span class="text-muted-foreground/40">→</span>
          <span class="num text-[32px] font-extrabold leading-none text-primary">{{ fmt(card.b) }}</span>
        </div>
        <span
          v-if="card.d !== null"
          class="num inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold"
          :class="card.d > 0 ? 'tone-good' : card.d < 0 ? 'tone-bad' : 'tone-muted'"
          dir="ltr"
        >
          <ArrowUpRight v-if="card.d > 0" class="size-3" />
          <ArrowDownRight v-else-if="card.d < 0" class="size-3" />
          <Minus v-else class="size-3" />
          {{ card.d > 0 ? "+" : "" }}{{ fmt(card.d) }}
        </span>
      </div>
    </article>
  </div>
</template>
