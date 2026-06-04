'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import { useDocumentStore } from '@/lib/store/useDocumentStore'
import type { RiskLevel } from '@/types'
import { cn } from '@/lib/utils'
import {
  ShieldAlert,
  Search,
  BarChart3,
  FileText,
  Play,
  Upload,
  ChevronRight,
  Clock,
  AlertTriangle,
  FileBarChart2,
  Trash2,
} from 'lucide-react'

// ─── Style maps ──────────────────────────────────────────────────────────────

const RISK_COLOR_HEX: Record<RiskLevel, string> = {
  critical: '#ef4444',
  high: '#f97316',
  medium: '#eab308',
  low: '#3b82f6',
  clean: '#22c55e',
}

const RISK_BADGE: Record<RiskLevel, string> = {
  critical: 'border-red-700 bg-red-900/40 text-red-300',
  high: 'border-orange-700 bg-orange-900/40 text-orange-300',
  medium: 'border-yellow-700 bg-yellow-900/40 text-yellow-300',
  low: 'border-blue-700 bg-blue-900/40 text-blue-300',
  clean: 'border-green-700 bg-green-900/40 text-green-300',
}

const RISK_BAR_BG: Record<RiskLevel, string> = {
  critical: 'bg-red-500',
  high: 'bg-orange-500',
  medium: 'bg-yellow-500',
  low: 'bg-blue-500',
  clean: 'bg-green-500',
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return 'Size unknown'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1048576).toFixed(1)} MB`
}

// ─── Landing Hero ─────────────────────────────────────────────────────────────

const FEATURES = [
  {
    icon: <Search className="size-6 text-red-400" />,
    title: 'Detect',
    desc: 'Automatically surface zombie documents using 40+ intelligent signals across metadata, content, and ownership.',
    color: 'border-red-700/40 bg-red-900/10',
  },
  {
    icon: <BarChart3 className="size-6 text-amber-400" />,
    title: 'Analyze',
    desc: 'Deep content scoring with temporal staleness, policy language detection, and entity risk assessment.',
    color: 'border-amber-700/40 bg-amber-900/10',
  },
  {
    icon: <FileBarChart2 className="size-6 text-blue-400" />,
    title: 'Report',
    desc: 'Generate formal eDiscovery investigation reports with findings, risk assessments, and recommended actions.',
    color: 'border-blue-700/40 bg-blue-900/10',
  },
]

function LandingHero({ onDemoLoad }: { onDemoLoad: () => void }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-900 px-6 py-16 text-center">
      {/* Brand */}
      <div className="mb-6 flex items-center gap-3">
        <div className="rounded-xl border border-red-700/40 bg-red-900/20 p-3">
          <ShieldAlert className="size-10 text-red-400" />
        </div>
      </div>
      <h1 className="text-4xl font-black tracking-tight text-slate-100 sm:text-5xl">
        Zombie Document{' '}
        <span className="bg-gradient-to-r from-red-400 to-orange-400 bg-clip-text text-transparent">
          Intelligence Copilot
        </span>
      </h1>
      <p className="mt-4 max-w-xl text-lg text-slate-400">
        eDiscovery Document Risk Analysis Platform
      </p>
      <p className="mt-2 max-w-lg text-sm text-slate-600">
        Identify outdated, superseded, and high-risk documents before they become a legal liability.
      </p>

      {/* Feature cards */}
      <div className="mt-12 grid max-w-3xl gap-4 sm:grid-cols-3">
        {FEATURES.map((f) => (
          <div
            key={f.title}
            className={cn(
              'rounded-xl border p-5 text-left',
              f.color,
            )}
          >
            <div className="mb-3 w-fit rounded-lg border border-slate-700 bg-slate-800 p-2">
              {f.icon}
            </div>
            <p className="mb-1 font-bold text-slate-200">{f.title}</p>
            <p className="text-xs leading-relaxed text-slate-500">{f.desc}</p>
          </div>
        ))}
      </div>

      {/* CTAs */}
      <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
        <Link
          href="/upload"
          className="flex items-center gap-2 rounded-xl bg-red-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-red-900/40 transition-all hover:bg-red-500"
        >
          <Upload className="size-4" />
          Start Analysis
          <ChevronRight className="size-4" />
        </Link>
        <button
          onClick={onDemoLoad}
          className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-6 py-3 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-700 hover:text-slate-100"
        >
          <Play className="size-4" />
          Load Demo Data
        </button>
      </div>
    </div>
  )
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

const TOOLTIP_STYLE = {
  contentStyle: {
    background: '#1e293b',
    border: '1px solid #334155',
    borderRadius: '8px',
    fontSize: '12px',
  },
  itemStyle: { color: '#e2e8f0' },
  labelStyle: { color: '#94a3b8' },
}

function MetricCard({
  label,
  value,
  sub,
  icon,
  highlight,
}: {
  label: string
  value: string | number
  sub?: string
  icon: React.ReactNode
  highlight?: boolean
}) {
  return (
    <div
      className={cn(
        'rounded-xl border p-5',
        highlight
          ? 'border-red-700/50 bg-red-900/10'
          : 'border-slate-700 bg-slate-800',
      )}
    >
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {icon}
        {label}
      </div>
      <p
        className={cn(
          'text-3xl font-black tabular-nums',
          highlight ? 'text-red-300' : 'text-slate-100',
        )}
      >
        {value}
      </p>
      {sub && <p className="mt-1 text-xs text-slate-600">{sub}</p>}
    </div>
  )
}

function SummaryDashboard() {
  const { files, analyses, clearAll } = useDocumentStore()
  const [showClearConfirm, setShowClearConfirm] = useState(false)

  const analysedFiles = files.filter((f) => analyses[f.id])
  const zombieFiles = analysedFiles.filter((f) => (analyses[f.id]?.zombieScore ?? 0) > 60)
  const criticalFiles = analysedFiles.filter((f) => analyses[f.id]?.riskLevel === 'critical')
  const hoursSaved = (zombieFiles.length * 2.5).toFixed(1)

  // Pie data — risk distribution
  const riskGroups: Record<RiskLevel, number> = {
    critical: 0, high: 0, medium: 0, low: 0, clean: 0,
  }
  analysedFiles.forEach((f) => {
    const risk = analyses[f.id]?.riskLevel
    if (risk) riskGroups[risk]++
  })
  const pieData = (Object.keys(riskGroups) as RiskLevel[])
    .filter((k) => riskGroups[k] > 0)
    .map((k) => ({ name: k.charAt(0).toUpperCase() + k.slice(1), value: riskGroups[k], color: RISK_COLOR_HEX[k] }))

  // Bar data — deduplicate by fileName to prevent double bars when store has dupes
  const barData = analysedFiles
    .filter((f, i, arr) => arr.findIndex((x) => x.name === f.name) === i)
    .map((f) => ({
      name: f.name.length > 22 ? f.name.slice(0, 22) + '…' : f.name,
      score: analyses[f.id]?.zombieScore ?? 0,
      fill: RISK_COLOR_HEX[analyses[f.id]?.riskLevel ?? 'clean'],
    }))

  const handleClearAll = async () => {
    try {
      await fetch('/api/documents/all', { method: 'DELETE' })
    } catch {
      // ignore — clear store regardless
    }
    clearAll()
    setShowClearConfirm(false)
  }

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100">
      {/* Confirmation dialog */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-800 p-6 shadow-xl">
            <p className="mb-2 text-base font-bold text-slate-100">Delete all documents?</p>
            <p className="mb-6 text-sm text-slate-400">
              This will permanently delete all analyzed documents from the database. This cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowClearConfirm(false)}
                className="rounded-lg border border-slate-600 px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={handleClearAll}
                className="flex items-center gap-2 rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-red-600"
              >
                <Trash2 className="size-4" />
                Delete All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="border-b border-slate-700 bg-slate-800 px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <ShieldAlert className="size-6 text-red-400" />
            <div>
              <p className="font-bold text-slate-200">Zombie Doc Copilot</p>
              <p className="text-xs text-slate-500">eDiscovery Intelligence Platform</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowClearConfirm(true)}
              className="flex items-center gap-2 rounded-lg border border-red-700 px-4 py-2 text-sm font-medium text-red-400 transition-colors hover:bg-red-900/30"
            >
              <Trash2 className="size-4" />
              Clear All
            </button>
            <Link
              href="/upload"
              className="flex items-center gap-2 rounded-lg bg-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-600"
            >
              <Upload className="size-4" />
              Upload More
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-8">
        {/* Metric cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Documents Analyzed"
            value={analysedFiles.length}
            icon={<FileText className="size-3.5" />}
          />
          <MetricCard
            label="Zombie Documents"
            value={zombieFiles.length}
            sub="Score > 60"
            icon={<AlertTriangle className="size-3.5" />}
            highlight={zombieFiles.length > 0}
          />
          <MetricCard
            label="Critical Risk"
            value={criticalFiles.length}
            sub="Immediate action required"
            icon={<ShieldAlert className="size-3.5" />}
            highlight={criticalFiles.length > 0}
          />
          <MetricCard
            label="Review Hours Saved"
            value={`${hoursSaved} hrs`}
            sub={`${zombieFiles.length} zombies × 2.5 hrs`}
            icon={<Clock className="size-3.5" />}
          />
        </div>

        {/* Charts row */}
        <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
          {/* Pie chart */}
          <div className="rounded-xl border border-slate-700 bg-slate-800 p-5">
            <p className="mb-4 text-sm font-semibold text-slate-300">Risk Distribution</p>
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="45%"
                    innerRadius={55}
                    outerRadius={75}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {pieData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip {...TOOLTIP_STYLE} />
                  <Legend
                    wrapperStyle={{ fontSize: '11px', color: '#94a3b8', paddingTop: '8px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-[220px] items-center justify-center text-sm text-slate-600">
                No data
              </div>
            )}
          </div>

          {/* Bar chart */}
          <div className="rounded-xl border border-slate-700 bg-slate-800 p-5">
            <p className="mb-4 text-sm font-semibold text-slate-300">Zombie Scores by Document</p>
            {barData.length > 0 ? (
              <ResponsiveContainer width="100%" height={Math.max(180, barData.length * 38 + 40)}>
                <BarChart
                  data={barData}
                  layout="vertical"
                  margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke="#334155"
                  />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fill: '#64748b', fontSize: 10 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={150}
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip {...TOOLTIP_STYLE} />
                  <Bar dataKey="score" radius={[0, 4, 4, 0]} maxBarSize={22}>
                    {barData.map((entry, i) => (
                      <Cell key={i} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-[180px] items-center justify-center text-sm text-slate-600">
                No data
              </div>
            )}
          </div>
        </div>

        {/* Documents table */}
        <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-800">
          <div className="border-b border-slate-700 px-5 py-3 text-sm font-semibold text-slate-300">
            Documents
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-left">Filename</th>
                  <th className="px-4 py-3 text-left">Score</th>
                  <th className="px-4 py-3 text-left">Risk</th>
                  <th className="px-4 py-3 text-left">Top Finding</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/60">
                {analysedFiles.map((file) => {
                  const analysis = analyses[file.id]
                  if (!analysis) return null
                  const topFinding = analysis.indicators[0]
                  return (
                    <tr key={file.id} className="hover:bg-slate-700/30 transition-colors">
                      <td className="max-w-[220px] px-5 py-3">
                        <div className="flex items-center gap-2">
                          <p className="truncate font-medium text-slate-200">{file.name}</p>
                          {file.fromDb && (
                            <span className="shrink-0 rounded border border-purple-700 bg-purple-900/30 px-1.5 py-0.5 text-xs font-medium text-purple-300">
                              DB
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600">{formatBytes(file.size)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-700">
                            <div
                              className={cn('h-full rounded-full', RISK_BAR_BG[analysis.riskLevel])}
                              style={{ width: `${analysis.zombieScore}%` }}
                            />
                          </div>
                          <span className="tabular-nums text-xs text-slate-400">
                            {analysis.zombieScore}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'rounded border px-2 py-0.5 text-xs font-semibold uppercase',
                            RISK_BADGE[analysis.riskLevel],
                          )}
                        >
                          {analysis.riskLevel}
                        </span>
                      </td>
                      <td className="max-w-[200px] px-4 py-3">
                        <p className="truncate text-xs text-slate-400">
                          {topFinding ? (
                            <>
                              <span className="text-slate-300">{topFinding.category}</span>
                              {' — '}
                              {topFinding.evidence}
                            </>
                          ) : (
                            <span className="text-slate-600">No indicators</span>
                          )}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/analysis/${file.id}`}
                          className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-700 hover:text-slate-100"
                        >
                          View
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  )
}

// ─── Root Page ────────────────────────────────────────────────────────────────

function DashboardSkeleton() {
  return (
    <div className="min-h-screen animate-pulse bg-slate-900">
      <div className="h-14 border-b border-slate-700 bg-slate-800" />
      <div className="mx-auto max-w-7xl px-6 py-8 space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-800" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
          <div className="h-64 rounded-xl bg-slate-800" />
          <div className="h-64 rounded-xl bg-slate-800" />
        </div>
        <div className="h-64 rounded-xl bg-slate-800" />
      </div>
    </div>
  )
}

export default function HomePage() {
  const { files, loadDemoData } = useDocumentStore()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!mounted) return <DashboardSkeleton />

  const handleDemoLoad = () => {
    loadDemoData()
    // No router.push needed — Zustand store change triggers re-render automatically
  }

  if (files.length === 0) {
    return <LandingHero onDemoLoad={handleDemoLoad} />
  }

  return <SummaryDashboard />
}
