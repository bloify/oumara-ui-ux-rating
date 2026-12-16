<script setup lang="ts">
import { Compass, ArrowRight, ArrowLeft } from "lucide-vue-next"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n"

const { t, dir } = useI18n()
</script>

<template>
  <div class="grid min-h-[55vh] place-items-center">
    <div class="surface w-full max-w-md rounded-3xl p-8 text-center">
      <div class="mx-auto grid size-14 place-items-center rounded-2xl bg-[var(--brand-soft)] text-primary">
        <Compass class="size-6" />
      </div>
      <h1 class="mt-4 text-2xl font-extrabold">{{ t("notFoundTitle") }}</h1>
      <p class="mt-2 text-[13px] text-muted-foreground">{{ t("notFoundBody") }}</p>
      <Button as-child class="mt-5 h-10 rounded-xl px-4 font-bold">
        <RouterLink to="/" class="inline-flex items-center gap-2">
          <component :is="dir === 'rtl' ? ArrowRight : ArrowLeft" class="size-4" />
          {{ t("goHome") }}
        </RouterLink>
      </Button>
    </div>
  </div>
</template>
