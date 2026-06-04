'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useDocumentStore } from '@/lib/store/useDocumentStore'
import type { RiskLevel, ActionType } from '@/types'
import { cn } from '@/lib/utils'
import { ArrowLeft, Printer, FileText } from 'lucide-react'

// ─── Style maps ──────────────────────────────────────────────────────────────

const RISK_BADGE_PRINT: Record<RiskLevel, string> = {
  critical: 'border-red-300 bg-red-50 text-red-700',
  high: 'border-orange-300 bg-orange-50 text-orange-700',
  medium: 'border-yellow-300 bg-yellow-50 text-yellow-700',
  low: 'border-blue-300 bg-blue-50 text-blue-700',
  clean: 'border-green-300 bg-green-50 text-green-700',
}

const ACTION_LABEL: Record<ActionType, string> = {
  archive: 'Archive',
  delete: 'Delete / Dispose',
  review: 'Legal Review',
  update: 'Update / Refresh',
  retain: 'Retain',
}

const PRIORITY_LABEL: Record<string, string> = {
  immediate: 'Immediate',
  soon: 'Soon',
  monitor: 'Monitor',
}

const PRIORITY_BADGE: Record<string, string> = {
  immediate: 'border-red-300 bg-red-50 text-red-700',
  soon: 'border-yellow-300 bg-yellow-50 text-yellow-700',
  monitor: 'border-green-300 bg-green-50 text-green-700',
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function dateStr(d?: Date | string): string {
  if (!d) return 'Unknown'
  return new Date(d).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

function todayStr(): string {
  return new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1048576).toFixed(1)} MB`
}

function assessmentParagraph(score: number, risk: RiskLevel, filename: string): string {
  if (score > 80) {
    return `This document ("${filename}") exhibits critical zombie characteristics and presents immediate legal and operational risk to the matter. The intelligence engine has detected multiple high-severity indicators including significant temporal staleness, superseded content markers, and evidence of ownership uncertainty. The document's current state suggests it is no longer fit for purpose and may contain outdated regulatory references, defunct entity information, or superseded policy language. Immediate archival or disposal action is recommended pending formal legal hold verification.`
  }
  if (score > 60) {
    return `This document ("${filename}") shows significant signs of obsolescence and may pose legal discovery risk if not addressed promptly. Several indicators flagged by the intelligence engine suggest the document contains outdated references, deprecated policy language, or stale entity information. While not immediately critical, the identified signals warrant structured attention. A formal legal review is recommended within the next 30 days to determine appropriate disposition.`
  }
  if (score > 40) {
    return `This document ("${filename}") shows moderate zombie indicators that may represent elevated risk under sustained eDiscovery scrutiny. While the document is not immediately critical, the intelligence engine has identified signals suggesting content refresh or custodian confirmation may be warranted. The document should be reviewed and updated at the next available scheduled opportunity to ensure ongoing compliance and accuracy.`
  }
  return `This document ("${filename}") appears current and relevant based on available metadata and content analysis. The intelligence engine detected minimal zombie signals, and the document does not exhibit characteristics associated with high-risk obsolescence. Standard retention protocols apply. The document should be reviewed at the next scheduled retention cycle to confirm continued relevance.`
}

type RiskTier = 'High' | 'Medium' | 'Low'

function classifyRisks(score: number): {
  legal: RiskTier
  financial: RiskTier
  operational: RiskTier
} {
  return {
    legal: score > 60 ? 'High' : score > 40 ? 'Medium' : 'Low',
    financial: score > 80 ? 'High' : score > 60 ? 'Medium' : 'Low',
    operational: score > 60 ? 'High' : score > 40 ? 'Medium' : 'Low',
  }
}

const RISK_TIER_BADGE: Record<RiskTier, string> = {
  High: 'border-red-300 bg-red-50 text-red-700',
  Medium: 'border-yellow-300 bg-yellow-50 text-yellow-700',
  Low: 'border-green-300 bg-green-50 text-green-700',
}

const RISK_TIER_DESC: Record<string, Record<RiskTier, string>> = {
  legal: {
    High: 'Document may contain privileged or superseded content creating discovery exposure.',
    Medium: 'Document contains some dated legal references that should be reviewed.',
    Low: 'No significant legal risk indicators detected.',
  },
  financial: {
    High: 'Stale financial terms, outdated pricing, or superseded agreements may create liability.',
    Medium: 'Financial terms may require verification against current agreements.',
    Low: 'No significant financial risk indicators detected.',
  },
  operational: {
    High: 'Outdated procedures or ownership gaps may disrupt operational continuity.',
    Medium: 'Some operational references are outdated and may cause confusion.',
    Low: 'No significant operational risk indicators detected.',
  },
}

// ─── Section components ───────────────────────────────────────────────────────

