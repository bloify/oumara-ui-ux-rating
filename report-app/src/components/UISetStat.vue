<script setup lang="ts">
import { theme } from "@/lib/theme"

defineProps<{
  label: string
  value: string
  change?: string
  direction?: "up" | "down"
  period?: string
  description?: string
  trend?: number[]
}>()

const keyStyle = {
  "--uiset-key-l": "0.68",
  "--uiset-key-c": "0.19",
  "--uiset-key-h": "48",
}
</script>

<template>
  <div class="uiset-island h-full rounded-2xl border border-border/80 bg-card/70 p-4 shadow-[0_10px_30px_rgba(0,0,0,0.12)] transition-colors duration-200 hover:border-[var(--brand-border)]">
    <uiset-root skin="base" :theme="theme" data-key :style="keyStyle">
      <uiset-stat
        :label="label"
        :value="value"
        :change="change"
        :direction="direction"
        :period="period"
        :description="description"
        :trend="trend?.length ? trend.join(',') : undefined"
      />
    </uiset-root>
  </div>
</template>
