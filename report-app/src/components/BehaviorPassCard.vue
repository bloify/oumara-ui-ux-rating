<script setup lang="ts">
import { computed } from "vue"
import { Check, X, Minus, ShieldCheck } from "lucide-vue-next"
import { report, roundName, latestRoundWith } from "@/lib/report"
import { useI18n } from "@/lib/i18n"
import type { BehaviorPass } from "@/lib/report"

const { t, locale } = useI18n()
const data = report!

const found = computed(() => latestRoundWith<BehaviorPass>(data, (r) => r.behavior))
const behavior = computed(() => found.value?.value ?? null)
const round = computed(() => found.value?.round ?? null)
const checks = computed(() => (behavior.value?.checks ?? []).filter((c) => c && typeof c === "object"))
const isPass = computed(() => behavior.value?.status === "pass")

function resultLabel(r: string | undefined): string {
  if (r === "pass") return t("resPass")
  if (r === "fail") return t("resFail")
  if (r === "warn") return t("resWarn")
  return t("resNa")
}
function resultClass(r: string | undefined): string {
  if (r === "pass") return "tone-good"
  if (r === "fail") return "tone-bad"
  if (r === "warn") return "tone-warn"
  return "tone-muted"
}
const dateLocale = computed(() => (locale.value === "ar" ? "ar-EG" : "en-US"))
function prettyDate(v?: string): string {
  if (!v) return "—"
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString(dateLocale.value, { dateStyle: "medium", timeStyle: "short" })
}
</script>

<template>
  <section class="surface rounded-xl p-5 sm:p-6">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <h2 class="section-title">{{ t("behaviorTitle") }}</h2>
        <p class="section-desc mt-1.5 max-w-3xl">{{ t("behaviorSub") }}</p>
      </div>
      <span v-if="round && behavior" class="rounded-md px-2 py-0.5 text-[11.5px] font-semibold tone-brand">{{ roundName(round.round, round.role) }}</span>
    </div>

    <div v-if="!behavior" class="mt-5 rounded-lg border border-border p-6 text-center text-[13px] text-muted-foreground">
      {{ t("behaviorEmpty") }}
    </div>

    <div v-else class="mt-5 flex flex-col gap-4">
      <div class="flex flex-wrap items-center gap-2">
        <span class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-semibold" :class="isPass ? 'tone-good' : 'tone-bad'">
          <component :is="isPass ? ShieldCheck : X" class="size-3.5" :stroke-width="1.75" />
          {{ isPass ? t("bpPass") : behavior.status === "fail" ? t("bpFail") : behavior.status || t("bpMissing") }}
        </span>
        <span v-if="behavior.by || behavior.checkedAt" class="text-[11.5px] text-muted-foreground">
          <span class="num" dir="ltr">{{ behavior.by || "agent" }}</span> · <span class="num" dir="ltr">{{ prettyDate(behavior.checkedAt) }}</span>
        </span>
      </div>

      <p v-if="behavior.summary" class="border-t border-border pt-4 text-[13px] leading-relaxed">
        <span class="font-semibold text-foreground">{{ t("behaviorSummaryLabel") }}</span>
        <span dir="auto">{{ behavior.summary }}</span>
      </p>

      <div v-if="checks.length" class="overflow-x-auto rounded-lg border border-border">
        <ul class="divide-y divide-border sm:hidden">
          <li v-for="(c, i) in checks" :key="i" class="flex flex-col gap-2 p-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="ev-chip" dir="ltr">{{ c.area }}</span>
              <span class="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-semibold" :class="resultClass(c.result)">
                <Check v-if="c.result === 'pass'" class="size-3" />
                <X v-else-if="c.result === 'fail'" class="size-3" />
                <Minus v-else class="size-3" />
                {{ resultLabel(c.result) }}
              </span>
            </div>
            <p class="text-xs font-medium leading-relaxed" dir="auto">{{ c.item }}</p>
            <p class="text-xs leading-relaxed text-muted-foreground" dir="auto">{{ c.evidence || "—" }}</p>
          </li>
        </ul>
        <table class="hidden w-full min-w-[620px] border-collapse text-start text-xs sm:table">
          <thead>
            <tr class="bg-muted text-[11px] uppercase tracking-wide text-muted-foreground">
              <th class="px-3.5 py-2.5 text-start font-semibold">{{ t("colArea") }}</th>
              <th class="px-3.5 py-2.5 text-start font-semibold">{{ t("colCheck") }}</th>
              <th class="px-3.5 py-2.5 text-start font-semibold">{{ t("colResult") }}</th>
              <th class="px-3.5 py-2.5 text-start font-semibold">{{ t("colEvidence") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(c, i) in checks" :key="i" class="border-t border-border align-top">
              <td class="px-3.5 py-2.5">
                <span class="ev-chip" dir="ltr">{{ c.area }}</span>
              </td>
              <td class="px-3.5 py-2.5 font-medium leading-relaxed" dir="auto">{{ c.item }}</td>
              <td class="whitespace-nowrap px-3.5 py-2.5">
                <span class="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-semibold" :class="resultClass(c.result)">
                  <Check v-if="c.result === 'pass'" class="size-3" />
                  <X v-else-if="c.result === 'fail'" class="size-3" />
                  <Minus v-else class="size-3" />
                  {{ resultLabel(c.result) }}
                </span>
              </td>
              <td class="px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground" dir="auto">{{ c.evidence || "—" }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="rounded-lg border border-border p-5 text-center text-xs text-muted-foreground">{{ t("checksEmpty") }}</div>

      <p class="text-[11.5px] text-muted-foreground">
        {{ t("behaviorFoot") }}<template v-if="data.meta.requireBehaviorPass === false"> {{ t("optionalInConfig") }}</template>
      </p>
    </div>
  </section>
</template>
