<script setup lang="ts">
import { computed, ref, watchEffect } from "vue"
import { useRoute } from "vue-router"
import { Languages, Menu, Moon, Sun, Check, Minimize2, Maximize2 } from "lucide-vue-next"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import AppSidebar from "@/components/AppSidebar.vue"
import { useI18n } from "@/lib/i18n"
import { theme, toggleTheme } from "@/lib/theme"
import { PRIMARY_FILTER_MATRIX } from "@/lib/forced-dark"
import { report, formatDateTime } from "@/lib/report"
import { compact, toggleCompact } from "@/lib/viewMode"

const route = useRoute()
const { locale, dir, t, setLocale } = useI18n()

const currentTitle = computed(() => t(String(route.meta.navKey ?? "appTag")))
const themeLabel = computed(() => (theme.value === "dark" ? t("themeLight") : t("themeDark")))
const sheetSide = computed(() => (dir.value === "rtl" ? "right" : "left"))
const mobileOpen = ref(false)

// On mobile the sheet opens over the brand; focus the close button instead of the brand link
// so the first thing keyboard/screen-reader users reach is the way out.
function onSheetOpenFocus(ev: Event) {
  const root = ev.currentTarget as HTMLElement | null
  const close = root?.querySelector<HTMLElement>('[data-slot="sheet-close"]')
  if (close) {
    ev.preventDefault()
    close.focus({ preventScroll: true })
  }
}

watchEffect(() => {
  const base = report?.meta.title ? `${report.meta.title} · ` : ""
  document.title = `${base}OUMARA — ${t("appTag")}`
})

if (!report) {
  document.documentElement.dataset.theme = theme.value
}

function skipToMain() {
  const el = document.getElementById("main")
  if (!el) return
  el.focus({ preventScroll: true })
  el.scrollIntoView({ block: "start" })
}
</script>

