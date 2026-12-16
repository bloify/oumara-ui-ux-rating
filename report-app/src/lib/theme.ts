import { ref, watch } from "vue"

export type Theme = "dark" | "light"

const STORAGE_KEY = "oumara-report-theme"
let initial: Theme = "dark"
try {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored === "light") initial = "light"
} catch {
  /* ignore */
}

export const theme = ref<Theme>(initial)

watch(
  theme,
  (value) => {
    if (typeof document !== "undefined") {
      document.documentElement.dataset.theme = value
      document.documentElement.classList.toggle("dark", value === "dark")
      document.documentElement.classList.toggle("light", value === "light")
      document.documentElement.style.colorScheme = value
    }
    try {
      localStorage.setItem(STORAGE_KEY, value)
    } catch {
      /* ignore */
    }
  },
  { immediate: true },
)

export function toggleTheme() {
  theme.value = theme.value === "dark" ? "light" : "dark"
}
