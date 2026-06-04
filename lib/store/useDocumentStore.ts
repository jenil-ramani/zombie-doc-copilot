import { create } from 'zustand'
import type { UploadedFile, ZombieAnalysis } from '@/types'

const LS_KEY = 'zombie-doc-store'

function saveToLocalStorage(files: UploadedFile[], analyses: Record<string, ZombieAnalysis>) {
  try {
    if (typeof window === 'undefined') return
    localStorage.setItem(LS_KEY, JSON.stringify({ files, analyses }))
  } catch {
    // Quota exceeded or private mode — silently skip
  }
}

function deduplicateFiles(files: UploadedFile[]): UploadedFile[] {
  // Keep the latest entry per (name + size) key
  const seen = new Map<string, UploadedFile>()
  for (const file of files) {
    seen.set(`${file.name}::${file.size}`, file)
  }
  return [...seen.values()]
}

function loadFromLocalStorage(): { files: UploadedFile[]; analyses: Record<string, ZombieAnalysis> } | null {
  try {
    if (typeof window === 'undefined') return null
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { files: UploadedFile[]; analyses: Record<string, ZombieAnalysis> }
    return { files: deduplicateFiles(parsed.files ?? []), analyses: parsed.analyses ?? {} }
  } catch {
    return null
  }
}

interface DocumentStore {
  files: UploadedFile[]
  analyses: Record<string, ZombieAnalysis>
  activeFileId: string | null
  matterName: string
  custodian: string
  addFile: (file: UploadedFile) => void
  setAnalysis: (fileId: string, analysis: ZombieAnalysis) => void
  setActiveFile: (id: string) => void
  setMatter: (name: string, custodian: string) => void
  loadDemoData: () => void
  // NEW: persistence actions (additive — do not affect existing behaviour)
  persistToApi: (fileId: string) => Promise<void>
  hydrateFromApi: () => Promise<void>
  clearAll: () => void
}

const DEMO_FILES: UploadedFile[] = [
  {
    id: 'demo-001',
    name: 'HR_Policy_2018.docx',
    size: 245000,
    type: 'docx',
    uploadedAt: new Date('2026-06-03'),
    rawText:
      'This HR Policy document references Windows 7 workstations and Office 2016 suite installations. ' +
      'NOTE: This document has been superseded by HR Policy 2023. This was an interim policy pending ' +
      'full review and approval. Owner unknown — please contact HR administration for current guidance. ' +
      'All employees must follow the updated procedures outlined in the 2023 revision.',
    metadata: {
      modifiedAt: new Date('2018-03-15'),
      author: 'admin',
      wordCount: 3240,
    },
  },
  {
    id: 'demo-002',
    name: 'Q3_Financial_Tracker_2019.xlsx',
    size: 189000,
    type: 'xlsx',
    uploadedAt: new Date('2026-06-03'),
    rawText:
      'Q3 2019 projections — legacy reporting format. Data pulled from SharePoint 2013 reporting portal. ' +
      'DO NOT USE - replaced by FY2023 Financial Dashboard. This tracker uses the old column schema ' +
      'from the pre-migration environment. Contact Finance for current reporting templates.',
    metadata: {
      modifiedAt: new Date('2019-09-30'),
      author: 'unknown',
      wordCount: 0,
    },
  },
  {
    id: 'demo-003',
    name: 'IT_Security_Procedure_v1_DRAFT.pdf',
    size: 412000,
    type: 'pdf',
    uploadedAt: new Date('2026-06-03'),
    rawText:
      'IT Security Procedure v1 DRAFT — TBC awaiting approval from CISO. Applies to Internet Explorer ' +
      'and Java 7 environments only. This is a temporary procedure in effect until the full security ' +
      'framework is ratified. All workstations running legacy Java 7 must comply. ' +
      'Status: TBC — awaiting approval. Do not distribute externally.',
    metadata: {
      modifiedAt: new Date('2020-11-10'),
      author: 'IT Department',
      wordCount: 5100,
    },
  },
]

