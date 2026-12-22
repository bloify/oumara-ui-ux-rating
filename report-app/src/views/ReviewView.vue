<script setup lang="ts">
import { computed, ref, watch } from "vue"
import {
  Download,
  RotateCcw,
  Printer,
  Check,
  X,
  HardDriveDownload,
} from "lucide-vue-next"
import PageHeader from "@/components/PageHeader.vue"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n"
import { compact } from "@/lib/viewMode"
import {
  report,
  roundName,
  roundsWithProposals,
  issueStatusKey,
  issueStatusTone,
  issueTypeKey,
} from "@/lib/report"
import type { IssueItem, PatternProposal } from "@/lib/report"

const { t } = useI18n()
const data = report!
const slug = data.meta.slug

// --- Local state (per slug, persisted in localStorage) -----------------------
const STORAGE_KEY = "oumara-report-review"

interface IssueEdit {
  status?: string
  note?: string
}
interface DecisionEdit {
  round: string
  decision: "approve" | "reject"
  note?: string
}
interface StoredState {
  issueNotes: Record<string, IssueEdit>
  patternDecisions: Record<string, DecisionEdit>
}

function blank(): StoredState {
  return { issueNotes: {}, patternDecisions: {} }
}
function readStored(): StoredState {
  try {
    if (typeof localStorage === "undefined") return blank()
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return blank()
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object") return blank()
    const entry = (parsed as Record<string, unknown>)[slug]
    if (!entry || typeof entry !== "object") return blank()
    const e = entry as Record<string, unknown>
    return {
      issueNotes: e.issueNotes && typeof e.issueNotes === "object" ? (e.issueNotes as Record<string, IssueEdit>) : {},
      patternDecisions: e.patternDecisions && typeof e.patternDecisions === "object" ? (e.patternDecisions as Record<string, DecisionEdit>) : {},
    }
  } catch {
    return blank()
  }
}

const local = ref<StoredState>(readStored())
watch(
  local,
  (value) => {
    try {
      if (typeof localStorage === "undefined") return
      let all: Record<string, unknown> = {}
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed: unknown = JSON.parse(raw)
        if (parsed && typeof parsed === "object") all = parsed as Record<string, unknown>
      }
      all[slug] = value
      localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
    } catch {
      /* storage can be unavailable in embedded viewers */
    }
  },
  { deep: true },
)

const statusMessage = ref("")

// --- Issues lifecycle --------------------------------------------------------
const issues = computed<IssueItem[]>(() => data.issues?.items ?? [])
const statusFilters = ["all", "open", "resolved", "regressed", "dismissed", "accepted-debt", "in_fix"]
const ownerStatuses = ["open", "in_fix", "accepted-debt", "dismissed"]
const activeFilter = ref("all")

const issueCounts = computed<Record<string, number>>(() => {
  const counts: Record<string, number> = { all: issues.value.length }
  for (const item of issues.value) counts[item.status] = (counts[item.status] ?? 0) + 1
  return counts
})
const filteredIssues = computed(() =>
  activeFilter.value === "all" ? issues.value : issues.value.filter((i) => i.status === activeFilter.value),
)
function filterLabel(key: string): string {
  return key === "all" ? t("issueAll") : t(issueStatusKey(key))
}
function effectiveIssueStatus(item: IssueItem): string {
  return local.value.issueNotes[item.id]?.status ?? item.status
}
function effectiveIssueNote(item: IssueItem): string {
  return local.value.issueNotes[item.id]?.note ?? item.note ?? ""
}
function isIssueEdited(item: IssueItem): boolean {
  const e = local.value.issueNotes[item.id]
  return Boolean(e && (e.note || e.status))
}
function onIssueStatus(id: string, ev: Event) {
  const value = (ev.target as HTMLSelectElement).value
  local.value.issueNotes[id] = { ...(local.value.issueNotes[id] ?? {}), status: value }
}
function onIssueNote(id: string, ev: Event) {
  const value = (ev.target as HTMLTextAreaElement).value
  local.value.issueNotes[id] = { ...(local.value.issueNotes[id] ?? {}), note: value }
}
function roundChips(item: IssueItem): string[] {
  return item.rounds ?? []
}