<template>
  <svg aria-hidden="true" focusable="false" width="0" height="0" style="position: absolute">
    <filter id="oumara-primary" color-interpolation-filters="sRGB" x="0" y="0" width="1" height="1">
      <feColorMatrix :values="PRIMARY_FILTER_MATRIX" />
    </filter>
  </svg>
  <a href="#main" class="skip-link no-print" @click.prevent="skipToMain">{{ t("skipToContent") }}</a>
  <TooltipProvider :delay-duration="200">
    <div v-if="!report" class="grid min-h-screen place-items-center p-6" dir="rtl">
      <div class="surface w-full max-w-lg rounded-xl p-8 text-center">
        <p class="eyebrow mb-3">OUMARA</p>
        <h1 class="text-2xl font-bold">{{ t("missingDataTitle") }}</h1>
        <p class="mt-2 text-sm text-muted-foreground">{{ t("missingDataBody") }}</p>
      </div>
    </div>

    <div v-else class="min-h-screen text-foreground">
      <aside
        class="no-print fixed inset-y-0 start-0 z-30 hidden w-64 border-e border-sidebar-border bg-sidebar text-sidebar-foreground lg:block"
      >
        <AppSidebar />
      </aside>

      <div class="flex min-h-screen flex-col lg:ps-64">
        <header
          class="no-print sticky top-0 z-20 border-b border-border bg-background"
          style="padding-top: env(safe-area-inset-top, 0px)"
        >
          <div class="mx-auto flex h-[60px] w-full max-w-[1320px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
            <div class="flex min-w-0 items-center gap-2.5">
              <Sheet v-model:open="mobileOpen">
                <SheetTrigger as-child>
                  <Button variant="outline" size="icon" class="size-11 rounded-lg lg:hidden" :aria-label="t('openMenu')">
                    <Menu class="size-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent :side="sheetSide" class="w-[280px] p-0 pb-[env(safe-area-inset-bottom,0px)] sm:max-w-[300px]" :close-label="t('closeMenu')" @open-auto-focus="onSheetOpenFocus">
                  <SheetTitle class="sr-only">OUMARA</SheetTitle>
                  <SheetDescription class="sr-only">{{ t("mainNav") }}</SheetDescription>
                  <AppSidebar @navigate="mobileOpen = false" />
                </SheetContent>
              </Sheet>
              <div class="flex min-w-0 items-center gap-2 text-[13px] font-medium text-muted-foreground">
                <span class="num hidden text-[11px] font-semibold tracking-[0.1em] text-muted-foreground sm:inline">OUMARA</span>
                <span class="hidden text-muted-foreground sm:inline">/</span>
                <span class="truncate text-foreground">{{ currentTitle }}</span>
              </div>
            </div>

            <div class="flex items-center gap-1.5 sm:gap-2">
              <Tooltip>
                <TooltipTrigger as-child>
                  <Button
                    variant="outline"
                    size="sm"
                    class="h-11 min-w-11 shrink-0 gap-2 rounded-lg px-2.5 sm:px-3"
                    :aria-pressed="compact"
                    :aria-label="compact ? t('compactOffHint') : t('compactOnHint')"
                    @click="toggleCompact"
                  >
                    <Minimize2 v-if="compact" class="size-4" />
                    <Maximize2 v-else class="size-4" />
                    <span class="hidden text-xs font-semibold md:inline">{{ compact ? t("compactOff") : t("compactOn") }}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{{ compact ? t("compactOffHint") : t("compactOnHint") }}</TooltipContent>
              </Tooltip>

              <DropdownMenu>
                <DropdownMenuTrigger as-child>
                  <Button variant="outline" size="sm" class="h-11 shrink-0 gap-2 rounded-lg px-2.5 sm:px-3" :aria-label="`${locale === 'ar' ? 'العربية' : 'English'} — ${t('switchLangAria')}`">
                    <Languages class="size-4" />
                    <span class="text-xs font-semibold">{{ locale === "ar" ? "العربية" : "English" }}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" class="w-44 rounded-lg">
                  <DropdownMenuLabel class="text-xs text-muted-foreground">
                    {{ locale === "ar" ? "لغة التقرير" : "Report language" }}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem class="cursor-pointer gap-2 rounded-md" @click="setLocale('ar')">
                    <span class="flex-1 font-semibold">العربية</span>
                    <span class="text-xs text-muted-foreground">RTL</span>
                    <Check v-if="locale === 'ar'" class="size-4 text-primary" />
                  </DropdownMenuItem>
                  <DropdownMenuItem class="cursor-pointer gap-2 rounded-md" @click="setLocale('en')">
                    <span class="flex-1 font-semibold">English</span>
                    <span class="text-xs text-muted-foreground">LTR</span>
                    <Check v-if="locale === 'en'" class="size-4 text-primary" />
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Tooltip>
                <TooltipTrigger as-child>
                  <Button
                    variant="outline"
                    size="icon"
                    class="size-11 rounded-lg"
                    :aria-label="themeLabel"
                    @click="toggleTheme"
                  >
                    <Sun v-if="theme === 'dark'" class="size-5" />
                    <Moon v-else class="size-5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{{ themeLabel }}</TooltipContent>
              </Tooltip>
            </div>
          </div>
        </header>

        <main id="main" tabindex="-1" class="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-10">
          <RouterView v-slot="{ Component }">
            <Transition name="page" mode="out-in">
              <component :is="Component" :key="route.fullPath + locale" />
            </Transition>
          </RouterView>
        </main>

        <footer class="no-print border-t border-border py-5">
          <div
            class="mx-auto flex w-full max-w-[1320px] flex-col items-center justify-between gap-2 px-4 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-10"
          >
            <span>{{ t("footerTech") }}</span>
            <span class="num text-xs">{{ formatDateTime(report.generatedAt, locale) }}</span>
          </div>
        </footer>
      </div>
    </div>
  </TooltipProvider>
</template>

<style>
.page-enter-active,
.page-leave-active {
  transition: opacity 0.14s ease;
}
.page-enter-from {
  opacity: 0;
}
.page-leave-to {
  opacity: 0;
}
</style>
