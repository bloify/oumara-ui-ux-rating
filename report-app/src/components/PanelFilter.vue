<script setup lang="ts">
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/vue/segmented-control"
import { useI18n } from "@/lib/i18n"

const { t } = useI18n()
const model = defineModel<string>("value", { default: "all" })
</script>

<template>
  <div class="seg-wrap">
    <SegmentedControl v-model:value="model" :aria-label="t('panelFilterAria')">
      <SegmentedControlIndicator />
      <SegmentedControlItem value="all">{{ t("panelAll") }}</SegmentedControlItem>
      <SegmentedControlItem value="image">{{ t("panelImage") }}</SegmentedControlItem>
      <SegmentedControlItem value="skill">{{ t("panelSkill") }}</SegmentedControlItem>
    </SegmentedControl>
  </div>
</template>

<style scoped>
.seg-wrap {
  display: inline-flex;
  max-width: 100%;
}
:deep([data-slot="segmented-control"]) {
  position: relative;
  display: inline-flex;
  isolation: isolate;
  gap: 2px;
  padding: 4px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--muted) 50%, transparent);
  max-width: 100%;
  overflow-x: auto;
}
:deep([data-slot="segmented-control-indicator"]) {
  position: absolute;
  z-index: 0;
  top: var(--segmented-control-indicator-top);
  left: var(--segmented-control-indicator-left);
  width: var(--segmented-control-indicator-width);
  height: var(--segmented-control-indicator-height);
  border-radius: 10px;
  background: var(--primary);
  box-shadow: 0 6px 16px rgba(255, 122, 26, 0.28);
  transition:
    top 0.22s cubic-bezier(0.22, 1, 0.36, 1),
    left 0.22s cubic-bezier(0.22, 1, 0.36, 1),
    width 0.22s cubic-bezier(0.22, 1, 0.36, 1),
    height 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}
:deep([data-slot="segmented-control-indicator"][data-activation-direction="none"]) {
  transition: none;
}
:deep([data-slot="segmented-control-item"]) {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  border: 0;
  background: transparent;
  border-radius: 10px;
  padding: 10px 14px;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.5;
  color: var(--muted-foreground);
  cursor: pointer;
  white-space: nowrap;
  outline: none;
  transition: color 0.18s ease;
}
:deep([data-slot="segmented-control-item"][data-checked]) {
  color: var(--primary-foreground);
}
:deep([data-slot="segmented-control-item"]:focus-visible) {
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ring) 55%, transparent);
}
</style>
