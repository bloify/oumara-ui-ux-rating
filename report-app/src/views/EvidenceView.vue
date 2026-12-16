<script setup lang="ts">
import PageHeader from "@/components/PageHeader.vue"
import BehaviorPassCard from "@/components/BehaviorPassCard.vue"
import QualityReview from "@/components/QualityReview.vue"
import MeasuredEvidence from "@/components/MeasuredEvidence.vue"
import { useI18n } from "@/lib/i18n"

const { t } = useI18n()
</script>

<template>
  <div class="animate-fade">
    <PageHeader :title="t('evidenceTitle')" :subtitle="t('evidenceSubtitle')" :eyebrow="t('navEvidence')" />
    <div class="flex flex-col gap-5">
      <BehaviorPassCard />
      <QualityReview />
      <MeasuredEvidence />
    </div>
  </div>
</template>
