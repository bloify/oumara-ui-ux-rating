<script setup lang="ts">
import { computed } from "vue"
import { Check, X, TriangleAlert, CircleMinus } from "lucide-vue-next"
import { report, fmt, criterionName } from "@/lib/report"
import { useI18n } from "@/lib/i18n"

const { t } = useI18n()
const data = report

type Row = { ok: boolean | null; label: string; detail?: string }

function critLabel(key: string): string {
  const c = data?.criteria.find((x) => x.key === key)
  return c ? criterionName(c) : key
}

const rows = computed<Row[]>(() => {
  const r = data
  const info = r?.targetInfo
  if (!r || !info) return []
  const out: Row[] = []
  const ruleBoth = r.meta.panel === "dual" && info.targetRule === "both-panels"
  if (ruleBoth && info.panels) {
    for (const p of ["image", "skill"] as const) {
      const pr = info.panels[p]
      if (!pr) continue
      const extra = pr.belowFloor?.length
        ? t("belowFloor", {
            list: pr.belowFloor.map((b) => `${critLabel(b.criterion)} (${fmt(b.mean)})`).join("، "),
          })
        : ""
      out.push({
        ok: pr.pass,
        label: t(p === "image" ? "checkPanelImage" : "checkPanelSkill", {
          mean: fmt(pr.mean),
          target: fmt(r.meta.target),
          floor: fmt(info.floor),
        }),
        detail: extra,
      })
    }
    const ov = (r.targetInfo as unknown as { overallLook?: { mean: number | null; requiredForDual?: number | null } }).overallLook
    if (ov) {
      out.push({
        ok: ov.mean !== null && ov.mean !== undefined && ov.requiredForDual !== null && ov.requiredForDual !== undefined && ov.mean >= ov.requiredForDual - 1e-9,
        label: t("checkOverall", { mean: fmt(ov.mean), target: fmt(ov.requiredForDual ?? r.meta.target) }),
        detail: t("checkOverallHint"),
      })
    }
  } else {
    const below = Array.isArray(info.belowFloor) ? info.belowFloor : []
    const okMean = info.headline != null && info.headline >= r.meta.target - 1e-9 && below.length === 0
    out.push({
      ok: okMean,
      label: t(r.meta.panel === "dual" ? "checkCombinedDual" : "checkSingle", {
        headline: fmt(info.headline),
        target: fmt(r.meta.target),
        floor: fmt(info.floor),
      }),
      detail: below.length
        ? t("belowFloor", {
            list: below.map((b) => `${critLabel(b.criterion)} (${fmt(b.mean)})`).join("، "),
          })
        : "",
    })
  }
  const blockers = info.activeBlockers ?? []
  out.push({
    ok: blockers.length === 0,
    label: t("blockersActive", { n: blockers.length }),
    detail: blockers
      .map((b) => [b.seatLabel ?? b.seat ?? "", b.title, b.where ? `(${b.where})` : ""].filter(Boolean).join(" — "))
      .join(" • "),
  })
  const gaps = info.gaps ?? []
  out.push({
    ok: gaps.length === 0,
    label: t("gapsLabel", { n: gaps.length }),
    detail: gaps.map((g) => `${g.seatLabel ?? g.seat ?? ""}: ${g.text}`).join(" • "),
  })
  const bp = info.behaviorPass ?? "missing"
  const optional = r.meta.requireBehaviorPass === false
  const bpOk = bp === "pass" || (optional && bp !== "fail")
  const bpLabel = bp === "pass" ? t("bpPass") : bp === "fail" ? t("bpFail") : optional ? t("bpMissingOptional") : t("bpMissing")
  out.push({
    ok: bpOk,
    label: t("behaviorPassLabel", { status: bpLabel }),
    detail: optional ? t("bpOptionalHint") : t("bpRequiredHint"),
  })
  const exhausted = info.budgetExhausted && !info.achieved
  out.push({
    ok: !exhausted,
    label: t("budgetLabel", { used: info.roundsUsed ?? r.meta.roundsUsed, max: info.maxRounds ?? r.meta.maxRounds }),
    detail: exhausted ? t("budgetSpentFail") : "",
  })
  return out
})

const failures = computed(() => {
  const info = data?.targetInfo
  if (!info || info.achieved) return []
  return info.failures ?? []
})
</script>

<template>
  <div v-if="!data || !data.targetInfo" class="rounded-lg border border-border p-6 text-center text-xs text-muted-foreground">
    {{ t("noTargetInfo") }}
  </div>
  <div v-else class="flex flex-col gap-4">
    <ul class="flex flex-col divide-y divide-border border-y border-border">
      <li v-for="(row, i) in rows" :key="i" class="flex items-start gap-3 py-3">
        <span
          class="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full"
          :class="row.ok === null ? 'tone-warn' : row.ok ? 'tone-good' : 'tone-bad'"
        >
          <TriangleAlert v-if="row.ok === null" class="size-3" :stroke-width="1.75" />
          <Check v-else-if="row.ok" class="size-3" :stroke-width="1.75" />
          <X v-else class="size-3" :stroke-width="1.75" />
        </span>
        <div class="min-w-0">
          <p class="text-[13px] font-semibold leading-relaxed text-foreground">{{ row.label }}</p>
          <p v-if="row.detail" class="mt-1 text-xs leading-relaxed text-muted-foreground">{{ row.detail }}</p>
        </div>
      </li>
    </ul>
    <ul v-if="failures.length" class="flex flex-col gap-1.5 rounded-lg border border-[var(--bad-border)] bg-[var(--bad-soft)] p-3.5 text-xs leading-relaxed text-[var(--bad)]">
      <li v-for="(f, i) in failures" :key="i" class="flex items-start gap-2">
        <CircleMinus class="mt-0.5 size-3.5 shrink-0" :stroke-width="1.75" />
        <span>{{ f }}</span>
      </li>
    </ul>
  </div>
</template>
