<script setup lang="ts">
import { computed } from "vue"
import { Check, X, TriangleAlert, Minus, FlaskConical, FileJson, ChevronDown } from "lucide-vue-next"
import { report, roundName, fmt } from "@/lib/report"
import { useI18n } from "@/lib/i18n"
import type { MeasuredEnvelope, Measurement } from "@/lib/report"

const { t, locale } = useI18n()
const data = report!

type KindEntry = { kind: string; env: MeasuredEnvelope }
type RoundEntry = { round: string; role: string; kept: boolean; kinds: KindEntry[] }

const entries = computed<RoundEntry[]>(() => {
  const out: RoundEntry[] = []
  for (const r of data.rounds) {
    if (!r.measured) continue
    const kinds = Object.entries(r.measured).map(([kind, env]) => ({ kind: env.kind ?? kind, env }))
    if (kinds.length) out.push({ round: r.round, role: r.role, kept: r.kept, kinds })
  }
  return out
})

function kindLabel(kind: string): string {
  if (kind === "a11y") return t("kindA11y")
  if (kind === "behavior") return t("kindBehavior")
  return kind
}
function dateLocale() {
  return locale.value === "ar" ? "ar-EG" : "en-US"
}
function prettyDate(v?: string): string {
  if (!v) return "—"
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString(dateLocale(), { dateStyle: "medium", timeStyle: "short" })
}
function checksOf(env: MeasuredEnvelope) {
  return Array.isArray(env.data?.checks) ? env.data!.checks!.filter((c) => c && typeof c === "object") : []
}
function measurementsOf(env: MeasuredEnvelope) {
  return Array.isArray(env.data?.measurements) ? env.data!.measurements!.filter((m) => m && typeof m === "object") : []
}
function counts(env: MeasuredEnvelope) {
  const c = { pass: 0, fail: 0, warn: 0, na: 0 }
  for (const check of checksOf(env)) {
    const r = check.result
    if (r === "pass") c.pass++
    else if (r === "fail") c.fail++
    else if (r === "warn") c.warn++
    else if (r === "na") c.na++
  }
  return c
}
function resLabel(r: string | undefined): string {
  if (r === "pass") return t("resPass")
  if (r === "fail") return t("resFail")
  if (r === "warn") return t("resWarn")
  return t("resNa")
}
function resClass(r: string | undefined): string {
  if (r === "pass") return "tone-good"
  if (r === "fail") return "tone-bad"
  if (r === "warn") return "tone-warn"
  return "tone-muted"
}
function sourceOf(env: MeasuredEnvelope): string {
  return env.source || env.data?.source || "manual"
}
function summaryOf(env: MeasuredEnvelope): string {
  return env.summary || env.data?.summary || ""
}
function prettyJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}
function valueOf(m: Measurement): string {
  if (m.value === undefined || m.value === null) return "—"
  return typeof m.value === "number" ? fmt(m.value, 2).replace(/\.?0+$/, "") : String(m.value)
}
</script>