const DEMO_ANALYSES: Record<string, ZombieAnalysis> = {
  'demo-001': {
    fileId: 'demo-001',
    zombieScore: 88,
    confidenceScore: 0.85,
    riskLevel: 'critical',
    indicators: [
      {
        category: 'Document Age',
        evidence: 'Last modified 8 years ago (March 2018)',
        severity: 'critical',
        points: 30,
      },
      {
        category: 'Outdated Technology',
        evidence: 'Found "windows 7" — no longer supported OS',
        severity: 'medium',
        points: 5,
      },
      {
        category: 'Outdated Technology',
        evidence: 'Found "office 2016" — EOL software reference',
        severity: 'medium',
        points: 5,
      },
      {
        category: 'Outdated Policy Language',
        evidence: 'Found "superseded by hr policy 2023" and "interim policy"',
        severity: 'high',
        points: 8,
      },
      {
        category: 'Orphan Signal',
        evidence: 'Found "owner unknown" — document has no assigned owner',
        severity: 'medium',
        points: 4,
      },
    ],
    recommendations: [
      {
        action: 'archive',
        reason:
          'Critical zombie score (88) — document superseded by HR Policy 2023 and must be archived or disposed of immediately',
        priority: 'immediate',
      },
      {
        action: 'review',
        reason: 'Confirm active legal hold status with matter counsel before final disposal',
        priority: 'immediate',
      },
    ],
    analysedAt: new Date('2026-06-03T09:00:00Z'),
    matterName: 'Henderson v. Acme Corp',
    custodian: 'Sarah Mitchell',
    legalHoldStatus: 'active',
    reviewStatus: 'flagged',
  },
  'demo-002': {
    fileId: 'demo-002',
    zombieScore: 74,
    confidenceScore: 0.70,
    riskLevel: 'high',
    indicators: [
      {
        category: 'Document Age',
        evidence: 'Last modified 7 years ago (September 2019)',
        severity: 'high',
        points: 25,
      },
      {
        category: 'Outdated Technology',
        evidence: 'Found "sharepoint 2013" — decommissioned platform',
        severity: 'medium',
        points: 5,
      },
      {
        category: 'Outdated Policy Language',
        evidence: 'Found "do not use - replaced" — explicit deprecation marker',
        severity: 'high',
        points: 4,
      },
      {
        category: 'Outdated Policy Language',
        evidence: 'Found "legacy reporting format" — content is no longer current',
        severity: 'medium',
        points: 4,
      },
    ],
    recommendations: [
      {
        action: 'review',
        reason:
          'High zombie score (74) — document marked "do not use" but remains on legal hold; review before any use or distribution',
        priority: 'soon',
      },
    ],
    analysedAt: new Date('2026-06-03T09:00:10Z'),
    matterName: 'Henderson v. Acme Corp',
    custodian: 'James Okafor',
    legalHoldStatus: 'pending',
    reviewStatus: 'unreviewed',
  },
  'demo-003': {
    fileId: 'demo-003',
    zombieScore: 65,
    confidenceScore: 0.75,
    riskLevel: 'high',
    indicators: [
      {
        category: 'Document Age',
        evidence: 'Last modified 6 years ago (November 2020)',
        severity: 'high',
        points: 20,
      },
      {
        category: 'Outdated Technology',
        evidence: 'Found "internet explorer" and "java 7" — both end-of-life',
        severity: 'medium',
        points: 10,
      },
      {
        category: 'Filename Version Signal',
        evidence: 'Filename contains "_draft" and "v1." — version lineage unclear',
        severity: 'medium',
        points: 10,
      },
      {
        category: 'Orphan Signal',
        evidence: 'Found "tbc — awaiting approval" — ownership and status unresolved',
        severity: 'medium',
        points: 4,
      },
    ],
    recommendations: [
      {
        action: 'update',
        reason:
          'Zombie score (65) indicates outdated technology references and unresolved draft status; document requires immediate refresh',
        priority: 'soon',
      },
    ],
    analysedAt: new Date('2026-06-03T09:00:20Z'),
    matterName: 'Internal Audit 2024',
    custodian: 'IT Department',
    legalHoldStatus: 'none',
    reviewStatus: 'unreviewed',
  },
}

