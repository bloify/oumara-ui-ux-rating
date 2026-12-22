<script setup lang="ts">
import { computed, ref, watchEffect } from "vue"
import { useRoute } from "vue-router"
import { Languages, Menu, Moon, Sun, Sparkles, Check, ArrowLeft, ArrowRight, Minimize2, Maximize2 } from "lucide-vue-next"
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
import { report } from "@/lib/report"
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
</script>

<template>
  <a href="#main" class="skip-link no-print">{{ t("skipToContent") }}</a>
  <TooltipProvider :delay-duration="200">
    <div v-if="!report" class="grid min-h-screen place-items-center p-6" dir="rtl">
      <div class="surface w-full max-w-lg rounded-3xl p-8 text-center">
        <div class="mx-auto grid size-14 place-items-center rounded-2xl bg-[var(--brand-soft)] text-primary">
          <Sparkles class="size-6" />
        </div>
        <h1 class="mt-5 text-2xl font-extrabold">{{ t("missingDataTitle") }}</h1>
        <p class="mt-2 text-sm text-muted-foreground">{{ t("missingDataBody") }}</p>
      </div>
    </div>

    <div v-else class="min-h-screen text-foreground">
      <aside
        class="no-print fixed inset-y-0 start-0 z-30 hidden w-64 border-e border-sidebar-border bg-sidebar/95 text-sidebar-foreground backdrop-blur-xl lg:block"
      >
        <AppSidebar />
      </aside>

      <div class="flex min-h-screen flex-col lg:ps-64">
        <header
          class="no-print sticky top-0 z-20 border-b border-border/70 bg-background/78 backdrop-blur-xl"
          style="padding-top: env(safe-area-inset-top, 0px)"
        >
          <div class="mx-auto flex h-16 w-full max-w-[1320px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
            <div class="flex min-w-0 items-center gap-2.5">
              <Sheet v-model:open="mobileOpen">
                <SheetTrigger as-child>
                  <Button variant="outline" size="icon" class="size-11 rounded-xl lg:hidden" :aria-label="t('openMenu')">
                    <Menu class="size-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent :side="sheetSide" class="w-[280px] p-0 pb-[env(safe-area-inset-bottom,0px)] sm:max-w-[300px]" :close-label="t('closeMenu')" @open-auto-focus="onSheetOpenFocus">
                  <SheetTitle class="sr-only">OUMARA</SheetTitle>
                  <SheetDescription class="sr-only">{{ t("mainNav") }}</SheetDescription>
                  <AppSidebar @navigate="mobileOpen = false" />
                </SheetContent>
              </Sheet>
              <div class="flex min-w-0 items-center gap-2 text-sm font-medium text-muted-foreground">
                <span class="hidden font-extrabold tracking-[0.12em] text-primary sm:inline">OUMARA</span>
                <span class="hidden text-muted-foreground/50 sm:inline">/</span>
                <span class="truncate text-foreground">{{ currentTitle }}</span>
              </div>
            </div>

            <div class="flex items-center gap-1.5 sm:gap-2">
              <Tooltip>
                <TooltipTrigger as-child>
                  <Button
                    variant="outline"
                    size="sm"
                    class="h-11 min-w-11 shrink-0 gap-2 rounded-xl px-2.5 sm:px-3"
                    :aria-pressed="compact"
                    :aria-label="compact ? t('compactOffHint') : t('compactOnHint')"
                    @click="toggleCompact"
                  >
                    <Minimize2 v-if="compact" class="size-4" />
                    <Maximize2 v-else class="size-4" />
                    <span class="hidden text-xs font-bold md:inline">{{ compact ? t("compactOff") : t("compactOn") }}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{{ compact ? t("compactOffHint") : t("compactOnHint") }}</TooltipContent>
              </Tooltip>

              <DropdownMenu>
                <DropdownMenuTrigger as-child>
                  <Button variant="outline" size="sm" class="h-11 shrink-0 gap-2 rounded-xl px-2.5 sm:px-3" :aria-label="`${locale === 'ar' ? 'العربية' : 'English'} — ${t('switchLangAria')}`">
                    <Languages class="size-4" />
                    <span class="text-xs font-bold">{{ locale === "ar" ? "العربية" : "English" }}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" class="w-44 rounded-xl">
                  <DropdownMenuLabel class="text-xs text-muted-foreground">
                    {{ locale === "ar" ? "لغة التقرير" : "Report language" }}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem class="cursor-pointer gap-2 rounded-lg" @click="setLocale('ar')">
                    <span class="flex-1 font-semibold">العربية</span>
                    <span class="text-xs text-muted-foreground">RTL</span>
                    <Check v-if="locale === 'ar'" class="size-4 text-primary" />
                  </DropdownMenuItem>
                  <DropdownMenuItem class="cursor-pointer gap-2 rounded-lg" @click="setLocale('en')">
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
                    class="size-11 rounded-xl"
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

        <main id="main" tabindex="-1" class="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-14 pt-6 sm:px-6 lg:px-10">
          <RouterView v-slot="{ Component }">
            <Transition name="page" mode="out-in">
              <component :is="Component" :key="route.fullPath + locale" />
            </Transition>
          </RouterView>
        </main>

        <footer class="no-print border-t border-border/60 py-5">
          <div
            class="mx-auto flex w-full max-w-[1320px] flex-col items-center justify-between gap-2 px-4 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-10"
          >
            <span>{{ t("footerTech") }}</span>
            <span class="num text-xs">{{ report.generatedAt }}</span>
          </div>
        </footer>
      </div>
    </div>
  </TooltipProvider>
</template>

<style>
.page-enter-active,
.page-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}
.page-enter-from {
  opacity: 0;
  transform: translateY(6px);
}
.page-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
