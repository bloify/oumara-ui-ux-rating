<script setup lang="ts">
import { useRoute } from "vue-router"
import { LayoutDashboard, Images, Gavel, ClipboardCheck, ClipboardList, Settings2 } from "lucide-vue-next"
import { useI18n } from "@/lib/i18n"
import { report, fmt } from "@/lib/report"

const route = useRoute()
const { t } = useI18n()

const items = [
  { to: "/", key: "navOverview", icon: LayoutDashboard },
  { to: "/gallery", key: "navGallery", icon: Images },
  { to: "/judges", key: "navJudges", icon: Gavel },
  { to: "/evidence", key: "navEvidence", icon: ClipboardCheck },
  { to: "/review", key: "navReview", icon: ClipboardList },
  { to: "/setup", key: "navSetup", icon: Settings2 },
]

function isActive(to: string): boolean {
  return route.path === to
}

const emit = defineEmits<{ (e: "navigate"): void }>()
</script>

<template>
  <div class="flex h-full flex-col gap-7 p-4">
    <RouterLink to="/" class="group flex w-fit flex-col gap-0.5 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" @click="emit('navigate')">
      <span class="text-[17px] font-bold leading-none tracking-[0.14em] text-foreground">OUMARA</span>
      <span class="text-[11.5px] font-medium leading-snug text-muted-foreground">{{ t("appTag") }}</span>
    </RouterLink>

    <nav :aria-label="t('mainNav')" class="flex flex-col gap-0.5">
      <RouterLink
        v-for="item in items"
        :key="item.to"
        :to="item.to"
        :aria-current="isActive(item.to) ? 'page' : undefined"
        class="group relative flex min-h-11 items-center gap-2.5 rounded-md px-3 py-2 text-[13.5px] font-medium transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        :class="
          isActive(item.to)
            ? 'bg-accent font-semibold text-foreground before:absolute before:inset-y-2 before:start-0 before:w-0.5 before:rounded-full before:bg-primary'
            : 'text-muted-foreground hover:bg-accent hover:text-foreground'
        "
        @click="emit('navigate')"
      >
        <component :is="item.icon" class="size-4 shrink-0" :stroke-width="1.75" :class="isActive(item.to) ? 'text-foreground' : 'text-muted-foreground'" />
        <span class="truncate">{{ t(item.key) }}</span>
      </RouterLink>
    </nav>

    <div class="mt-auto flex flex-col gap-4">
      <div v-if="report" class="rounded-lg border border-border bg-[var(--surface-2)] p-3.5">
        <div class="eyebrow">{{ t("statCurrentScore") }}</div>
        <div class="mt-1.5 flex items-baseline gap-1.5">
          <span class="num text-[26px] font-bold leading-none text-foreground">{{ fmt(report.meta.achieved || report.lastRound ? (report.rounds.find((r) => r.round === report!.lastRound)?.headline ?? null) : null) }}</span>
          <span class="num text-xs text-muted-foreground">/ 10</span>
        </div>
        <div class="mt-2 truncate text-xs text-muted-foreground" dir="auto">
          {{ report.meta.slug }} · {{ report.meta.panel === "dual" ? t("panelImageShort") + " + " + t("panelSkillShort") : report.meta.panel === "image" ? t("panelImageShort") : t("panelSkillShort") }}
        </div>
      </div>
      <p class="text-[11.5px] leading-relaxed text-muted-foreground">{{ t("footerTech") }}</p>
    </div>
  </div>
</template>
