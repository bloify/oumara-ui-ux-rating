<script setup lang="ts">
import { computed } from "vue"
import { ArrowUp, ArrowDown, Check, RotateCcw, TriangleAlert } from "lucide-vue-next"
import { report, fmt, roundName } from "@/lib/report"
import { useI18n } from "@/lib/i18n"

const { t } = useI18n()
const data = report!
const items = computed(() => data.changelog ?? [])
</script>

<template>
  <div class="surface flex h-full flex-col rounded-xl p-5 sm:p-6">
    <h2 class="section-title">{{ t("changelogTitle") }}</h2>

    <div v-if="!items.length" class="mt-3 rounded-lg border border-border p-5 text-[12.5px] leading-relaxed text-muted-foreground">
      {{ t("changelogEmpty") }}
    </div>

    <div v-else class="mt-4 flex flex-col divide-y divide-border">
      <article v-for="item in items" :key="item.round" class="py-3.5 first:pt-0 last:pb-0">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-[13px] font-bold text-foreground">{{ roundName(item.round) }}</h3>
          <div class="flex flex-wrap items-center gap-1.5">
            <span v-if="item.headline !== null" class="rounded-md border border-border px-2 py-0.5 text-[11.5px] font-semibold text-muted-foreground">
              {{ t("changeScore", { score: fmt(item.headline) }) }}<template v-if="item.delta !== null && item.delta !== 0"> · <bdi class="num" dir="ltr">{{ item.delta > 0 ? "+" : "" }}{{ fmt(item.delta) }}</bdi></template>
            </span>
            <span class="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-semibold" :class="item.outcome === 'keep' ? 'tone-good' : 'tone-bad'">
              <Check v-if="item.outcome === 'keep'" class="size-3.5" :stroke-width="1.75" />
              <RotateCcw v-else class="size-3.5" :stroke-width="1.75" />
              {{ item.outcome === "keep" ? t("keptChip") : t("revertedChip") }}
            </span>
          </div>
        </div>

        <p v-if="item.changes" class="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-foreground">{{ item.changes }}</p>
        <p v-else class="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">{{ t("noChanges") }}</p>

        <p v-if="item.override" class="mt-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] font-semibold tone-warn">
          <TriangleAlert class="size-3.5" :stroke-width="1.75" /> {{ t("overrideNote") }}: {{ item.override.outcome }} — {{ item.override.reason }}
        </p>

        <p v-if="item.note" class="mt-2 whitespace-pre-line text-[12.5px] leading-relaxed text-muted-foreground">{{ item.note }}</p>

        <ul v-if="item.reasons?.length" class="mt-2.5 flex flex-col gap-1 border-t border-border pt-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
          <li v-for="(reason, i) in item.reasons" :key="i" class="flex items-start gap-1.5">
            <component :is="reason.startsWith('✘') ? ArrowDown : ArrowUp" class="mt-0.5 size-3.5 shrink-0 opacity-60" :stroke-width="1.75" />
            <span>{{ reason }}</span>
          </li>
        </ul>
      </article>
    </div>
  </div>
</template>
