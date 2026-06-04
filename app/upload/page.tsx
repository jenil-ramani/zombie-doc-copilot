'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import { useDocumentStore } from '@/lib/store/useDocumentStore'
import { parseFile } from '@/lib/parsers'
import { analyzeDocument } from '@/lib/intelligence/scorer'
import { analyzeEmailDocument } from '@/lib/intelligence/email-scorer'
import type { FileType, RiskLevel, UploadedFile } from '@/types'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  Upload,
  FileText,
  Sheet,
  FileType2,
  AlignLeft,
  Loader2,
  CheckCircle2,
  XCircle,
  ChevronRight,
  LayoutDashboard,
  Play,
  ArrowLeft,
} from 'lucide-react'

// ─── Types ───────────────────────────────────────────────────────────────────

type FileStatus = 'parsing' | 'analyzing' | 'complete' | 'error' | 'cached'

interface QueueItem {
  file: File
  id: string
  status: FileStatus
  zombieScore?: number
  riskLevel?: RiskLevel
  previouslyAnalyzed?: boolean
  previousDate?: string
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function generateId(): string {
  return `file-${Math.random().toString(36).slice(2, 9)}-${Date.now()}`
}

function getFileType(name: string): FileType {
  const ext = name.split('.').pop()?.toLowerCase()
  if (ext === 'pdf') return 'pdf'
  if (ext === 'docx') return 'docx'
  if (ext === 'xlsx' || ext === 'xls') return 'xlsx'
  if (ext === 'eml') return 'eml'
  if (ext === 'msg') return 'msg'
  return 'txt'
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1048576).toFixed(1)} MB`
}

const ACCEPTED_EXTS = ['.pdf', '.docx', '.xlsx', '.txt', '.eml', '.msg']

// ─── Sub-components ───────────────────────────────────────────────────────────

const TYPE_ICON: Record<FileType, React.ReactNode> = {
  pdf: <FileType2 className="size-4 text-red-400" />,
  docx: <FileText className="size-4 text-blue-400" />,
  xlsx: <Sheet className="size-4 text-green-400" />,
  txt: <AlignLeft className="size-4 text-slate-400" />,
  eml: <AlignLeft className="size-4 text-purple-400" />,
  msg: <AlignLeft className="size-4 text-purple-400" />,
}

const TYPE_BADGE: Record<FileType, string> = {
  pdf: 'border-red-700 bg-red-900/40 text-red-300',
  docx: 'border-blue-700 bg-blue-900/40 text-blue-300',
  xlsx: 'border-green-700 bg-green-900/40 text-green-300',
  txt: 'border-slate-600 bg-slate-700/40 text-slate-300',
  eml: 'border-purple-700 bg-purple-900/40 text-purple-300',
  msg: 'border-purple-700 bg-purple-900/40 text-purple-300',
}

const SCORE_COLOR: Record<RiskLevel, string> = {
  critical: 'text-red-400',
  high: 'text-orange-400',
  medium: 'text-yellow-400',
  low: 'text-blue-400',
  clean: 'text-green-400',
}

function TypeBadge({ type }: { type: FileType }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-semibold uppercase tracking-wide',
        TYPE_BADGE[type],
      )}
    >
      {type}
    </span>
  )
}

function StatusCell({
  status,
  zombieScore,
  riskLevel,
}: {
  status: FileStatus
  zombieScore?: number
  riskLevel?: RiskLevel
}) {
  if (status === 'parsing') {
    return (
      <span className="inline-flex items-center gap-1.5 text-slate-400">
        <Loader2 className="size-3.5 animate-spin" />
        Parsing…
      </span>
    )
  }
  if (status === 'analyzing') {
    return (
      <span className="inline-flex items-center gap-1.5 text-amber-400">
        <Loader2 className="size-3.5 animate-spin" />
        AI is reading content…
      </span>
    )
  }
  if (status === 'cached') {
    return (
      <span className="inline-flex items-center gap-1.5 text-purple-400">
        <CheckCircle2 className="size-3.5" />
        From cache
      </span>
    )
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center gap-1.5 text-red-400">
        <XCircle className="size-3.5" />
        Error
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-green-400">
      <CheckCircle2 className="size-3.5" />
      Complete
      {zombieScore !== undefined && riskLevel && (
        <span className={cn('ml-1 font-bold tabular-nums', SCORE_COLOR[riskLevel])}>
          {zombieScore}
        </span>
      )}
    </span>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function UploadPage() {
  const router = useRouter()
  const { addFile, setAnalysis, files: storeFiles, analyses: storeAnalyses, matterName, custodian, setMatter, loadDemoData, persistToApi } =
    useDocumentStore()

  const [queue, setQueue] = useState<QueueItem[]>([])
  const [localMatter, setLocalMatter] = useState(matterName)
  const [localCustodian, setLocalCustodian] = useState(custodian)
  const [dragOver, setDragOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Keep store in sync when inputs change
  useEffect(() => {
    setMatter(localMatter, localCustodian)
  }, [localMatter, localCustodian, setMatter])

  const updateItem = useCallback((id: string, patch: Partial<QueueItem>) => {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  }, [])

  const processFile = useCallback(
    async (item: QueueItem, matter: string, custodianName: string) => {
      try {
        // Phase 1: parse
        const parsed = await parseFile(item.file)

        // Phase 2: analyze
        updateItem(item.id, { status: 'analyzing' })
        const uploaded: UploadedFile = {
          id: item.id,
          name: item.file.name,
          size: item.file.size,
          type: getFileType(item.file.name),
          uploadedAt: new Date(),
          rawText: parsed.text,
          metadata: parsed.metadata,
          emailContent: parsed.emailContent,
          filePath: item.file.webkitRelativePath || item.file.name,
        }

        // Use email-specific scorer for .eml/.msg files; standard scorer for all others
        // Both are now async (AI layer embedded)
        const fileType = getFileType(item.file.name)
        const baseAnalysis =
          (fileType === 'eml' || fileType === 'msg') && parsed.emailContent
            ? await analyzeEmailDocument(uploaded, parsed.emailContent)
            : await analyzeDocument(uploaded)
        const analysis = { ...baseAnalysis, matterName: matter, custodian: custodianName }

        // Phase 3: store + persist
        addFile(uploaded)
        setAnalysis(item.id, analysis)
        void persistToApi(item.id)

        updateItem(item.id, {
          status: 'complete',
          zombieScore: analysis.zombieScore,
          riskLevel: analysis.riskLevel,
        })
        toast.success(`Analysis complete: ${item.file.name}`)
      } catch {
        updateItem(item.id, { status: 'error' })
        toast.error(`Failed to process: ${item.file.name}`)
      }
    },
    [addFile, setAnalysis, updateItem, persistToApi],
  )

  const enqueueFiles = useCallback(
    (files: FileList | File[]) => {
      const matter = localMatter
      const custodianName = localCustodian

      const incoming = Array.from(files).filter((f) => {
        const ext = '.' + f.name.split('.').pop()?.toLowerCase()
        return ACCEPTED_EXTS.includes(ext)
      })

      setQueue((prev) => {
        const inQueue = new Set(prev.map((i) => i.file.name))
        const fresh = incoming.filter((f) => !inQueue.has(f.name))

        const cachedItems: QueueItem[] = []
        const newItems: QueueItem[] = []

        for (const file of fresh) {
          // Check if this file was previously analyzed (matched by name + size)
          const existingFile = storeFiles.find(
            (sf) => sf.name === file.name && sf.size === file.size,
          )
          if (existingFile && storeAnalyses[existingFile.id]) {
            const analysis = storeAnalyses[existingFile.id]
            cachedItems.push({
              file,
              id: existingFile.id,
              status: 'cached',
              zombieScore: analysis.zombieScore,
              riskLevel: analysis.riskLevel,
              previouslyAnalyzed: true,
              previousDate: new Date(analysis.analysedAt).toLocaleDateString('en-US', {
                month: 'short', day: 'numeric', year: 'numeric',
              }),
            })
          } else {
            newItems.push({ file, id: generateId(), status: 'parsing' })
          }
        }

        // Kick off processing only for non-cached items
        setTimeout(() => {
          for (const item of newItems) processFile(item, matter, custodianName)
        }, 0)
        return [...prev, ...cachedItems, ...newItems]
      })
    },
    [localMatter, localCustodian, processFile],
  )

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    enqueueFiles(e.dataTransfer.files)
  }

  const hasCompleted = queue.some((i) => i.status === 'complete')

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100">
      {/* ── Header ── */}
      <header className="border-b border-slate-700 bg-slate-800 px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div className="flex items-center gap-2 text-sm">
            <Link
              href="/"
              className="flex items-center gap-1.5 text-slate-400 transition-colors hover:text-slate-200"
            >
              <ArrowLeft className="size-4" />
              Dashboard
            </Link>
            <span className="text-slate-600">/</span>
            <span className="font-medium text-slate-200">Upload Documents</span>
          </div>
          <p className="text-xs text-slate-500">All processing is local — no data leaves your browser</p>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-6 py-8">
        {/* ── 1. Matter / Custodian ── */}
        <div className="grid gap-4 rounded-xl border border-slate-700 bg-slate-800 p-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-400" htmlFor="matter">
              Matter Name
            </label>
            <input
              id="matter"
              type="text"
              value={localMatter}
              onChange={(e) => setLocalMatter(e.target.value)}
              placeholder="e.g. Acme Corp Litigation 2024"
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-400" htmlFor="custodian">
              Custodian
            </label>
            <input
              id="custodian"
              type="text"
              value={localCustodian}
              onChange={(e) => setLocalCustodian(e.target.value)}
              placeholder="e.g. Jane Smith"
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
            />
          </div>
        </div>

        {/* ── 2. Drop Zone ── */}
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center gap-4 rounded-xl border-2 border-dashed py-16 text-center transition-colors',
            dragOver
              ? 'border-slate-500 bg-slate-800/80'
              : 'border-slate-700 bg-slate-800/30 hover:border-slate-600 hover:bg-slate-800/50',
          )}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-700/60">
            <Upload className="size-6 text-slate-400" />
          </div>
          <div>
            <p className="font-semibold text-slate-200">Drop files here or click to upload</p>
            <p className="mt-1 text-sm text-slate-500">PDF, DOCX, XLSX, TXT — processed locally</p>
          </div>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.xlsx,.txt,.eml,.msg"
            className="hidden"
            onChange={(e) => e.target.files && enqueueFiles(e.target.files)}
          />
        </div>

        {/* ── 3. File Queue Table ── */}
        {queue.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-800">
            <div className="border-b border-slate-700 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Queue — {queue.length} file{queue.length !== 1 ? 's' : ''}
            </div>
            <Table>
              <TableHeader>
                <TableRow className="border-slate-700 hover:bg-transparent">
                  <TableHead className="w-8 text-slate-500" />
                  <TableHead className="text-slate-500">Filename</TableHead>
                  <TableHead className="text-slate-500">Size</TableHead>
                  <TableHead className="text-slate-500">Type</TableHead>
                  <TableHead className="text-slate-500">Status</TableHead>
                  <TableHead className="text-slate-500">Score</TableHead>
                  <TableHead className="text-slate-500" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {queue.map((item) => {
                  const type = getFileType(item.file.name)
                  return (
                    <TableRow key={item.id} className="border-slate-700 hover:bg-slate-700/30">
                      <TableCell>{TYPE_ICON[type]}</TableCell>
                      <TableCell className="max-w-xs">
                        <span className="truncate text-sm font-medium text-slate-200 block">
                          {item.file.name}
                        </span>
                        {item.previouslyAnalyzed && item.previousDate && (
                          <span className="text-xs text-purple-400">
                            Previously analyzed on {item.previousDate}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm tabular-nums text-slate-400">
                        {formatBytes(item.file.size)}
                      </TableCell>
                      <TableCell>
                        <TypeBadge type={type} />
                      </TableCell>
                      <TableCell>
                        <StatusCell
                          status={item.status}
                          zombieScore={item.zombieScore}
                          riskLevel={item.riskLevel}
                        />
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {(item.status === 'complete' || item.status === 'cached') && item.zombieScore !== undefined && item.riskLevel ? (
                          <span className={cn('text-sm font-bold', SCORE_COLOR[item.riskLevel])}>
                            {item.zombieScore}
                            <span className="ml-1 text-xs font-normal text-slate-500">/ 100</span>
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {(item.status === 'complete' || item.status === 'cached') ? (
                          <div className="flex items-center gap-2 flex-wrap">
                            <Link href={`/analysis/${item.id}`}>
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-slate-600 bg-transparent text-slate-300 hover:bg-slate-700 hover:text-slate-100 gap-1"
                              >
                                View Analysis
                                <ChevronRight className="size-3" />
                              </Button>
                            </Link>
                            {item.previouslyAnalyzed && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-purple-400 hover:text-purple-200 text-xs"
                                onClick={() => {
                                  // Force re-analysis by replacing the cached item with a fresh one
                                  const newId = generateId()
                                  setQueue((prev) =>
                                    prev.map((qi) =>
                                      qi.id === item.id
                                        ? { ...qi, id: newId, status: 'parsing', previouslyAnalyzed: false }
                                        : qi,
                                    ),
                                  )
                                  setTimeout(() =>
                                    processFile(
                                      { file: item.file, id: newId, status: 'parsing' },
                                      localMatter,
                                      localCustodian,
                                    ), 0)
                                }}
                              >
                                Re-analyze
                              </Button>
                            )}
                          </div>
                        ) : item.status === 'error' ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-slate-500 hover:text-slate-300"
                            onClick={() => {
                              setQueue((prev) => prev.filter((i) => i.id !== item.id))
                            }}
                          >
                            Remove
                          </Button>
                        ) : (
                          <span className="text-slate-600 text-xs">Processing…</span>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {/* ── 4. Bottom Actions ── */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-800 px-5 py-4">
          <Button
            variant="outline"
            className="border-slate-600 bg-transparent text-slate-300 hover:bg-slate-700 hover:text-slate-100 gap-2"
            onClick={() => {
              loadDemoData()
              router.push('/')
            }}
          >
            <Play className="size-4" />
            Load Demo Data
          </Button>

          <Button
            disabled={!hasCompleted}
            className="gap-2 bg-slate-100 text-slate-900 hover:bg-white disabled:opacity-40"
            onClick={() => router.push('/')}
          >
            <LayoutDashboard className="size-4" />
            View Summary
          </Button>
        </div>
      </main>
    </div>
  )
}
