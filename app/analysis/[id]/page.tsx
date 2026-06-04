'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { PieChart, Pie } from 'recharts'
import { useDocumentStore } from '@/lib/store/useDocumentStore'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { RiskLevel, ActionType, UploadedFile, ZombieAnalysis, LegalHoldStatus, ReviewStatus } from '@/types'
import {
  ArrowLeft,
  FileText,
  FileType2,
  Sheet,
  AlignLeft,
  AlertTriangle,
  Clock,
  CheckCircle2,
  FileBarChart2,
  Info,
  Zap,
} from 'lucide-react'

// ─── Style maps ──────────────────────────────────────────────────────────────

const RISK_BADGE: Record<RiskLevel, string> = {
  critical: 'border-red-700 bg-red-900/40 text-red-300',
  high: 'border-orange-700 bg-orange-900/40 text-orange-300',
  medium: 'border-yellow-700 bg-yellow-900/40 text-yellow-300',
  low: 'border-blue-700 bg-blue-900/40 text-blue-300',
  clean: 'border-green-700 bg-green-900/40 text-green-300',
}

const SCORE_COLOR: Record<RiskLevel, string> = {
  critical: '#ef4444',
  high: '#f97316',
  medium: '#eab308',
  low: '#3b82f6',
  clean: '#22c55e',
}

const ACTION_BADGE: Record<ActionType, string> = {
  delete: 'border-red-700 bg-red-900/40 text-red-300',
  archive: 'border-orange-700 bg-orange-900/40 text-orange-300',
  review: 'border-yellow-700 bg-yellow-900/40 text-yellow-300',
  update: 'border-blue-700 bg-blue-900/40 text-blue-300',
  retain: 'border-green-700 bg-green-900/40 text-green-300',
}

const PRIORITY_STYLES: Record<string, { icon: React.ReactNode; label: string; cls: string }> = {
  immediate: {
    icon: <AlertTriangle className="size-3.5" />,
    label: 'Immediate',
    cls: 'text-red-400',
  },
  soon: { icon: <Clock className="size-3.5" />, label: 'Soon', cls: 'text-yellow-400' },
  monitor: {
    icon: <CheckCircle2 className="size-3.5" />,
    label: 'Monitor',
    cls: 'text-green-400',
  },
}

const HOLD_BADGE: Record<string, string> = {
  active: 'border-red-700 bg-red-900/40 text-red-300',
  released: 'border-green-700 bg-green-900/40 text-green-300',
  pending: 'border-yellow-700 bg-yellow-900/40 text-yellow-300',
  none: 'border-slate-600 bg-slate-700/40 text-slate-400',
}

const NEXT_STEPS: Record<ActionType, string> = {
  archive: 'Transfer to Records Management System (RMS) for long-term cold storage.',
  delete: 'Initiate deletion workflow through the legal hold release process before proceeding.',
  review:
    'Schedule review with the matter attorney or compliance officer within the next 30 days.',
  update:
    'Assign a document refresh task to the current custodian for content and metadata update.',
  retain: 'Flag as reviewed in the DMS and re-evaluate at the next scheduled retention cycle.',
}