// --- Pattern proposals -------------------------------------------------------
const proposalRounds = computed<string[]>(() => roundsWithProposals(data))
const selectedProposalRound = ref<string>(proposalRounds.value[0] ?? "")
watch(proposalRounds, (rounds) => {
  if (rounds.length && !rounds.includes(selectedProposalRound.value)) selectedProposalRound.value = rounds[0]
})
const proposals = computed<PatternProposal[]>(
  () => data.rounds.find((r) => r.round === selectedProposalRound.value)?.patternProposals?.proposals ?? [],
)
const allProposals = computed<{ round: string; proposal: PatternProposal }[]>(() =>
  data.rounds.flatMap((r) => (r.patternProposals?.proposals ?? []).map((p) => ({ round: r.round, proposal: p }))),
)

function decisionKey(round: string, id: string): string {
  return `${round}:${id}`
}
function serverDecision(round: string, p: PatternProposal): string | undefined {
  const roundData = data.rounds.find((r) => r.round === round)
  const recorded = roundData?.patternProposals?.decisions?.[p.id]?.decision
  if (recorded === "approve" || recorded === "reject") return recorded
  if (p.decision === "approve" || p.decision === "reject") return p.decision
  return undefined
}
function effectiveDecision(round: string, p: PatternProposal): string | undefined {
  return local.value.patternDecisions[decisionKey(round, p.id)]?.decision ?? serverDecision(round, p)
}
function effectiveDecisionNote(round: string, p: PatternProposal): string {
  return local.value.patternDecisions[decisionKey(round, p.id)]?.note ?? ""
}
function isDecisionEdited(round: string, p: PatternProposal): boolean {
  return Boolean(local.value.patternDecisions[decisionKey(round, p.id)])
}
function setDecision(round: string, p: PatternProposal, decision: "approve" | "reject") {
  const key = decisionKey(round, p.id)
  const current = local.value.patternDecisions[key]
  if (current?.decision === decision) {
    delete local.value.patternDecisions[key]
  } else {
    local.value.patternDecisions[key] = { round, decision, note: current?.note ?? "" }
  }
}
function onDecisionNote(round: string, p: PatternProposal, ev: Event) {
  const key = decisionKey(round, p.id)
  const value = (ev.target as HTMLTextAreaElement).value
  local.value.patternDecisions[key] = {
    round,
    decision: effectiveDecision(round, p) === "reject" ? "reject" : "approve",
    note: value,
  }
}
function decisionTone(decision: string | undefined): string {
  if (decision === "approve") return "tone-good"
  if (decision === "reject") return "tone-bad"
  return "tone-muted"
}
function decisionLabel(decision: string | undefined): string {
  if (decision === "approve") return t("patternApprove")
  if (decision === "reject") return t("patternReject")
  return t("patternPending")
}
const proposalCounts = computed(() => {
  const out = { total: allProposals.value.length, approved: 0, rejected: 0, pending: 0 }
  for (const { round, proposal } of allProposals.value) {
    const d = effectiveDecision(round, proposal)
    if (d === "approve") out.approved++
    else if (d === "reject") out.rejected++
    else out.pending++
  }
  return out
})

// --- Export / import ---------------------------------------------------------
function buildExport() {
  const patternDecisions = allProposals.value.flatMap(({ round, proposal }) => {
    const decision = effectiveDecision(round, proposal)
    if (!decision) return []
    return [
      {
        round,
        id: proposal.id,
        patternId: proposal.patternId,
        title: proposal.title,
        decision,
        note: effectiveDecisionNote(round, proposal),
      },
    ]
  })
  // Only send issues the owner actually edited; importing untouched auto statuses would freeze the
  // lifecycle (manual overrides would stop open/resolved/regressed from updating in later rounds).
  const issueNotes = issues.value.filter((item) => isIssueEdited(item)).map((item) => ({
    id: item.id,
    status: effectiveIssueStatus(item),
    note: effectiveIssueNote(item),
  }))
  return {
    schema: "oumara-ui-rating/review@1",
    slug,
    exportedAt: new Date().toISOString(),
    patternDecisions,
    issueNotes,
  }
}

