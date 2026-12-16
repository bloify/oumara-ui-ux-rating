import { ref, watch } from "vue"

// Report presentation mode:
//   compact = true  → minimal default view (essentials only; long notes/tables/details hidden)
//   compact = false → full exhaustive report (everything visible, like before)
// Persisted per browser; default is compact ("مختصر") unless the user explicitly turned it off.
const STORAGE_KEY = "oumara-report-compact"

function readInitial(): boolean {
  try {
    const stored = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null
    return stored !== "0"
  } catch {
    return true
  }
}

export const compact = ref<boolean>(readInitial())

watch(compact, (value) => {
  try {
    localStorage.setItem(STORAGE_KEY, value ? "1" : "0")
  } catch {
    /* storage can be unavailable in embedded viewers */
  }
})

export function toggleCompact() {
  compact.value = !compact.value
}

export function setCompact(value: boolean) {
  compact.value = true === value
}
