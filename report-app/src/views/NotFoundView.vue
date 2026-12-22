<script setup lang="ts">
import { ArrowRight, ArrowLeft } from "lucide-vue-next"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n"

const { t, dir } = useI18n()
</script>

<template>
  <div class="grid min-h-[55vh] place-items-center">
    <div class="surface w-full max-w-md rounded-xl p-6 text-center sm:p-8">
      <h1 class="text-[26px] font-bold leading-tight text-foreground">{{ t("notFoundTitle") }}</h1>
      <p class="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">{{ t("notFoundBody") }}</p>
      <Button as-child class="mt-5 min-h-11 rounded-lg px-4 text-[13px] font-semibold">
        <RouterLink to="/" class="inline-flex items-center gap-2">
          <component :is="dir === 'rtl' ? ArrowRight : ArrowLeft" class="size-4" :stroke-width="1.75" />
          {{ t("goHome") }}
        </RouterLink>
      </Button>
    </div>
  </div>
</template>
