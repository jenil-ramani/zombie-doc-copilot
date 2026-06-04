# Zombie Document Intelligence Copilot — Session Documentation

> **Project:** zombie-doc-copilot  
> **Repository:** https://github.com/jenil-ramani/zombie-doc-copilot  
> **Session date:** 2026-06-04  
> **Stack:** Next.js 16.2.7 · TypeScript · Zustand · better-sqlite3 · Recharts · Tailwind CSS · Shadcn/UI · Groq (LLaMA 3.1) · Sonner

---

## What This App Does

An eDiscovery tool that detects **zombie documents** — files that are outdated, superseded, abandoned, or otherwise risky to retain. Each document receives a **zombie score (0–100)** derived from two independent layers:

| Layer | Weight | Method |
|-------|--------|--------|
| Rules | 55% | Deterministic scoring on age, keywords, filename patterns, metadata, file size |
| AI | 45% | LLM content analysis via Groq (LLaMA 3.1-8b-instant) |

Final score = `(rulesScore × 0.55) + (aiScore × 0.45)`

---

## Tech Stack

| Concern | Package | Notes |
|---------|---------|-------|
| Framework | `next@16.2.7` | App Router, server components |
| UI components | `shadcn`, `@base-ui/react`, `lucide-react` | Dark theme throughout |
| Styling | `tailwindcss@4`, `clsx`, `tailwind-merge` | |
| State | `zustand@5` | + localStorage fallback |
| Database | `better-sqlite3@12` | WAL mode, `zombie-docs.db` |
| Charts | `recharts@3.8.1` | PieChart, BarChart |
| PDF parsing | `pdfjs-dist@6` | |
| DOCX parsing | `mammoth@1.12` | |
| XLSX parsing | `xlsx@0.18.5` | |
| Email parsing | custom | RFC 2822 EML + CFBF MSG heuristic |
| AI (LLM) | `groq-sdk@1.2` | LLaMA 3.1-8b-instant via `/api/ai-analyze` |
| Toasts | `sonner@2` | Per-file progress feedback |

---

## Project Structure

```
zombie-doc-copilot/
├── app/
│   ├── page.tsx                  # Dashboard (summary cards, charts, docs table)
│   ├── layout.tsx
│   ├── globals.css
│   ├── upload/page.tsx           # Drag-drop uploader with live queue table
│   ├── analysis/[id]/page.tsx    # Document detail (Evidence, Timeline, Recommendations)
│   ├── report/[id]/page.tsx      # Formal report (printable)
│   └── api/
│       ├── documents/route.ts    # GET all, POST save document + analysis
│       ├── documents/[id]/route.ts # GET single document with signals
│       ├── stats/route.ts        # GET zombie statistics
│       └── ai-analyze/route.ts   # POST → Groq AI analysis
├── components/
│   ├── NavBar.tsx
│   └── ui/
│       ├── table.tsx
│       └── tabs.tsx
├── lib/
│   ├── utils.ts
│   ├── intelligence/
│   │   ├── keywords.ts           # OUTDATED_TECH_KEYWORDS, OUTDATED_POLICY_KEYWORDS, etc.
│   │   ├── scorer.ts             # analyzeDocument() — rules + AI combined, async
│   │   ├── email-scorer.ts       # analyzeEmailDocument() — email adjustments
│   │   └── ai-analyzer.ts        # analyzeWithAI() — client-side fetch to /api/ai-analyze
│   ├── parsers/
│   │   ├── index.ts              # parseFile() dispatcher
│   │   └── email-parser.ts       # parseEml(), parseMsg()
│   ├── store/
│   │   └── useDocumentStore.ts   # Zustand store with SQLite sync
│   └── database/
│       ├── db.ts                 # SQLite init + schema migrations
│       └── queries.ts            # saveDocument(), getAllDocuments(), getDocumentById(), getZombieStats()
├── types/index.ts                # FileType, ZombieAnalysis, UploadedFile, etc.
├── zombie-docs.db                # SQLite data file (WAL mode)
├── .env.local                    # GROQ_API_KEY
└── next.config.ts
```

---

## Key Types (`types/index.ts`)