function downloadReview() {
  const json = JSON.stringify(buildExport(), null, 2)
  const blob = new Blob([json], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = `oumara-review-${slug}.json`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
  statusMessage.value = t("reviewDownloadDone")
}

function importReview(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    let decisions = 0
    let notes = 0
    try {
      const parsed: unknown = JSON.parse(String(reader.result))
      const obj = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {}
      if (Array.isArray(obj.patternDecisions)) {
        for (const raw of obj.patternDecisions) {
          if (!raw || typeof raw !== "object") continue
          const d = raw as Record<string, unknown>
          const round = String(d.round ?? "")
          const id = String(d.id ?? "")
          if (!round || !id || (d.decision !== "approve" && d.decision !== "reject")) continue
          local.value.patternDecisions[decisionKey(round, id)] = {
            round,
            decision: d.decision,
            note: typeof d.note === "string" ? d.note : "",
          }
          decisions++
        }
      }
      if (Array.isArray(obj.issueNotes)) {
        for (const raw of obj.issueNotes) {
          if (!raw || typeof raw !== "object") continue
          const d = raw as Record<string, unknown>
          const id = String(d.id ?? "")
          if (!id) continue
          local.value.issueNotes[id] = {
            status: typeof d.status === "string" ? d.status : undefined,
            note: typeof d.note === "string" ? d.note : "",
          }
          notes++
        }
      }
      statusMessage.value = t("reviewImportSuccess", { n: decisions, m: notes })
    } catch {
      statusMessage.value = t("reviewImportError")
    }
    input.value = ""
  }
  reader.onerror = () => {
    statusMessage.value = t("reviewImportError")
    input.value = ""
  }
  reader.readAsText(file)
}

function resetLocal() {
  local.value = blank()
  statusMessage.value = t("reviewResetDone")
}
function printSummary() {
  window.print()
}
</script>

