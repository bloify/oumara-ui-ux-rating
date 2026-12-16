<script setup lang="ts">
import { computed } from "vue"
import { ArrowUpRight, ArrowDownRight, Check, RotateCcw, TriangleAlert } from "lucide-vue-next"
import { report, fmt, roundName } from "@/lib/report"
import { useI18n } from "@/lib/i18n"

const { t } = useI18n()
const data = report!
const items = computed(() => data.changelog ?? [])
</script>

<template>
  <div class="surface flex h-full flex-col rounded-2xl p-5">
    <h2 class="text-[15px] font-extrabold">{{ t("changelogTitle") }}</h2>

    <div v-if="!items.length" class="mt-3 rounded-xl border border-dashed border-border p-5 text-[12.5px] leading-relaxed text-muted-foreground">
      {{ t("changelogEmpty") }}
    </div>

    <div v-else class="mt-4 flex flex-col gap-3">
      <article v-for="item in items" :key="item.round" class="rounded-xl border border-border/75 bg-muted/15 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-[13px] font-extrabold">{{ roundName(item.round) }}</h3>
          <div class="flex flex-wrap items-center gap-1.5">
            <span v-if="item.headline !== null" class="rounded-full border border-border px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
              {{ t("changeScore", { score: fmt(item.headline) }) }}<template v-if="item.delta !== null && item.delta !== 0"> · <bdi class="num" dir="ltr">{{ item.delta > 0 ? "+" : "" }}{{ fmt(item.delta) }}</bdi></template>
            </span>
            <span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold" :class="item.outcome === 'keep' ? 'tone-good' : 'tone-bad'">
              <Check v-if="item.outcome === 'keep'" class="size-3" />
              <RotateCcw v-else class="size-3" />
              {{ item.outcome === "keep" ? t("keptChip") : t("revertedChip") }}
            </span>
          </div>
        </div>

        <p v-if="item.changes" class="mt-2 whitespace-pre-line text-[12.5px] leading-relaxed text-foreground/90">{{ item.changes }}</p>
        <p v-else class="mt-2 text-[12px] text-muted-foreground">{{ t("noChanges") }}</p>

        <p v-if="item.override" class="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold tone-warn">
          <TriangleAlert class="size-3.5" /> {{ t("overrideNote") }}: {{ item.override.outcome }} — {{ item.override.reason }}
        </p>

        <p v-if="item.note" class="mt-2 whitespace-pre-line text-[11.5px] leading-relaxed text-muted-foreground">{{ item.note }}</p>

        <ul v-if="item.reasons?.length" class="mt-2.5 flex flex-col gap-1 border-t border-dashed border-border/60 pt-2.5 text-[11px] leading-relaxed text-muted-foreground">
          <li v-for="(reason, i) in item.reasons" :key="i" class="flex items-start gap-1.5">
            <component :is="reason.startsWith('✘') ? ArrowDownRight : reason.startsWith('✔') ? ArrowUpRight : ArrowUpRight" class="mt-0.5 size-3 shrink-0 opacity-60" />
            <span>{{ reason }}</span>
          </li>
        </ul>
      </article>
    </div>
  </div>
</template>