```typescript
type FileType = 'pdf' | 'docx' | 'xlsx' | 'txt' | 'eml' | 'msg'
type RiskLevel = 'critical' | 'high' | 'medium' | 'low' | 'clean'

interface ZombieIndicator {
  category: string
  evidence: string
  severity: RiskLevel
  points: number
  layer?: 'rules' | 'AI'       // distinguishes source in Evidence tab
}

interface ZombieAnalysis {
  fileId: string
  zombieScore: number           // final blended score
  rulesScore?: number           // rules-only (55% weight)
  aiScore?: number              // AI-only (45% weight)
  confidenceScore: number
  riskLevel: RiskLevel
  indicators: ZombieIndicator[]
  recommendations: Recommendation[]
  contentSummary?: string       // AI one-sentence description
  aiReasoning?: string          // AI plain-english explanation
  analysedAt: Date
  legalHoldStatus: LegalHoldStatus
  reviewStatus: ReviewStatus
}

interface UploadedFile {
  id: string
  name: string
  size: number
  type: FileType
  uploadedAt: Date
  rawText: string
  metadata: FileMetadata
  emailContent?: EmailContent   // present for .eml / .msg
  fromDb?: boolean              // true if hydrated from SQLite, not fresh upload
  filePath?: string
}
```

---

## Scoring Rules (`lib/intelligence/scorer.ts`)

All rules run synchronously before the AI call. Scores are capped at 100.

### Age (max 30 pts)
| Age | Points |
|-----|--------|
| ≥ 3 years | 30 |
| ≥ 1 year | 15 |
| ≥ 6 months | 5 |

### Content Keywords (max 35 pts)
- Outdated tech keywords (`OUTDATED_TECH_KEYWORDS`) — up to 15 pts (5 per hit)
- Outdated policy language (`OUTDATED_POLICY_KEYWORDS`) — up to 12 pts
- Orphan signals (`ORPHAN_SIGNALS`) — up to 8 pts
- Old year references (`OLD_YEAR_PATTERN`, pre-2022) — up to 10 pts

### Filename Signals (max 15 pts existing, unlimited new)
| Pattern | Points |
|---------|--------|
| VERSION_FILENAME_SIGNALS match | 5 each (max 15) |
| `DRAFT` in name | +20 |
| `old`, `archive`, `backup`, `copy`, `temp` as word | +15 |
| `_v1`, `_v2`, `_old`, `_bak` suffix | +10 |

### File Size
| Condition | Points |
|-----------|--------|
| < 1 KB (stub) | +15 |
| > 50 MB (bloated) | +10 |
| Unrecognized extension | +10 |

### Ownership (max 20 pts)
| Condition | Points |
|-----------|--------|
| No author | +20 |
| Author is `admin`/`user`/`unknown` | +10 |
| Author is generic system email (`noreply@`, `admin@`, etc.) | +20 |

### Metadata Integrity
| Condition | Points |
|-----------|--------|
| Modified date before created date | +25 (critical) |
| Opened once on creation day, never since | +15 |

### Email-Specific (`lib/intelligence/email-scorer.ts`)
| Condition | Points |
|-----------|--------|
| Sent more than 30 days ago | age rule applies |
| No sender | +25 |
| Zero recipients | +25 (new) |
| Sender on free email domain (gmail/yahoo/etc.) | +15 (new) |
| Active FWD/RE chain | −10 |

### Risk Thresholds
| Score | Risk Level |
|-------|-----------|
| 81–100 | critical |
| 61–80 | high |
| 41–60 | medium |
| 21–40 | low |
| 0–20 | clean |

---

## AI Layer (`lib/intelligence/ai-analyzer.ts` + `app/api/ai-analyze/route.ts`)

- Client calls `analyzeWithAI()` → `POST /api/ai-analyze`
- Server calls **Groq** (`llama-3.1-8b-instant`, `response_format: { type: "json_object" }`)
- If Groq is unavailable / key missing → silently falls back to rules-only score
- AI signals are tagged `layer: "AI"` and rendered in a separate blue section in the Evidence tab

**Environment variable required:**
```
GROQ_API_KEY=gsk_...    # in .env.local
```

---

## File Parsing

| Format | Parser | Key detail |
|--------|--------|-----------|
| `.pdf` | pdfjs-dist | extracts text + page count |
| `.docx` | mammoth | extracts raw text |
| `.xlsx` | xlsx | concatenates cell values |
| `.txt` | FileReader | direct text |
| `.eml` | custom regex | RFC 2822 header unfold, extracts Subject/From/To/Date |
| `.msg` | custom heuristic | CFBF binary scan: UTF-16 LE + ASCII runs, email regex |

`file.lastModified` is used as fallback `modifiedAt` for all formats when the parser cannot extract dates.

---

## Database Schema (`zombie-docs.db`)

