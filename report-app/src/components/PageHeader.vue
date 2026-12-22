<script setup lang="ts">
defineProps<{ title: string; subtitle?: string; eyebrow?: string }>()
</script>

<template>
  <header class="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 sm:mb-9">
    <div class="min-w-0 max-w-3xl">
      <p v-if="eyebrow && eyebrow !== title" class="eyebrow mb-2">{{ eyebrow }}</p>
      <h1 class="text-[26px] font-bold leading-[1.2] text-foreground sm:text-[30px]">{{ title }}</h1>
      <p v-if="subtitle" class="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-muted-foreground">{{ subtitle }}</p>
    </div>
    <div v-if="$slots.actions" class="flex shrink-0 flex-wrap items-center gap-2">
      <slot name="actions" />
    </div>
  </header>
</template>
