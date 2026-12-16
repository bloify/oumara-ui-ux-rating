<script setup lang="ts">
import { computed } from "vue"
import { Check, X, Minus, ShieldCheck, ClipboardCheck } from "lucide-vue-next"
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
  <section class="surface rounded-2xl p-5 sm:p-6">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="flex items-center gap-2 text-base font-extrabold">
          <ClipboardCheck class="size-4.5 text-primary" />
          {{ t("behaviorTitle") }}
        </h2>
        <p class="mt-1.5 max-w-3xl text-xs leading-relaxed text-muted-foreground">{{ t("behaviorSub") }}</p>
      </div>
      <span v-if="round && behavior" class="rounded-full px-2.5 py-1 text-xs font-bold tone-brand">{{ roundName(round.round, round.role) }}</span>
    </div>

    <div v-if="!behavior" class="mt-5 rounded-xl border border-dashed border-border p-7 text-center text-sm text-muted-foreground">
      {{ t("behaviorEmpty") }}
    </div>

    <div v-else class="mt-5 flex flex-col gap-4">
      <div class="flex flex-wrap items-center gap-2">
        <span class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold" :class="isPass ? 'tone-good' : 'tone-bad'">
          <component :is="isPass ? ShieldCheck : X" class="size-3.5" />
          {{ isPass ? t("bpPass") : behavior.status === "fail" ? t("bpFail") : behavior.status || t("bpMissing") }}
        </span>
        <span v-if="behavior.by || behavior.checkedAt" class="text-xs text-muted-foreground">
          <span dir="ltr">{{ behavior.by || "agent" }}</span> · <span dir="ltr">{{ prettyDate(behavior.checkedAt) }}</span>
        </span>
      </div>

      <p v-if="behavior.summary" class="rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5 text-sm leading-relaxed">
        <span class="font-bold text-foreground">{{ t("behaviorSummaryLabel") }}</span>
        <span dir="auto">{{ behavior.summary }}</span>
      </p>

      <div v-if="checks.length" class="overflow-x-auto rounded-xl border border-border/75">
        <ul class="divide-y divide-border/60 sm:hidden">
          <li v-for="(c, i) in checks" :key="i" class="flex flex-col gap-2 p-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="rounded-md border border-border px-1.5 py-0.5 font-mono text-xs text-muted-foreground" dir="ltr">{{ c.area }}</span>
              <span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold" :class="resultClass(c.result)">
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
            <tr class="bg-muted/35 text-xs uppercase tracking-wide text-muted-foreground">
              <th class="px-3.5 py-2.5 text-start font-bold">{{ t("colArea") }}</th>
              <th class="px-3.5 py-2.5 text-start font-bold">{{ t("colCheck") }}</th>
              <th class="px-3.5 py-2.5 text-start font-bold">{{ t("colResult") }}</th>
              <th class="px-3.5 py-2.5 text-start font-bold">{{ t("colEvidence") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(c, i) in checks" :key="i" class="border-t border-border/60 align-top">
              <td class="px-3.5 py-2.5">
                <span class="rounded-md border border-border px-1.5 py-0.5 font-mono text-xs text-muted-foreground" dir="ltr">{{ c.area }}</span>
              </td>
              <td class="px-3.5 py-2.5 font-medium leading-relaxed" dir="auto">{{ c.item }}</td>
              <td class="whitespace-nowrap px-3.5 py-2.5">
                <span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold" :class="resultClass(c.result)">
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
      <div v-else class="rounded-xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground">{{ t("checksEmpty") }}</div>

      <p class="text-xs text-muted-foreground">
        {{ t("behaviorFoot") }}<template v-if="data.meta.requireBehaviorPass === false"> {{ t("optionalInConfig") }}</template>
      </p>
    </div>
  </section>
</template>
