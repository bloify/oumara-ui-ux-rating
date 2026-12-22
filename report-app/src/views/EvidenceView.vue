<script setup lang="ts">
import { computed } from "vue"
import PageHeader from "@/components/PageHeader.vue"
import BehaviorPassCard from "@/components/BehaviorPassCard.vue"
import QualityReview from "@/components/QualityReview.vue"
import MeasuredEvidence from "@/components/MeasuredEvidence.vue"
import EvidenceExtras from "@/components/EvidenceExtras.vue"
import { useI18n } from "@/lib/i18n"
import { compact } from "@/lib/viewMode"
import { report, roundByNo } from "@/lib/report"

const { t } = useI18n()
const data = report!
const round = computed(() => roundByNo(data, data.lastRound) ?? data.rounds[data.rounds.length - 1] ?? null)

const bpLabel = computed(() => {
  const bp = round.value?.behavior
  const optional = data.meta.requireBehaviorPass === false
  if (bp?.status === "pass") return t("bpPass")
  if (bp?.status === "fail") return t("bpFail")
  return optional ? t("bpMissingOptional") : t("bpMissing")
})

const measuredInfo = computed(() => {
  const measured = round.value?.measured ?? {}
  const kinds = Object.keys(measured)
  let issues = 0
  for (const env of Object.values(measured)) {
    const checks = Array.isArray(env?.data?.checks) ? env.data.checks : []
    const measurements = Array.isArray(env?.data?.measurements) ? env.data.measurements : []
    issues += checks.filter((c: { result?: string }) => !["pass", "na"].includes(String(c.result || "").toLowerCase())).length
    issues += measurements.filter((m: { pass?: boolean }) => m.pass === false).length
  }
  return { kinds: kinds.length, issues }
})
</script>

<template>
  <div class="animate-fade">
    <PageHeader :title="t('evidenceTitle')" :subtitle="t('evidenceSubtitle')" :eyebrow="t('navEvidence')" />

    <div v-if="compact" class="surface rounded-xl p-5 sm:p-6">
      <p class="text-xs text-muted-foreground">{{ t("compactBanner") }}</p>
      <div class="mt-4 grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3">
        <div class="bg-card p-4">
          <p class="text-[11.5px] font-semibold text-muted-foreground">{{ t("behaviorPassLabel", { status: bpLabel }) }}</p>
          <p class="mt-2">
            <span class="inline-flex items-center rounded-md px-2 py-0.5 text-[11.5px] font-semibold" :class="round?.behavior?.status === 'pass' ? 'tone-good' : 'tone-muted'">
              {{ round?.behavior?.status === "pass" ? t("bpPass") : "—" }}
            </span>
          </p>
          <p v-if="round?.behavior?.summary" class="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{{ round.behavior.summary }}</p>
        </div>
        <div class="bg-card p-4">
          <p class="text-[11.5px] font-semibold text-muted-foreground">{{ t("overviewQualityTitle") }}</p>
          <template v-if="round?.gate">
            <p class="num mt-2 text-2xl font-bold leading-none text-foreground" dir="ltr">{{ round.gate.critique.score }}<span class="text-xs font-medium text-muted-foreground"> / {{ round.gate.critique.maxScore }}</span></p>
            <p class="num mt-1 text-[11.5px] text-muted-foreground" dir="ltr">Audit {{ round.gate.audit.score }} / {{ round.gate.audit.maxScore }}</p>
          </template>
          <p v-else class="mt-2 text-[13px] text-muted-foreground">—</p>
        </div>
        <div class="bg-card p-4">
          <p class="text-[11.5px] font-semibold text-muted-foreground">{{ t("measuredTitle") }}</p>
          <p class="num mt-2 text-2xl font-bold leading-none text-foreground" dir="ltr">{{ measuredInfo.kinds }}</p>
          <p class="mt-1 text-[11.5px] text-muted-foreground">
            <span class="num font-semibold" :class="measuredInfo.issues ? 'text-[var(--bad)]' : 'text-foreground'">{{ measuredInfo.issues }}</span>
          </p>
        </div>
      </div>
      <EvidenceExtras class="mt-4" :compact="true" />
    </div>

    <div v-else class="flex flex-col gap-5">
      <BehaviorPassCard />
      <QualityReview />
      <MeasuredEvidence />
      <EvidenceExtras :compact="false" />
    </div>
  </div>
</template>