<template>
  <section class="surface rounded-2xl p-5 sm:p-6">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="flex items-center gap-2 text-base font-extrabold">
          <FlaskConical class="size-4.5 text-primary" />
          {{ t("measuredTitle") }}
        </h2>
        <p class="mt-1.5 max-w-3xl text-xs leading-relaxed text-muted-foreground">{{ t("measuredSub") }}</p>
      </div>
    </div>

    <div v-if="!entries.length" class="mt-5 rounded-xl border border-dashed border-border p-7 text-center text-sm text-muted-foreground">
      {{ t("measuredEmpty") }}
    </div>

    <div v-else class="mt-5 flex flex-col gap-7">
      <div v-for="entry in entries" :key="entry.round" class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-sm font-extrabold">{{ roundName(entry.round, entry.role) }}</h3>
          <span v-if="entry.kept" class="rounded-full px-2 py-0.5 text-xs font-bold tone-good">{{ t("keptFem") }}</span>
        </div>

        <article v-for="k in entry.kinds" :key="k.kind + entry.round" class="rounded-xl border border-border/80 bg-muted/15 p-4 sm:p-5">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4 class="text-sm font-extrabold">{{ kindLabel(k.kind) }}</h4>
              <p v-if="summaryOf(k.env)" class="mt-1 text-sm leading-relaxed text-foreground" dir="auto">{{ summaryOf(k.env) }}</p>
            </div>
            <div class="flex flex-col items-end gap-1.5">
              <span class="ev-chip" dir="ltr">{{ sourceOf(k.env) }}</span>
              <span class="text-xs text-muted-foreground">{{ t("attachedAt") }}: <span dir="ltr">{{ prettyDate(k.env.attachedAt) }}</span></span>
            </div>
          </div>

          <template v-if="checksOf(k.env).length">
            <div class="mt-4 overflow-x-auto rounded-xl border border-border/70 bg-background/30">
              <ul class="divide-y divide-border/55 sm:hidden">
                <li v-for="(c, i) in checksOf(k.env)" :key="i" class="flex flex-col gap-2 p-3.5">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="rounded-md border border-border px-1.5 py-0.5 font-mono text-xs text-muted-foreground" dir="ltr">{{ c.area || "—" }}</span>
                    <span class="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <span v-if="c.severity" class="text-xs text-muted-foreground">{{ c.severity }}</span>
                      <span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold" :class="resClass(c.result)">
                        <Check v-if="c.result === 'pass'" class="size-3" />
                        <X v-else-if="c.result === 'fail'" class="size-3" />
                        <TriangleAlert v-else-if="c.result === 'warn'" class="size-3" />
                        <Minus v-else class="size-3" />
                        {{ resLabel(c.result) }}
                      </span>
                    </span>
                  </div>
                  <p class="text-xs font-medium leading-relaxed" dir="auto">{{ c.item || "—" }}</p>
                  <p v-if="c.note" class="text-xs leading-relaxed text-muted-foreground" dir="auto">{{ c.note }}</p>
                  <p class="text-xs leading-relaxed text-muted-foreground" dir="auto">{{ c.evidence || "—" }}</p>
                </li>
              </ul>
              <table class="hidden w-full min-w-[620px] border-collapse text-xs sm:table">
                <thead>
                  <tr class="text-xs text-muted-foreground">
                    <th class="px-3 py-2 text-start font-bold">{{ t("colArea") }}</th>
                    <th class="px-3 py-2 text-start font-bold">{{ t("colCheck") }}</th>
                    <th class="px-3 py-2 text-start font-bold">{{ t("colResult") }}</th>
                    <th class="px-3 py-2 text-start font-bold">{{ t("colEvidence") }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(c, i) in checksOf(k.env)" :key="i" class="border-t border-border/55 align-top">
                    <td class="px-3 py-2.5">
                      <span class="rounded-md border border-border px-1.5 py-0.5 font-mono text-xs text-muted-foreground" dir="ltr">{{ c.area || "—" }}</span>
                    </td>
                    <td class="px-3 py-2.5 font-medium leading-relaxed" dir="auto">
                      <span>{{ c.item || "—" }}</span>
                      <span v-if="c.note" class="mt-1 block text-xs font-normal text-muted-foreground" dir="auto">{{ c.note }}</span>
                    </td>
                    <td class="whitespace-nowrap px-3 py-2.5">
                      <span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold" :class="resClass(c.result)">
                        <Check v-if="c.result === 'pass'" class="size-3" />
                        <X v-else-if="c.result === 'fail'" class="size-3" />
                        <TriangleAlert v-else-if="c.result === 'warn'" class="size-3" />
                        <Minus v-else class="size-3" />
                        {{ resLabel(c.result) }}
                      </span>
                      <span v-if="c.severity" class="mt-1 block text-xs text-muted-foreground">{{ c.severity }}</span>
                    </td>
                    <td class="px-3 py-2.5 text-xs leading-relaxed text-muted-foreground" dir="auto">{{ c.evidence || "—" }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>

          <template v-if="measurementsOf(k.env).length">
            <h5 class="mt-4 text-xs font-bold text-foreground">{{ t("measurementsTitle") }}</h5>
            <div class="mt-2 overflow-x-auto rounded-xl border border-border/70 bg-background/30">
              <ul class="divide-y divide-border/55 sm:hidden">
                <li v-for="(m, i) in measurementsOf(k.env)" :key="i" class="flex flex-col gap-1.5 p-3.5">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-xs font-semibold" dir="auto">{{ m.name || "—" }}</span>
                    <span v-if="typeof m.pass === 'boolean'" class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold" :class="m.pass ? 'tone-good' : 'tone-bad'">
                      <Check v-if="m.pass" class="size-3" /><X v-else class="size-3" />
                      {{ m.pass ? t("passWord") : t("failWord") }}
                    </span>
                    <span v-else class="text-xs text-muted-foreground">—</span>
                  </div>
                  <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span class="num text-sm font-bold">{{ valueOf(m) }}<span v-if="m.unit" class="ms-1 text-xs font-normal text-muted-foreground" dir="ltr">{{ m.unit }}</span></span>
                    <span class="ev-chip" dir="ltr">{{ m.selector || "—" }}</span>
                  </div>
                  <p v-if="m.note" class="text-xs text-muted-foreground" dir="auto">{{ m.note }}</p>
                </li>
              </ul>
              <table class="hidden w-full min-w-[520px] border-collapse text-xs sm:table">
                <thead>
                  <tr class="text-xs text-muted-foreground">
                    <th class="px-3 py-2 text-start font-bold">{{ t("colName") }}</th>
                    <th class="px-3 py-2 text-start font-bold">{{ t("colValue") }}</th>
                    <th class="px-3 py-2 text-start font-bold">{{ t("colUnit") }}</th>
                    <th class="px-3 py-2 text-start font-bold">{{ t("colSelector") }}</th>
                    <th class="px-3 py-2 text-start font-bold">{{ t("colPass") }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(m, i) in measurementsOf(k.env)" :key="i" class="border-t border-border/55">
                    <td class="px-3 py-2 font-semibold" dir="auto">{{ m.name || "—" }}</td>
                    <td class="num px-3 py-2 font-bold">{{ m.value !== undefined && m.value !== null ? (typeof m.value === "number" ? fmt(m.value, 2).replace(/\.?0+$/, "") : String(m.value)) : "—" }}</td>
                    <td class="px-3 py-2 text-muted-foreground" dir="ltr">{{ m.unit || "—" }}</td>
                    <td class="px-3 py-2"><span class="ev-chip" dir="ltr">{{ m.selector || "—" }}</span></td>
                    <td class="px-3 py-2">
                      <span v-if="typeof m.pass === 'boolean'" class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold" :class="m.pass ? 'tone-good' : 'tone-bad'">
                        <Check v-if="m.pass" class="size-3" /><X v-else class="size-3" />
                        {{ m.pass ? t("passWord") : t("failWord") }}
                      </span>
                      <span v-else class="text-muted-foreground">—</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>

          <p v-if="!checksOf(k.env).length && !measurementsOf(k.env).length" class="mt-3 text-xs text-muted-foreground">{{ t("checksEmpty") }}</p>

          <details class="group mt-4 rounded-xl border border-border/70 bg-background/25">
            <summary class="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-bold text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
              <span class="inline-flex items-center gap-2"><FileJson class="size-3.5" /> {{ t("rawJson") }}</span>
              <ChevronDown class="size-4 transition-transform duration-200 group-open:rotate-180" />
            </summary>
            <pre class="max-h-80 overflow-auto border-t border-border/60 p-3.5 text-xs leading-relaxed text-muted-foreground" dir="ltr">{{ prettyJson(k.env) }}</pre>
          </details>
        </article>
      </div>
    </div>
  </section>
</template>
