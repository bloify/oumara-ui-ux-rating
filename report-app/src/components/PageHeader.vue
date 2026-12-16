<script setup lang="ts">
defineProps<{ title: string; subtitle?: string; eyebrow?: string }>()
</script>

<template>
  <div class="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
    <div class="min-w-0">
      <p v-if="eyebrow" class="mb-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-primary">{{ eyebrow }}</p>
      <h1 class="text-2xl font-extrabold tracking-tight text-foreground sm:text-[30px] sm:leading-tight">{{ title }}</h1>
      <p v-if="subtitle" class="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-muted-foreground">{{ subtitle }}</p>
    </div>
    <div v-if="$slots.actions" class="flex shrink-0 flex-wrap items-center gap-2">
      <slot name="actions" />
    </div>
  </div>
</template>