export const useDocumentStore = create<DocumentStore>((set) => ({
  files: [],
  analyses: {},
  activeFileId: null,
  matterName: '',
  custodian: '',
  addFile: (file) =>
    set((state) => {
      const dupIdx = state.files.findIndex(
        (f) => f.name === file.name && f.size === file.size,
      )
      if (dupIdx >= 0) {
        // Update existing entry in place — prevents duplicate rows in dashboard
        const updated = [...state.files]
        updated[dupIdx] = file
        return { files: updated }
      }
      return { files: [...state.files, file] }
    }),
  setAnalysis: (fileId, analysis) =>
    set((state) => ({ analyses: { ...state.analyses, [fileId]: analysis } })),
  setActiveFile: (id) => set({ activeFileId: id }),
  setMatter: (name, custodian) => set({ matterName: name, custodian }),
  loadDemoData: () =>
    set({
      files: DEMO_FILES,
      analyses: DEMO_ANALYSES,
      matterName: 'Henderson v. Acme Corp',
      custodian: 'Sarah Mitchell',
    }),

  clearAll: () => {
    try {
      if (typeof window !== 'undefined') localStorage.removeItem(LS_KEY)
    } catch {
      // ignore
    }
    set({ files: [], analyses: {}, activeFileId: null })
  },

  persistToApi: async (fileId) => {
    const { files, analyses } = useDocumentStore.getState()
    const file = files.find((f) => f.id === fileId)
    const analysis = analyses[fileId]
    if (!file || !analysis) return

    // Always save to localStorage as fallback
    saveToLocalStorage(files, analyses)

    try {
      await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file, analysis }),
      })
    } catch {
      // API unavailable — localStorage already saved above
    }
  },

  hydrateFromApi: async () => {
    try {
      const res = await fetch('/api/documents')
      if (!res.ok) throw new Error('API unavailable')

      type DbRow = {
        id: string; fileName: string; fileType: string; uploadedAt: string
        ownerId: string | null; lastModified: string | null; lastOpened: string | null
        hasLegalHold: number; fileSize: number; filePath: string | null
        riskLevel: string | null; confidence: number | null; rulesScore: number | null
        aiScore: number | null; rulesScoreTrue: number | null
        status: string | null; suggestedAction: string | null
      }
      const rows: DbRow[] = await res.json()

      const { files: existing } = useDocumentStore.getState()
      // Deduplicate by fileName — don't re-add files already in the store
      const existingNames = new Set(existing.map((f) => f.name))

      const newFiles: UploadedFile[] = []
      const newAnalyses: Record<string, ZombieAnalysis> = {}

      for (const row of rows) {
        if (existingNames.has(row.fileName)) continue // already in store by fileName

        const file: UploadedFile = {
          id: row.id,
          name: row.fileName,
          size: row.fileSize ?? 0,
          type: row.fileType as import('@/types').FileType,
          uploadedAt: new Date(row.uploadedAt),
          rawText: '',
          metadata: {
            author: row.ownerId ?? undefined,
            modifiedAt: row.lastModified ? new Date(row.lastModified) : undefined,
            lastOpenedAt: row.lastOpened ? new Date(row.lastOpened) : undefined,
          },
          fromDb: true,
          filePath: row.filePath ?? undefined,
        }

        const analysis: ZombieAnalysis = {
          fileId: row.id,
          zombieScore: row.rulesScore ?? 0,
          // rulesScore column holds the final score; rulesScoreTrue holds the real rules-only score
          rulesScore: row.rulesScoreTrue ?? row.rulesScore ?? undefined,
          aiScore: row.aiScore ?? undefined,
          confidenceScore: row.confidence ?? 0,
          riskLevel: (row.riskLevel as import('@/types').RiskLevel) ?? 'clean',
          indicators: [],
          recommendations: row.suggestedAction
            ? [{ action: row.suggestedAction as import('@/types').ActionType, reason: 'Stored recommendation', priority: 'monitor' as const }]
            : [],
          analysedAt: new Date(row.uploadedAt),
          matterName: '',
          custodian: '',
          legalHoldStatus: row.hasLegalHold ? 'active' : 'none',
          reviewStatus: (row.status as import('@/types').ReviewStatus) ?? 'unreviewed',
        }

        newFiles.push(file)
        newAnalyses[row.id] = analysis
      }

      if (newFiles.length > 0) {
        useDocumentStore.setState((state) => ({
          files: [...state.files, ...newFiles],
          analyses: { ...state.analyses, ...newAnalyses },
        }))
      }
    } catch {
      // Fallback: restore from localStorage if store is empty
      const { files } = useDocumentStore.getState()
      if (files.length === 0) {
        const saved = loadFromLocalStorage()
        if (saved) {
          useDocumentStore.setState({ files: saved.files, analyses: saved.analyses })
        }
      }
    }
  },
}))
