<script setup lang="ts">
import { useRoute } from "vue-router"
import { LayoutDashboard, Images, Gavel, ClipboardCheck, ClipboardList, Settings2, Sparkles, CircleDot } from "lucide-vue-next"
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
  <div class="flex h-full flex-col gap-6 p-5">
    <RouterLink to="/" class="group flex w-fit items-center gap-3 rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" @click="emit('navigate')">
      <span
        class="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#ff9a4d] to-[#f96a00] text-[#1a0c02] shadow-[0_10px_28px_rgba(249,106,0,0.35)]"
      >
        <Sparkles class="size-5" />
      </span>
      <span class="flex min-w-0 flex-col leading-tight">
        <span class="text-base font-extrabold tracking-[0.14em] text-foreground">OUMARA</span>
        <span class="truncate text-xs font-medium text-muted-foreground">{{ t("appTag") }}</span>
      </span>
    </RouterLink>

    <nav :aria-label="t('mainNav')" class="flex flex-col gap-1.5">
      <RouterLink
        v-for="item in items"
        :key="item.to"
        :to="item.to"
        :aria-current="isActive(item.to) ? 'page' : undefined"
        class="group flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors duration-200 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        :class="
          isActive(item.to)
            ? 'bg-[var(--brand-soft)] text-primary ring-1 ring-inset ring-[var(--brand-border)]'
            : 'text-muted-foreground hover:bg-accent hover:text-foreground'
        "
        @click="emit('navigate')"
      >
        <component :is="item.icon" class="size-[18px] shrink-0" :class="isActive(item.to) ? 'text-primary' : ''" />
        <span class="truncate">{{ t(item.key) }}</span>
      </RouterLink>
    </nav>

    <div class="mt-auto flex flex-col gap-3">
      <div v-if="report" class="rounded-2xl border border-border/80 bg-muted/40 p-4">
        <div class="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
          <CircleDot class="size-3.5 text-primary" />
          <span>{{ t("statCurrentScore") }}</span>
        </div>
        <div class="mt-1 flex items-baseline gap-2">
          <span class="num text-3xl font-extrabold text-primary">{{ fmt(report.meta.achieved || report.lastRound ? (report.rounds.find((r) => r.round === report!.lastRound)?.headline ?? null) : null) }}</span>
          <span class="num text-xs text-muted-foreground">/ 10</span>
        </div>
        <div class="mt-1 truncate text-xs text-muted-foreground">
          {{ report.meta.slug }} · {{ report.meta.panel === "dual" ? t("panelImageShort") + " + " + t("panelSkillShort") : report.meta.panel === "image" ? t("panelImageShort") : t("panelSkillShort") }}
        </div>
      </div>
      <p class="text-xs leading-relaxed text-muted-foreground">{{ t("footerTech") }}</p>
    </div>
  </div>
</template>