<template>
  <div class="animate-fade">
    <PageHeader :title="t('reviewTitle')" :subtitle="t('reviewSubtitle')" :eyebrow="t('navReview')">
      <template #actions>
        <span class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold tone-brand">
          <HardDriveDownload class="size-3.5" :stroke-width="1.75" />
          {{ t("reviewLocalBadge") }}
        </span>
      </template>
    </PageHeader>

    <!-- Issues lifecycle -->
    <section class="surface rounded-xl p-5 sm:p-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="section-title">{{ t("issuesTitle") }}</h2>
          <p class="mt-1.5 max-w-3xl text-xs leading-relaxed text-muted-foreground">{{ t("issuesSubtitle") }}</p>
        </div>
        <span class="ev-chip" dir="auto">{{ t("issueTotal", { n: issues.length }) }}</span>
      </div>

      <div v-if="issues.length" class="no-print mt-4 flex flex-wrap gap-2" role="group" :aria-label="t('issueFilterAria')">
        <button
          v-for="key in statusFilters"
          :key="key"
          type="button"
          class="inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          :class="activeFilter === key ? 'tone-brand' : 'border-border text-muted-foreground hover:text-foreground'"
          :aria-pressed="activeFilter === key"
          @click="activeFilter = key"
        >
          {{ filterLabel(key) }}
          <span class="num rounded-md px-1.5 py-0.5 text-[11px]" dir="ltr">{{ issueCounts[key] ?? 0 }}</span>
        </button>
      </div>

      <div v-if="!filteredIssues.length" class="mt-5 rounded-lg border border-border p-6 text-center text-xs text-muted-foreground">
        {{ t("issueNoItems") }}
      </div>

      <div v-else class="mt-4 flex flex-col divide-y divide-border border-t border-border">
        <article
          v-for="item in filteredIssues"
          :key="item.id"
          class="py-4"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex min-w-0 flex-wrap items-center gap-2">
              <span class="ev-chip font-bold" dir="ltr">{{ item.id }}</span>
              <span class="rounded-full px-2 py-0.5 text-[11.5px] font-semibold tone-brand">{{ t(issueTypeKey(item.type)) }}</span>
              <span v-if="item.severity" class="num rounded-full px-2 py-0.5 text-[11.5px] font-semibold" :class="item.severity.startsWith('P0') || item.severity.startsWith('P1') ? 'tone-bad' : 'tone-warn'" dir="ltr">{{ item.severity }}</span>
              <span class="rounded-full px-2 py-0.5 text-[11.5px] font-semibold" :class="issueStatusTone(effectiveIssueStatus(item))">{{ t(issueStatusKey(effectiveIssueStatus(item))) }}</span>
              <span v-if="isIssueEdited(item)" class="tone-muted rounded-full px-2 py-0.5 text-[11.5px] font-semibold">{{ t("issueLocalEdit") }}</span>
            </div>
            <div class="no-print w-44 shrink-0">
              <label class="sr-only" :for="`issue-status-${item.id}`">{{ t("issueStatusLabel", { id: item.id }) }}</label>
              <select
                :id="`issue-status-${item.id}`"
                class="control min-h-11 text-xs font-semibold"
                :value="effectiveIssueStatus(item)"
                @change="onIssueStatus(item.id, $event)"
              >
                <option v-if="!ownerStatuses.includes(effectiveIssueStatus(item))" :value="effectiveIssueStatus(item)" disabled>{{ t(issueStatusKey(effectiveIssueStatus(item))) }}</option>
                <option v-for="s in ownerStatuses" :key="s" :value="s">{{ t(issueStatusKey(s)) }}</option>
              </select>
            </div>
          </div>

          <p class="mt-2 min-w-0 text-[13.5px] font-semibold leading-snug text-foreground [overflow-wrap:anywhere]" dir="auto">{{ item.title }}</p>

          <div v-if="item.criterion || item.patternId || item.seat" class="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span v-if="item.criterion" class="ev-chip" dir="auto">{{ item.criterion }}</span>
            <span v-if="item.patternId" class="ev-chip" dir="ltr">{{ item.patternId }}</span>
            <span v-if="item.seat" class="ev-chip" dir="auto">{{ item.seat }}</span>
          </div>

          <div v-if="!compact" class="mt-2 flex flex-col gap-1 text-xs leading-relaxed text-muted-foreground">
            <p v-if="item.where"><b class="text-foreground">{{ t("issueWhere") }}:</b> <span dir="auto">{{ item.where }}</span></p>
            <p v-if="item.why"><b class="text-foreground">{{ t("issueWhy") }}:</b> <span dir="auto">{{ item.why }}</span></p>
            <p v-if="item.suggestion"><b class="text-foreground">{{ t("issueSuggestion") }}:</b> <span dir="auto">{{ item.suggestion }}</span></p>
          </div>

          <div class="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span class="ev-chip" dir="auto">{{ t("colFirstRound") }}: {{ item.firstRound }}</span>
            <span v-if="item.lastRound" class="ev-chip" dir="auto">{{ t("colLastRound") }}: {{ item.lastRound }}</span>
            <span v-if="item.resolvedRound" class="rounded-full px-2 py-0.5 text-[11.5px] font-semibold tone-good" dir="auto">{{ t("issueResolvedRound", { round: item.resolvedRound }) }}</span>
            <span v-if="item.regressedRound" class="rounded-full px-2 py-0.5 text-[11.5px] font-semibold tone-bad" dir="auto">{{ t("issueRegressedRound", { round: item.regressedRound }) }}</span>
            <span v-for="r in roundChips(item)" :key="r" class="rounded-md border border-border px-2 py-0.5 font-mono text-[11px]" dir="ltr">{{ r }}</span>
          </div>

          <div class="no-print mt-3">
            <label class="mb-1 block text-xs font-semibold text-muted-foreground" :for="`issue-note-${item.id}`">{{ t("issueNoteLabel", { id: item.id }) }}</label>
            <textarea
              :id="`issue-note-${item.id}`"
              class="control min-h-[64px] text-[13px] leading-relaxed"
              :placeholder="t('issueNotePlaceholder')"
              :value="effectiveIssueNote(item)"
              @input="onIssueNote(item.id, $event)"
              rows="2"
            />
          </div>
          <p v-if="effectiveIssueNote(item)" class="mt-2 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]" dir="auto"><b class="text-foreground">{{ t("colOwnerNote") }}:</b> {{ effectiveIssueNote(item) }}</p>
        </article>
      </div>
    </section>

    <!-- Owner pattern review -->
    <section class="surface mt-5 rounded-xl p-5 sm:p-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="section-title">{{ t("patternsTitle") }}</h2>
          <p class="mt-1.5 max-w-3xl text-xs leading-relaxed text-muted-foreground">{{ t("patternsSubtitle") }}</p>
        </div>
        <span class="ev-chip" dir="auto">
          {{ t("patternCounts", { total: proposalCounts.total, approved: proposalCounts.approved, rejected: proposalCounts.rejected, pending: proposalCounts.pending }) }}
        </span>
      </div>

      <div v-if="proposalRounds.length > 1" class="no-print mt-4 flex flex-wrap items-center gap-2.5">
        <label class="text-xs font-semibold text-muted-foreground" for="proposal-round">{{ t("patternRound") }}</label>
        <div class="w-44 max-w-full">
          <select
            id="proposal-round"
            class="control min-h-11 text-xs font-semibold"
            :value="selectedProposalRound"
            @change="selectedProposalRound = ($event.target as HTMLSelectElement).value"
          >
            <option v-for="r in proposalRounds" :key="r" :value="r">{{ roundName(r) }}</option>
          </select>
        </div>
      </div>

      <div v-if="!proposals.length" class="mt-5 rounded-lg border border-border p-6 text-center text-xs text-muted-foreground">
        {{ t("patternNoProposals") }}
      </div>

      <div v-else class="mt-4 flex flex-col divide-y divide-border border-t border-border">
        <article
          v-for="p in proposals"
          :key="p.id"
          class="py-4"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex min-w-0 flex-wrap items-center gap-2">
              <span class="ev-chip font-bold" dir="ltr">{{ p.id }}</span>
              <span v-if="p.patternId" class="ev-chip" dir="ltr">{{ p.patternId }}</span>
              <span class="rounded-full px-2 py-0.5 text-[11.5px] font-semibold tone-brand" dir="auto">{{ p.indicator }}</span>
              <span v-if="p.severity" class="num rounded-full px-2 py-0.5 text-[11.5px] font-semibold tone-warn" dir="ltr">{{ p.severity }}</span>
              <span v-if="p.recommended" class="inline-flex items-center rounded-full px-2 py-0.5 text-[11.5px] font-semibold tone-good">{{ t("patternRecommended") }}</span>
              <span class="rounded-full px-2 py-0.5 text-[11.5px] font-semibold" :class="decisionTone(effectiveDecision(selectedProposalRound, p))">{{ decisionLabel(effectiveDecision(selectedProposalRound, p)) }}</span>
            </div>
            <div class="no-print flex flex-wrap gap-2" role="group" :aria-label="t('patternDecisionAria', { id: p.id })">
              <Button
                type="button"
                size="sm"
                class="min-h-11 gap-1.5 rounded-lg px-3 text-xs font-semibold"
                :variant="effectiveDecision(selectedProposalRound, p) === 'approve' ? 'default' : 'outline'"
                :aria-pressed="effectiveDecision(selectedProposalRound, p) === 'approve'"
                @click="setDecision(selectedProposalRound, p, 'approve')"
              >
                <Check class="size-3.5" :stroke-width="1.75" /> {{ t("patternApprove") }}
              </Button>
              <Button
                type="button"
                size="sm"
                class="min-h-11 gap-1.5 rounded-lg px-3 text-xs font-semibold"
                :variant="effectiveDecision(selectedProposalRound, p) === 'reject' ? 'destructive' : 'outline'"
                :aria-pressed="effectiveDecision(selectedProposalRound, p) === 'reject'"
                @click="setDecision(selectedProposalRound, p, 'reject')"
              >
                <X class="size-3.5" :stroke-width="1.75" /> {{ t("patternReject") }}
              </Button>
            </div>
          </div>

          <p class="mt-2 min-w-0 text-[13.5px] font-semibold leading-snug text-foreground [overflow-wrap:anywhere]" dir="auto">{{ p.title }}</p>
          <p v-if="p.whyRecommended && !compact" class="mt-1 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]" dir="auto"><b class="text-foreground">{{ t("patternWhyRecommended") }}:</b> {{ p.whyRecommended }}</p>
          <div v-if="!compact" class="mt-1.5 flex flex-col gap-1 text-xs leading-relaxed text-muted-foreground">
            <p v-if="p.where"><b class="text-foreground">{{ t("issueWhere") }}:</b> <span dir="auto">{{ p.where }}</span></p>
            <p v-if="p.why"><b class="text-foreground">{{ t("issueWhy") }}:</b> <span dir="auto">{{ p.why }}</span></p>
            <p v-if="p.suggestion"><b class="text-foreground">{{ t("issueSuggestion") }}:</b> <span dir="auto">{{ p.suggestion }}</span></p>
          </div>

          <div class="no-print mt-3">
            <label class="mb-1 block text-xs font-semibold text-muted-foreground" :for="`pattern-note-${p.id}`">{{ t("patternNoteLabel", { id: p.id }) }}</label>
            <textarea
              :id="`pattern-note-${p.id}`"
              class="control min-h-[64px] text-[13px] leading-relaxed"
              :placeholder="t('issueNotePlaceholder')"
              :value="effectiveDecisionNote(selectedProposalRound, p)"
              @input="onDecisionNote(selectedProposalRound, p, $event)"
              rows="2"
            />
          </div>
          <p v-if="effectiveDecisionNote(selectedProposalRound, p)" class="mt-2 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]" dir="auto"><b class="text-foreground">{{ t("colOwnerNote") }}:</b> {{ effectiveDecisionNote(selectedProposalRound, p) }}</p>
        </article>
      </div>
    </section>

    <!-- Export / import -->
    <section class="surface mt-5 rounded-xl p-5 sm:p-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="section-title">{{ t("reviewExportTitle") }}</h2>
          <p class="mt-1.5 max-w-3xl text-xs leading-relaxed text-muted-foreground">{{ t("reviewExportSubtitle") }}</p>
        </div>
      </div>

      <p class="no-print mt-4 inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted px-2.5 py-1.5 text-xs font-medium text-muted-foreground"><HardDriveDownload class="size-3.5" :stroke-width="1.75" /> {{ t("reviewOfflineNote") }}</p>

      <div class="no-print mt-4 flex flex-wrap gap-2">
        <Button type="button" class="min-h-11 gap-2 rounded-lg px-4 text-xs font-semibold" @click="downloadReview">
          <Download class="size-4" :stroke-width="1.75" /> {{ t("reviewDownload") }}
        </Button>
        <Button type="button" variant="outline" class="min-h-11 gap-2 rounded-lg px-4 text-xs font-semibold" @click="printSummary">
          <Printer class="size-4" :stroke-width="1.75" /> {{ t("reviewPrint") }}
        </Button>
        <Button type="button" variant="outline" class="min-h-11 gap-2 rounded-lg px-4 text-xs font-semibold" @click="resetLocal">
          <RotateCcw class="size-4" :stroke-width="1.75" /> {{ t("reviewReset") }}
        </Button>
      </div>

      <div class="no-print mt-4 flex flex-col gap-1">
        <label class="text-xs font-semibold text-muted-foreground" for="review-import-file">{{ t("reviewImportLabel") }}</label>
        <input
          id="review-import-file"
          type="file"
          accept="application/json,.json"
          class="control min-h-11 max-w-sm text-xs file:me-3 file:rounded-md file:border-0 file:bg-muted file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-foreground"
          @change="importReview"
        />
      </div>

      <p class="mt-4 min-h-6 text-xs font-semibold text-foreground" role="status" aria-live="polite">{{ statusMessage }}</p>

      <div class="mt-4 border-t border-border pt-4">
        <h3 class="text-xs font-semibold text-foreground">{{ t("reviewCliTitle") }}</h3>
        <p class="mt-1 text-xs leading-relaxed text-muted-foreground">{{ t("reviewCliHint") }}</p>
        <div class="no-print mt-2 flex flex-col items-start gap-1.5">
          <code class="ev-chip max-w-full" dir="ltr">council.mjs patterns &lt;dir&gt; --import-review &lt;file&gt;</code>
          <code class="ev-chip max-w-full" dir="ltr">council.mjs issues &lt;dir&gt; --import-review &lt;file&gt;</code>
        </div>
      </div>

      <div class="mt-5 border-t border-border pt-4">
        <h3 class="text-[15px] font-bold leading-snug text-foreground">{{ t("reviewSummaryTitle") }}</h3>
        <div class="mt-2 flex flex-wrap gap-2">
          <span class="rounded-full px-2.5 py-1 text-[11.5px] font-semibold tone-brand">{{ t("issueTotal", { n: issues.length }) }}</span>
          <span v-for="key in statusFilters.filter((k) => k !== 'all')" :key="key" class="rounded-full px-2.5 py-1 text-[11.5px] font-semibold tone-muted">
            {{ filterLabel(key) }}: <bdi class="num" dir="ltr">{{ issueCounts[key] ?? 0 }}</bdi>
          </span>
          <span class="rounded-full px-2.5 py-1 text-[11.5px] font-semibold tone-brand">{{ t("patternCounts", { total: proposalCounts.total, approved: proposalCounts.approved, rejected: proposalCounts.rejected, pending: proposalCounts.pending }) }}</span>
        </div>
      </div>
    </section>
  </div>
</template>