function SectionHeader({ number, title }: { number: string; title: string }) {
  return (
    <div className="mb-4 flex items-baseline gap-3 border-b border-gray-200 pb-2">
      <span className="text-xs font-bold text-gray-400">SECTION {number}</span>
      <h2 className="text-base font-bold uppercase tracking-wide text-gray-700">{title}</h2>
    </div>
  )
}

function PropertyTable({ rows }: { rows: [string, string][] }) {
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k} className="border-b border-gray-100">
            <td className="w-40 py-2 pr-4 text-xs font-semibold uppercase tracking-wide text-gray-400">
              {k}
            </td>
            <td className="py-2 text-gray-800 break-all">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ReportPage() {
  const { id } = useParams<{ id: string }>()
  const { files, analyses } = useDocumentStore()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!mounted) {
    return (
      <div className="min-h-screen animate-pulse bg-gray-100">
        <div className="h-14 border-b border-gray-200 bg-white" />
        <div className="mx-auto max-w-4xl px-4 py-8">
          <div className="rounded-xl bg-white shadow-sm">
            <div className="h-36 rounded-t-xl bg-gray-800" />
            <div className="space-y-6 p-8">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-20 rounded-lg bg-gray-100" />
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  const file = files.find((f) => f.id === id)
  const analysis = analyses[id]

  if (!file || !analysis) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white text-gray-500">
        <FileText className="size-14 text-gray-200" />
        <p className="font-medium text-gray-400">Report not found</p>
        <Link href="/" className="text-sm text-blue-600 underline underline-offset-4">
          ← Back to dashboard
        </Link>
      </div>
    )
  }

  const risks = classifyRisks(analysis.zombieScore)
  const summary = assessmentParagraph(analysis.zombieScore, analysis.riskLevel, file.name)

  return (
    <>
      {/* Print CSS */}
      <style>{`
        @media print {
          .print-hide { display: none !important; }
          body { background: white !important; }
          @page { margin: 1.5cm; }
        }
      `}</style>

      <div className="min-h-screen bg-gray-100">
        {/* Toolbar — hidden when printing */}
        <div className="print-hide sticky top-0 z-10 border-b border-gray-200 bg-white px-6 py-3">
          <div className="mx-auto flex max-w-4xl items-center justify-between">
            <div className="flex items-center gap-2 text-sm">
              <Link
                href={`/analysis/${id}`}
                className="flex items-center gap-1.5 text-gray-500 transition-colors hover:text-gray-800"
              >
                <ArrowLeft className="size-4" />
                Back to Analysis
              </Link>
            </div>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50"
            >
              <Printer className="size-4" />
              Print Report
            </button>
          </div>
        </div>

        {/* Report body */}
        <main className="mx-auto max-w-4xl px-4 py-8">
          <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-200">
            {/* ── Report Header ── */}
            <div className="border-b border-gray-200 bg-gray-900 p-8 text-center rounded-t-xl">
              <p className="text-xs font-bold uppercase tracking-[0.3em] text-gray-400">
                Zombie Document Intelligence Copilot
              </p>
              <h1 className="mt-2 text-2xl font-black uppercase tracking-widest text-white">
                Investigation Report
              </h1>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-6 text-xs text-gray-400">
                <span>
                  <span className="font-semibold text-gray-300">Matter: </span>
                  {analysis.matterName || '—'}
                </span>
                <span className="text-gray-600">|</span>
                <span>
                  <span className="font-semibold text-gray-300">Custodian: </span>
                  {analysis.custodian || '—'}
                </span>
                <span className="text-gray-600">|</span>
                <span>
                  <span className="font-semibold text-gray-300">Date: </span>
                  {todayStr()}
                </span>
              </div>
              <div className="mt-5">
                <span className="rounded border border-red-700 bg-red-900/60 px-4 py-1 text-xs font-bold uppercase tracking-[0.2em] text-red-300">
                  Confidential
                </span>
              </div>
            </div>

            <div className="space-y-8 p-8">
              {/* ── Section 1: Document Profile ── */}
              <section>
                <SectionHeader number="1" title="Document Profile" />
                <PropertyTable
                  rows={[
                    ['Filename', file.name],
                    ['File Type', file.type.toUpperCase()],
                    ['File Size', formatBytes(file.size)],
                    ['Author', file.metadata.author ?? 'Unknown'],
                    ['Date Created', dateStr(file.metadata.createdAt)],
                    ['Date Modified', dateStr(file.metadata.modifiedAt)],
                    ['Last Opened', dateStr(file.metadata.lastOpenedAt)],
                    ['Page Count', file.metadata.pageCount?.toString() ?? '—'],
                    ['Word Count', file.metadata.wordCount?.toLocaleString() ?? '—'],
                    ['Legal Hold', analysis.legalHoldStatus.charAt(0).toUpperCase() + analysis.legalHoldStatus.slice(1)],
                    ['Review Status', analysis.reviewStatus.charAt(0).toUpperCase() + analysis.reviewStatus.slice(1)],
                  ]}
                />
              </section>

              {/* ── Section 2: Zombie Assessment ── */}
              <section>
                <SectionHeader number="2" title="Zombie Assessment" />
                <div className="mb-5 flex flex-wrap items-start gap-6">
                  <div className="text-center">
                    <p className="text-6xl font-black tabular-nums text-gray-800">
                      {analysis.zombieScore}
                    </p>
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                      Zombie Score / 100
                    </p>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-gray-400">Risk Level</span>
                      <span
                        className={cn(
                          'rounded border px-2.5 py-0.5 text-xs font-bold uppercase',
                          RISK_BADGE_PRINT[analysis.riskLevel],
                        )}
                      >
                        {analysis.riskLevel}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-gray-400">Confidence</span>
                      <span className="text-sm font-bold text-gray-700">
                        {Math.round(analysis.confidenceScore * 100)}%
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-gray-400">Analysed</span>
                      <span className="text-xs text-gray-600">{dateStr(analysis.analysedAt)}</span>
                    </div>
                  </div>
                </div>
                <div className="rounded-lg border border-gray-100 bg-gray-50 p-4 text-sm leading-relaxed text-gray-700">
                  {summary}
                </div>
              </section>

              {/* ── Section 3: Evidence Findings ── */}
              <section>
                <SectionHeader number="3" title="Evidence Findings" />
                {analysis.indicators.length === 0 ? (
                  <p className="text-sm text-gray-400 italic">
                    No zombie indicators were detected in this document.
                  </p>
                ) : (
                  <ol className="space-y-3">
                    {analysis.indicators.map((ind, i) => (
                      <li key={i} className="flex gap-4">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-bold text-gray-500">
                          {i + 1}
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-gray-800">
                            {ind.category}
                            <span
                              className={cn(
                                'ml-2 rounded border px-1.5 py-0.5 text-xs font-semibold',
                                RISK_BADGE_PRINT[ind.severity],
                              )}
                            >
                              {ind.severity}
                            </span>
                            <span className="ml-2 text-xs font-normal text-gray-400">
                              +{ind.points} pts
                            </span>
                          </p>
                          <p className="mt-0.5 text-sm text-gray-600">{ind.evidence}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              {/* ── Section 4: Risk Assessment ── */}
              <section>
                <SectionHeader number="4" title="Risk Assessment" />
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b-2 border-gray-200 text-xs font-bold uppercase tracking-wide text-gray-400">
                      <th className="py-2 pr-4 text-left">Risk Category</th>
                      <th className="py-2 pr-4 text-left">Level</th>
                      <th className="py-2 text-left">Assessment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {(
                      [
                        ['legal', 'Legal Risk', risks.legal],
                        ['financial', 'Financial Risk', risks.financial],
                        ['operational', 'Operational Risk', risks.operational],
                      ] as [string, string, RiskTier][]
                    ).map(([key, label, tier]) => (
                      <tr key={key}>
                        <td className="py-3 pr-4 font-semibold text-gray-700">{label}</td>
                        <td className="py-3 pr-4">
                          <span
                            className={cn(
                              'rounded border px-2.5 py-0.5 text-xs font-bold',
                              RISK_TIER_BADGE[tier],
                            )}
                          >
                            {tier}
                          </span>
                        </td>
                        <td className="py-3 text-gray-600 text-sm">
                          {RISK_TIER_DESC[key][tier]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              {/* ── Section 5: Recommendations ── */}
              <section>
                <SectionHeader number="5" title="Recommendations" />
                {analysis.recommendations.length === 0 ? (
                  <p className="text-sm italic text-gray-400">No recommendations generated.</p>
                ) : (
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="border-b-2 border-gray-200 text-xs font-bold uppercase tracking-wide text-gray-400">
                        <th className="py-2 pr-4 text-left">Priority</th>
                        <th className="py-2 pr-4 text-left">Action</th>
                        <th className="py-2 text-left">Rationale</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {analysis.recommendations.map((rec, i) => (
                        <tr key={i}>
                          <td className="py-3 pr-4">
                            <span
                              className={cn(
                                'rounded border px-2.5 py-0.5 text-xs font-bold',
                                PRIORITY_BADGE[rec.priority],
                              )}
                            >
                              {PRIORITY_LABEL[rec.priority]}
                            </span>
                          </td>
                          <td className="py-3 pr-4 font-semibold text-gray-700">
                            {ACTION_LABEL[rec.action]}
                          </td>
                          <td className="py-3 text-gray-600">{rec.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </div>

            {/* Footer */}
            <div className="rounded-b-xl border-t border-gray-200 bg-gray-50 px-8 py-4 text-center text-xs text-gray-400">
              Generated by Zombie Document Intelligence Copilot &nbsp;|&nbsp; Confidential &nbsp;|&nbsp;{' '}
              {todayStr()}
            </div>
          </div>
        </main>
      </div>
    </>
  )
}