```sql
documents (
  id TEXT PRIMARY KEY,
  fileName TEXT NOT NULL,
  fileType TEXT NOT NULL,
  uploadedAt TEXT NOT NULL,
  ownerId TEXT,
  lastModified TEXT,
  lastOpened TEXT,
  engagementCount INTEGER DEFAULT 0,
  isPrivilegeFlagged INTEGER DEFAULT 0,
  hasLegalHold INTEGER DEFAULT 0,
  fileSize INTEGER DEFAULT 0,
  filePath TEXT
)

detection_results (
  id TEXT PRIMARY KEY,
  documentId TEXT,
  status TEXT,
  confidence REAL,
  riskLevel TEXT,
  suggestedAction TEXT,
  explanation TEXT,
  rulesScore REAL,
  aiScore REAL,
  rulesScoreTrue REAL,
  detectedAt TEXT NOT NULL
)

signals (
  id TEXT PRIMARY KEY,
  documentId TEXT,
  signalType TEXT,
  signalValue TEXT,
  score REAL,
  severity TEXT,
  layer TEXT
)
```

Migrations run via try/catch `ALTER TABLE` on startup so pre-existing databases are upgraded safely.

---

## API Routes

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/documents` | Returns all documents with latest detection_result (joined) |
| POST | `/api/documents` | Saves file + analysis to SQLite |
| GET | `/api/documents/[id]` | Returns single document with signals array |
| GET | `/api/stats` | Returns `{ total, byRisk, avgConfidence, zombieCount }` |
| POST | `/api/ai-analyze` | Calls Groq, returns `{ aiScore, signals, contentSummary, recommendation, reasoning }` |

---

## State Management (`lib/store/useDocumentStore.ts`)

- **Zustand** store holds `files[]` + `analyses{}` map
- `addFile()` deduplicates by `(name, size)` — updates in place if match found
- `persistToApi(fileId)` → `POST /api/documents` + localStorage write
- `hydrateFromApi()` → `GET /api/documents` → merges DB rows into store, skipping IDs already present; marks them `fromDb: true`
- Falls back to localStorage if API unavailable

---

## UI Pages

### `/` — Dashboard
- Hero landing when no files uploaded
- Summary metric cards: total analyzed, zombie count, critical risk, avg confidence
- **PieChart** — risk level distribution
- **BarChart** — zombie score per document (deduped by unique filename)
- Documents table with "DB" badge for `fromDb` files

### `/upload` — Upload Page
- Dark theme drag-drop accepting `.pdf .docx .xlsx .txt .eml .msg`
- Per-file queue table with live status: `parsing → AI is reading content… → complete`
- **Previously analyzed detection**: if `(name, size)` matches a store entry → status `cached`, shows "Previously analyzed on [date]" label, "Re-analyze" button forces fresh run
- Calls `persistToApi()` on completion

### `/analysis/[id]` — Document Detail
- Left panel: file metadata, score PieChart gauge, confidence bar, eDiscovery fields, email metadata
- Right panel tabs:
  - **Evidence**: AI summary card → dual score bars (Rules vs AI) → rules indicators table → AI signals table (blue) with AI reasoning footer
  - **Timeline**: vertical CSS timeline with stale-gap detection
  - **Recommendations**: priority cards

### `/report/[id]` — Formal Report
- White background, print-safe (`@media print` hides navbar)
- 5 sections: overview, risk assessment, indicators, recommendations, metadata

---

## Known Behaviors & Edge Cases

| Behavior | Handling |
|----------|---------|
| Groq key missing | Returns `{ aiScore: 0, signals: [] }` — rules score used alone |
| Same file re-uploaded | Deduped by `(name, size)` in both store and DB |
| Modified < created date | Scored +25 as metadata corruption signal |
| MSG binary parsing | Heuristic UTF-16 LE / ASCII scan — may miss exotic encodings |
| React SSR hydration | All dynamic pages guard with `useState(false) + useEffect` mounted check |
| DB columns added later | `ALTER TABLE … ADD COLUMN` wrapped in try/catch for safe migration |
| Duplicate docs in DB | Cleaned on init: `DELETE … WHERE rowid NOT IN (SELECT MAX(rowid) … GROUP BY fileName)` |

---

## Features Implemented Across Prompts

| Prompt | Feature |
|--------|---------|
| 1 | Types, Zustand store skeleton, file type definitions |
| 2 | Parser layer (PDF/DOCX/XLSX/TXT), keyword lists, rules scorer |
| 3 | Upload page with dark theme, drag-drop, per-file progress |
| 4 | Analysis detail page: tabs, score gauge, timeline, recommendations |
| 5 | Dashboard (charts, table), formal report page |
| 6 | Demo data, NavBar, TypeScript error cleanup |
| 7 | Bug fixes: RadialBarChart → PieChart, SSR hydration guards, demo navigation |
| 8 | Email support (EML/MSG parsing + email scorer), SQLite persistence, API routes |
| bugfix | Duplicate prevention `(name,size)` dedup, timeline date fallbacks |
| 9 | AI layer (Groq), 11 new rules, previously-analyzed detection, Re-analyze button, dual score bars, AI Evidence section, DB badge on dashboard, `hydrateFromApi` population |