const TYPE_ICON: Record<string, React.ReactNode> = {
  pdf: <FileType2 className="size-8 text-red-400" />,
  docx: <FileText className="size-8 text-blue-400" />,
  xlsx: <Sheet className="size-8 text-green-400" />,
  txt: <AlignLeft className="size-8 text-slate-400" />,
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function dateStr(d?: Date | string): string {
  if (!d) return 'Unknown'
  return new Date(d).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return 'Size unknown'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1048576).toFixed(1)} MB`
}

function gapYears(a: Date, b: Date): number {
  return (b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24 * 365.25)
}

function formatGap(years: number): string {
  if (years < 1 / 12) return '< 1 month'
  const months = Math.round(years * 12)
  if (months < 12) return `${months} month${months !== 1 ? 's' : ''}`
  const y = Math.floor(years)
  const m = Math.round((years - y) * 12)
  if (m === 0) return `${y} year${y !== 1 ? 's' : ''}`
  return `${y}y ${m}m`
}

function highlightEvidence(text: string): React.ReactNode {
  const pattern = /"([^"]+)"/g
  const nodes: React.ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index))
    nodes.push(
      <mark
        key={match.index}
        className="rounded bg-amber-500/20 px-0.5 text-amber-300 not-italic"
      >
        {match[0]}
      </mark>,
    )
    lastIndex = pattern.lastIndex
  }

  if (lastIndex < text.length) nodes.push(text.slice(lastIndex))
  return nodes.length > 0 ? <>{nodes}</> : <>{text}</>
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function AnalysisSkeleton() {
  return (
    <div className="min-h-screen animate-pulse bg-slate-900">
      <div className="h-14 border-b border-slate-700 bg-slate-800" />
      <div className="mx-auto max-w-7xl px-6 py-8">
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          <div className="space-y-4">
            <div className="h-24 rounded-xl bg-slate-800" />
            <div className="h-56 rounded-xl bg-slate-800" />
            <div className="h-12 rounded-xl bg-slate-800" />
            <div className="h-32 rounded-xl bg-slate-800" />
            <div className="h-10 rounded-xl bg-slate-800" />
          </div>
          <div className="space-y-4">
            <div className="h-10 w-72 rounded-xl bg-slate-800" />
            <div className="h-72 rounded-xl bg-slate-800" />
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Score Gauge ─────────────────────────────────────────────────────────────

function ScoreGauge({ score, risk }: { score: number; risk: RiskLevel }) {
  const color = SCORE_COLOR[risk]
  // PieChart/Pie is more reliable than RadialBarChart for a gauge because
  // recharts 3.x removed the `domain` prop from PolarAngleAxis, meaning
  // RadialBarChart cannot be constrained to a 0–100 scale.
  const gaugeData = [
    { value: score, fill: color },
    { value: 100 - score, fill: '#0f172a' },
  ]

  return (
    <div className="relative flex items-center justify-center">
      <PieChart width={180} height={180}>
        <Pie
          data={gaugeData}
          cx={90}
          cy={90}
          innerRadius={56}
          outerRadius={74}
          startAngle={90}
          endAngle={-270}
          dataKey="value"
          paddingAngle={0}
          stroke="none"
          label={false}
          labelLine={false}
        />
      </PieChart>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-black tabular-nums" style={{ color }}>
          {score}
        </span>
        <span className="text-xs text-slate-500">/ 100</span>
      </div>
    </div>
  )
}

// ─── Timeline ─────────────────────────────────────────────────────────────────

interface TimelineEvent {
  label: string
  date: Date | undefined
  description: string
}

function buildTimeline(file: UploadedFile, analysedAt: Date): TimelineEvent[] {
  // Use modifiedAt as best estimate for createdAt when createdAt is unavailable
  const createdAt = file.metadata.createdAt ?? file.metadata.modifiedAt
  const createdDesc = file.metadata.createdAt
    ? 'File originally authored'
    : 'Estimated from last modified date'

  return [
    {
      label: 'Document Created',
      date: createdAt,
      description: createdDesc,
    },
    {
      label: 'Last Modified',
      date: file.metadata.modifiedAt,
      description: 'Most recent content edit',
    },
    {
      label: 'Last Opened',
      date: file.metadata.lastOpenedAt,
      description: 'Most recent access',
    },
    {
      label: 'Analyzed',
      date: analysedAt,
      description: 'Zombie intelligence scan completed',
    },
  ]
}

function Timeline({ file, analysis }: { file: UploadedFile; analysis: ZombieAnalysis }) {
  const events = buildTimeline(file, new Date(analysis.analysedAt))

  return (
    <div className="space-y-0">
      {events.map((event, i) => {
        const knownDate = event.date
        const nextEvent = events[i + 1]
        const nextDate = nextEvent?.date
        const isLast = i === events.length - 1
        const isMissing = !knownDate

        let gap: number | null = null
        if (knownDate && nextDate) {
          gap = gapYears(new Date(knownDate), new Date(nextDate))
        }

        const staleGap = gap !== null && gap > 2

        return (
          <div key={i} className="relative pl-9">
            {!isLast && (
              <div
                className={cn(
                  'absolute left-[10px] top-7 w-0.5',
                  staleGap ? 'bg-red-500/60' : 'bg-slate-700',
                )}
                style={{ height: 'calc(100% - 12px)' }}
              />
            )}
            <div
              className={cn(
                'absolute left-0 top-1 flex h-5 w-5 items-center justify-center rounded-full border-2',
                isLast
                  ? 'border-slate-500 bg-slate-700'
                  : staleGap
                    ? 'border-red-500 bg-red-900/30'
                    : isMissing
                      ? 'border-slate-600 bg-slate-800'
                      : 'border-slate-500 bg-slate-700',
              )}
            >
              <div
                className={cn(
                  'h-2 w-2 rounded-full',
                  isLast
                    ? 'bg-slate-400'
                    : staleGap
                      ? 'bg-red-400'
                      : isMissing
                        ? 'bg-slate-600'
                        : 'bg-slate-400',
                )}
              />
            </div>

            <div className={cn('pb-7 pt-0.5', isLast && 'pb-0')}>
              <p
                className={cn(
                  'text-sm font-semibold',
                  staleGap
                    ? 'text-red-400'
                    : isMissing
                      ? 'text-slate-500'
                      : 'text-slate-200',
                )}
              >
                {event.label}
              </p>
              <p className="text-xs text-slate-400">
                {knownDate ? dateStr(knownDate) : 'Unknown'}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">{event.description}</p>

              {gap !== null && (
                <div
                  className={cn(
                    'mt-3 flex items-center gap-1.5 text-xs',
                    staleGap ? 'text-red-400' : 'text-slate-500',
                  )}
                >
                  {staleGap && <AlertTriangle className="size-3" />}
                  <span>
                    {formatGap(gap)} until next event
                    {staleGap && ' — stale gap detected'}
                  </span>
                </div>
              )}
            </div>
          </div>
        )
      })}

      <div className="mt-2 flex gap-3 rounded-xl border border-amber-700/40 bg-amber-900/10 p-4">
        <Zap className="mt-0.5 size-4 shrink-0 text-amber-400" />
        <p className="text-xs leading-relaxed text-amber-300/80">
          &ldquo;Documents with modification gaps exceeding 2 years are 3× more likely to contain
          outdated regulatory references.&rdquo;
        </p>
      </div>
    </div>
  )
}

// ─── Field Row ────────────────────────────────────────────────────────────────

function FieldRow({
  label,
  value,
  badge,
}: {
  label: string
  value: string
  badge?: string
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-sm">
      <span className="shrink-0 text-slate-500">{label}</span>
      {badge ? (
        <span className={cn('rounded border px-2 py-0.5 text-xs font-medium', badge)}>
          {value}
        </span>
      ) : (
        <span className="max-w-[160px] truncate text-right text-slate-200">{value || '—'}</span>
      )}
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AnalysisPage() {
  const { id } = useParams<{ id: string }>()
  const { files, analyses, addFile, setAnalysis } = useDocumentStore()
  const [mounted, setMounted] = useState(false)
  const [signalView, setSignalView] = useState<'rules' | 'ai'>('rules')
  const [loadingFromDb, setLoadingFromDb] = useState(false)
  const [dbChecked, setDbChecked] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  // BUG 2: If document not in store, try loading from DB
  useEffect(() => {
    if (!mounted || dbChecked) return
    setDbChecked(true)

    const { files: cur, analyses: curA } = useDocumentStore.getState()
    const hasFile = cur.some((f) => String(f.id) === String(id))
    const hasAnalysis = !!curA[id]
    if (hasFile && hasAnalysis) return

    setLoadingFromDb(true)
    fetch(`/api/documents/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((doc: Record<string, unknown> | null) => {
        if (!doc?.id) return
        const loadedFile: UploadedFile = {
          id: String(doc.id),
          name: String(doc.fileName ?? ''),
          size: (doc.fileSize as number) ?? 0,
          type: (doc.fileType as UploadedFile['type']) ?? 'txt',
          uploadedAt: new Date(String(doc.uploadedAt ?? new Date())),
          rawText: '',
          metadata: {
            author: (doc.ownerId as string | undefined) ?? undefined,
            modifiedAt: doc.lastModified ? new Date(String(doc.lastModified)) : undefined,
            lastOpenedAt: doc.lastOpened ? new Date(String(doc.lastOpened)) : undefined,
          },
          fromDb: true,
          filePath: (doc.filePath as string | undefined) ?? undefined,
        }
        const signals = (doc.signals as Array<{ signalType: string; signalValue: string; score: number; severity: string | null; layer: string }>) ?? []
        const loadedAnalysis: ZombieAnalysis = {
          fileId: String(doc.id),
          zombieScore: (doc.rulesScore as number) ?? 0,
          // rulesScore column holds final score; rulesScoreTrue holds the real rules-only score
          rulesScore: (doc.rulesScoreTrue as number | undefined) ?? (doc.rulesScore as number | undefined) ?? undefined,
          aiScore: (doc.aiScore as number | undefined) ?? undefined,
          confidenceScore: (doc.confidence as number) ?? 0,
          riskLevel: ((doc.riskLevel as RiskLevel) ?? 'clean'),
          indicators: signals.map((s) => ({
            category: s.signalType,
            evidence: s.signalValue,
            // severity stored in its own column; fall back to legacy rows that stored it in `layer`
            severity: (s.severity as RiskLevel | null) ?? (s.layer as RiskLevel),
            points: s.score,
            layer: s.layer === 'AI' ? 'AI' : 'rules',
          })),
          recommendations: doc.suggestedAction
            ? [{ action: doc.suggestedAction as ActionType, reason: 'Stored recommendation', priority: 'monitor' as const }]
            : [],
          analysedAt: new Date(String(doc.uploadedAt ?? new Date())),
          matterName: '',
          custodian: '',
          legalHoldStatus: (doc.hasLegalHold ? 'active' : 'none') as LegalHoldStatus,
          reviewStatus: ((doc.status ?? 'unreviewed') as ReviewStatus),
        }
        addFile(loadedFile)
        setAnalysis(String(doc.id), loadedAnalysis)
      })
      .catch(() => {})
      .finally(() => setLoadingFromDb(false))
  }, [mounted, dbChecked, id, addFile, setAnalysis])

  if (!mounted || loadingFromDb) return <AnalysisSkeleton />

  const file = files.find((f) => String(f.id) === String(id))
  const analysis = analyses[id]

  if (!file || !analysis) {
    return (
      <div className="flex min-h-[calc(100vh-56px)] flex-col items-center justify-center gap-4 bg-slate-900 text-slate-300">
        <FileText className="size-14 text-slate-700" />
        <p className="text-lg font-medium">Document not found</p>
        <p className="text-sm text-slate-500">
          This record may have been removed or the ID is invalid.
        </p>
        <Link
          href="/"
          className="text-sm text-slate-400 underline underline-offset-4 hover:text-slate-200"
        >
          ← Back to dashboard
        </Link>
      </div>
    )
  }

  const totalPoints = analysis.indicators.reduce((s, ind) => s + ind.points, 0)

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100">
      {/* Breadcrumb header */}
      <header className="border-b border-slate-700 bg-slate-800/60 px-6 py-3">
        <div className="mx-auto flex max-w-7xl items-center gap-2 text-sm">
          <Link
            href="/"
            className="flex items-center gap-1.5 text-slate-400 transition-colors hover:text-slate-200"
          >
            <ArrowLeft className="size-4" />
            Dashboard
          </Link>
          <span className="text-slate-600">/</span>
          <span className="max-w-sm truncate font-medium text-slate-200">{file.name}</span>
        </div>
      </header>

      {/* Two-column layout */}
      <main className="mx-auto max-w-7xl px-6 py-8">
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          {/* ── LEFT PANEL (sticky) ── */}
          <aside className="space-y-4 lg:sticky lg:top-6 lg:h-fit">
            {/* File identity */}
            <div className="rounded-xl border border-slate-700 bg-slate-800 p-5">
              <div className="flex items-start gap-3">
                <div className="rounded-lg border border-slate-700 bg-slate-900 p-2">
                  {TYPE_ICON[file.type] ?? <FileText className="size-8 text-slate-400" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-100">{file.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatBytes(file.size)} · {file.type.toUpperCase()}
                    {file.metadata.pageCount ? ` · ${file.metadata.pageCount}pp` : ''}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Location: {file.filePath && file.filePath !== file.name ? file.filePath : 'Uploaded directly'}
                  </p>
                </div>
              </div>
            </div>

            {/* Email metadata — shown only for .eml and .msg files */}
            {file.emailContent && (
              <div className="rounded-xl border border-purple-700/40 bg-purple-900/10 px-5 py-3">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-purple-400">
                  Email Metadata
                </p>
                <div className="divide-y divide-slate-700/60">
                  <FieldRow label="Subject" value={file.emailContent.subject || '—'} />
                  <FieldRow label="Sender" value={file.emailContent.sender || '—'} />
                  <FieldRow
                    label="Sent"
                    value={
                      file.emailContent.sentDate
                        ? dateStr(file.emailContent.sentDate)
                        : '—'
                    }
                  />
                  <FieldRow
                    label="Recipients"
                    value={
                      file.emailContent.recipients.length > 0
                        ? `${file.emailContent.recipients.length} address${file.emailContent.recipients.length !== 1 ? 'es' : ''}`
                        : 'None'
                    }
                  />
                  <FieldRow
                    label="Attachments"
                    value={String(file.emailContent.attachmentCount)}
                  />
                </div>
              </div>
            )}

            {/* Score gauge */}
            <div className="rounded-xl border border-slate-700 bg-slate-800 p-5">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Zombie Score
              </p>
              <ScoreGauge score={analysis.zombieScore} risk={analysis.riskLevel} />
              <div className="mt-4 flex justify-center">
                <span
                  className={cn(
                    'rounded-full border px-4 py-1.5 text-sm font-bold uppercase tracking-widest',
                    RISK_BADGE[analysis.riskLevel],
                  )}
                >
                  {analysis.riskLevel} risk
                </span>
              </div>
            </div>

            {/* Confidence */}
            <div className="rounded-xl border border-slate-700 bg-slate-800 px-5 py-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wide text-slate-500">
                  Confidence
                </span>
                <span className="font-bold text-slate-300">
                  {Math.round(analysis.confidenceScore * 100)}%
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-700">
                <div
                  className="h-full rounded-full bg-slate-400 transition-all"
                  style={{ width: `${Math.round(analysis.confidenceScore * 100)}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-600">Based on available metadata fields</p>
            </div>

            {/* eDiscovery fields */}
            <div className="rounded-xl border border-slate-700 bg-slate-800 px-5 py-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                eDiscovery
              </p>
              <div className="divide-y divide-slate-700/60">
                <FieldRow label="Matter" value={analysis.matterName || '—'} />
                <FieldRow label="Custodian" value={analysis.custodian || '—'} />
                <FieldRow
                  label="Legal Hold"
                  value={analysis.legalHoldStatus}
                  badge={HOLD_BADGE[analysis.legalHoldStatus]}
                />
                <FieldRow
                  label="Review"
                  value={analysis.reviewStatus}
                  badge={
                    analysis.reviewStatus === 'flagged'
                      ? 'border-red-700 bg-red-900/40 text-red-300'
                      : analysis.reviewStatus === 'reviewed'
                        ? 'border-green-700 bg-green-900/40 text-green-300'
                        : 'border-slate-600 bg-slate-700/40 text-slate-400'
                  }
                />
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-2">
              <Link href={`/report/${id}`} className="block">
                <Button className="w-full gap-2 bg-slate-100 text-slate-900 hover:bg-white">
                  <FileBarChart2 className="size-4" />
                  Generate Report
                </Button>
              </Link>
              <Link href="/upload" className="block">
                <Button
                  variant="outline"
                  className="w-full gap-2 border-slate-600 bg-transparent text-slate-300 hover:bg-slate-700 hover:text-slate-100"
                >
                  <ArrowLeft className="size-4" />
                  Back to Upload
                </Button>
              </Link>
            </div>
          </aside>

          {/* ── RIGHT PANEL: Tabs ── */}
          <section className="min-w-0">
            <Tabs defaultValue="evidence">
              <TabsList>
                <TabsTrigger value="evidence">
                  Evidence
                  {analysis.indicators.length > 0 && (
                    <span className="ml-2 rounded-full bg-red-900/60 px-1.5 py-0.5 text-xs text-red-300">
                      {analysis.indicators.length}
                    </span>
                  )}
                </TabsTrigger>
                <TabsTrigger value="timeline">Timeline</TabsTrigger>
                <TabsTrigger value="recommendations">Recommendations</TabsTrigger>
              </TabsList>

              {/* Evidence Tab */}
              <TabsContent value="evidence">
                {/* Content summary from AI */}
                {analysis.contentSummary && (
                  <div className="mb-4 rounded-xl border border-blue-700/40 bg-blue-900/10 px-4 py-3">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-blue-400">AI Document Summary</p>
                    <p className="text-sm text-slate-300">{analysis.contentSummary}</p>
                  </div>
                )}

                {/* Score breakdown with visible math */}
                {analysis.rulesScore !== undefined && (
                  <div className="mb-4 space-y-3 rounded-xl border border-slate-700 bg-slate-800 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Score Breakdown</p>

                    <div>
                      <div className="mb-1.5 flex justify-between text-xs">
                        <span className="font-semibold uppercase tracking-wide text-slate-400">Rules Score</span>
                        <span className="font-bold text-slate-300">{analysis.rulesScore}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-700">
                        <div className="h-full rounded-full bg-slate-400" style={{ width: `${analysis.rulesScore}%` }} />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 flex justify-between text-xs">
                        <span className={cn('font-semibold uppercase tracking-wide', analysis.aiScore !== undefined ? 'text-blue-400' : 'text-slate-600')}>
                          AI Score
                          {analysis.aiScore === undefined && (
                            <span className="ml-2 normal-case font-normal text-slate-600">AI analysis unavailable</span>
                          )}
                        </span>
                        <span className={cn('font-bold', analysis.aiScore !== undefined ? 'text-blue-300' : 'text-slate-600')}>
                          {analysis.aiScore ?? 0}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-700">
                        <div
                          className="h-full rounded-full bg-blue-500"
                          style={{ width: `${analysis.aiScore ?? 0}%` }}
                        />
                      </div>
                    </div>

                    <div className="border-t border-slate-700 pt-2">
                      <p className="text-xs text-slate-400 tabular-nums">
                        {analysis.aiScore !== undefined && analysis.aiScore > 0
                          ? `FINAL SCORE = (${analysis.rulesScore} × 55%) + (${analysis.aiScore} × 45%) = ${analysis.zombieScore}`
                          : `FINAL SCORE = ${analysis.zombieScore} (AI unavailable — using rules score)`}
                      </p>
                    </div>
                  </div>
                )}

                {analysis.indicators.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 rounded-xl border border-green-700/40 bg-green-900/10 py-12 text-center">
                    <CheckCircle2 className="size-10 text-green-500" />
                    <p className="font-semibold text-green-400">No zombie signals detected</p>
                    <p className="text-sm text-slate-500">
                      This document scored {analysis.zombieScore}/100. No indicators matched.
                    </p>
                  </div>
                ) : (() => {
                  const rulesSignals = analysis.indicators.filter((i) => i.layer !== 'AI')
                  const aiSignals = analysis.indicators.filter((i) => i.layer === 'AI')
                  return (
                    <div className="space-y-4">
                      {/* Toggle buttons */}
                      <div className="flex gap-2">
                        <button
                          onClick={() => setSignalView('rules')}
                          className={cn(
                            'flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors',
                            signalView === 'rules'
                              ? 'border-slate-500 bg-slate-700 text-slate-100'
                              : 'border-slate-700 bg-transparent text-slate-400 hover:bg-slate-800 hover:text-slate-200',
                          )}
                        >
                          Rules Signals
                          <span className="rounded-full bg-slate-600/60 px-1.5 py-0.5 text-xs">
                            {rulesSignals.length}
                          </span>
                        </button>
                        <button
                          onClick={() => setSignalView('ai')}
                          className={cn(
                            'flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors',
                            signalView === 'ai'
                              ? 'border-blue-500/60 bg-blue-900/40 text-blue-200'
                              : 'border-slate-700 bg-transparent text-slate-400 hover:bg-slate-800 hover:text-slate-200',
                          )}
                        >
                          AI Signals
                          <span className={cn(
                            'rounded-full px-1.5 py-0.5 text-xs',
                            aiSignals.length > 0 ? 'bg-blue-900/60 text-blue-300' : 'bg-slate-700/60 text-slate-500',
                          )}>
                            {aiSignals.length}
                          </span>
                        </button>
                      </div>

                      {/* Rules Signals table */}
                      {signalView === 'rules' && (
                        <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-800">
                          <Table>
                            <TableHeader>
                              <TableRow className="border-slate-700 hover:bg-transparent">
                                <TableHead className="text-slate-500">Category</TableHead>
                                <TableHead className="text-slate-500">Evidence</TableHead>
                                <TableHead className="text-slate-500">Severity</TableHead>
                                <TableHead className="text-right text-slate-500">Points</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {rulesSignals.map((ind, i) => (
                                <TableRow key={i} className="border-slate-700 hover:bg-slate-700/30">
                                  <TableCell className="whitespace-nowrap text-sm font-medium text-slate-200">
                                    {ind.category}
                                  </TableCell>
                                  <TableCell className="text-sm text-slate-400">
                                    {highlightEvidence(ind.evidence)}
                                  </TableCell>
                                  <TableCell>
                                    <span className={cn('rounded border px-2 py-0.5 text-xs font-semibold', RISK_BADGE[ind.severity])}>
                                      {ind.severity}
                                    </span>
                                  </TableCell>
                                  <TableCell className="text-right text-sm font-bold tabular-nums text-slate-300">
                                    +{ind.points}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      )}

                      {/* AI Signals table */}
                      {signalView === 'ai' && (
                        aiSignals.length > 0 ? (
                          <div className="overflow-hidden rounded-xl border border-blue-700/40 bg-blue-900/5">
                            <Table>
                              <TableHeader>
                                <TableRow className="border-blue-700/20 hover:bg-transparent">
                                  <TableHead className="text-slate-500">Category</TableHead>
                                  <TableHead className="text-slate-500">Finding</TableHead>
                                  <TableHead className="text-slate-500">Severity</TableHead>
                                  <TableHead className="text-right text-slate-500">AI Score Contribution</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {aiSignals.map((ind, i) => (
                                  <TableRow key={i} className="border-blue-700/20 hover:bg-blue-900/10">
                                    <TableCell className="whitespace-nowrap text-sm font-medium text-blue-200">
                                      {ind.category}
                                    </TableCell>
                                    <TableCell className="text-sm text-slate-400">
                                      {ind.evidence}
                                    </TableCell>
                                    <TableCell>
                                      <span className={cn('rounded border px-2 py-0.5 text-xs font-semibold', RISK_BADGE[ind.severity])}>
                                        {ind.severity}
                                      </span>
                                    </TableCell>
                                    <TableCell className="text-right text-xs text-blue-400 tabular-nums">
                                      Via AI score ({analysis.aiScore ?? 0})
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                            {analysis.aiReasoning && (
                              <div className="border-t border-blue-700/30 px-5 py-3 text-xs italic text-slate-500">
                                AI reasoning: {analysis.aiReasoning}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-700 bg-slate-800 py-10 text-center">
                            <p className="text-sm text-slate-400">
                              AI analysis did not run — check GROQ_API_KEY in .env.local
                            </p>
                          </div>
                        )
                      )}
                    </div>
                  )
                })()}
              </TabsContent>

              {/* Timeline Tab */}
              <TabsContent value="timeline">
                <div className="rounded-xl border border-slate-700 bg-slate-800 p-6">
                  <div className="mb-6 flex items-center gap-2">
                    <Info className="size-4 text-slate-500" />
                    <p className="text-xs text-slate-500">
                      Gaps{' '}
                      <span className="font-medium text-red-400">&gt; 2 years</span> are
                      highlighted as staleness risk factors.
                    </p>
                  </div>
                  <Timeline file={file} analysis={analysis} />
                </div>
              </TabsContent>

              {/* Recommendations Tab */}
              <TabsContent value="recommendations">
                {analysis.recommendations.length === 0 ? (
                  <div className="rounded-xl border border-slate-700 bg-slate-800 py-12 text-center text-slate-500">
                    No recommendations generated.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {analysis.recommendations.map((rec, i) => {
                      const priority = PRIORITY_STYLES[rec.priority]
                      // Always use current zombieScore in reason text — prevents stale baked-in scores
                      const reason = rec.reason.replace(
                        /Zombie score of \d+/g,
                        `Zombie score of ${analysis.zombieScore}`,
                      )
                      return (
                        <div
                          key={i}
                          className="space-y-4 rounded-xl border border-slate-700 bg-slate-800 p-6"
                        >
                          <div className="flex flex-wrap items-center gap-3">
                            <span
                              className={cn(
                                'rounded-lg border px-3 py-1.5 text-sm font-bold uppercase tracking-wide',
                                ACTION_BADGE[rec.action],
                              )}
                            >
                              {rec.action}
                            </span>
                            <span
                              className={cn(
                                'flex items-center gap-1.5 text-xs font-semibold',
                                priority.cls,
                              )}
                            >
                              {priority.icon}
                              Priority: {priority.label}
                            </span>
                          </div>
                          <div>
                            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                              Reason
                            </p>
                            <p className="text-sm text-slate-300">{reason}</p>
                          </div>
                          <div>
                            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                              Suggested Next Step
                            </p>
                            <p className="text-sm text-slate-400">{NEXT_STEPS[rec.action]}</p>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </section>
        </div>
      </main>
    </div>
  )
}
