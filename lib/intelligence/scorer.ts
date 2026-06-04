import type { UploadedFile, ZombieAnalysis, ZombieIndicator, Recommendation, RiskLevel } from '@/types'
import {
  OUTDATED_TECH_KEYWORDS,
  OUTDATED_POLICY_KEYWORDS,
  ORPHAN_SIGNALS,
  VERSION_FILENAME_SIGNALS,
  OLD_YEAR_PATTERN,
} from './keywords'
import { analyzeWithAI } from './ai-analyzer'

const MS_PER_YEAR = 1000 * 60 * 60 * 24 * 365.25
const MS_PER_DAY = 1000 * 60 * 60 * 24

function ageInYears(date: Date): number {
  return (Date.now() - date.getTime()) / MS_PER_YEAR
}

function riskFromScore(score: number): RiskLevel {
  if (score >= 81) return 'critical'
  if (score >= 61) return 'high'
  if (score >= 41) return 'medium'
  if (score >= 21) return 'low'
  return 'clean'
}

function confidenceFromMetadata(metadata: UploadedFile['metadata']): number {
  const fields: unknown[] = [
    metadata.createdAt,
    metadata.modifiedAt,
    metadata.lastOpenedAt,
    metadata.author,
    metadata.pageCount,
    metadata.wordCount,
  ]
  const available = fields.filter((f) => f !== undefined).length
  return available / fields.length
}

const GENERIC_EMAIL_PREFIXES = ['noreply@', 'no-reply@', 'admin@', 'info@', 'donotreply@']
const FREE_EMAIL_DOMAINS = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'live.com']

export async function analyzeDocument(file: UploadedFile): Promise<ZombieAnalysis> {
  const indicators: ZombieIndicator[] = []
  let totalPoints = 0

  // ── 1. AGE SCORE (max 30) ────────────────────────────────────────────────
  const refDate = file.metadata.modifiedAt ?? file.uploadedAt
  const age = ageInYears(refDate)
  let agePoints = 0
  if (age >= 3) {
    agePoints = 30
  } else if (age >= 1) {
    agePoints = 15
  } else if (age >= 0.5) {
    agePoints = 5
  }
  if (agePoints > 0) {
    indicators.push({
      category: 'Document Age',
      evidence: `Last modified ${age >= 1 ? Math.floor(age) + ' year(s)' : Math.floor(age * 12) + ' month(s)'} ago`,
      severity: agePoints >= 30 ? 'high' : agePoints >= 15 ? 'medium' : 'low',
      points: agePoints,
      layer: 'rules',
    })
    totalPoints += agePoints
  }

  // ── 2. CONTENT KEYWORDS (max 35) ─────────────────────────────────────────
  const text = file.rawText.toLowerCase()

  let techPoints = 0
  for (const kw of OUTDATED_TECH_KEYWORDS) {
    if (techPoints >= 15) break
    if (text.includes(kw)) {
      const pts = Math.min(5, 15 - techPoints)
      indicators.push({
        category: 'Outdated Technology',
        evidence: `Found "${kw}"`,
        severity: 'medium',
        points: pts,
        layer: 'rules',
      })
      techPoints += pts
    }
  }
  totalPoints += techPoints

  let policyPoints = 0
  for (const kw of OUTDATED_POLICY_KEYWORDS) {
    if (policyPoints >= 12) break
    if (text.includes(kw)) {
      const pts = Math.min(4, 12 - policyPoints)
      indicators.push({
        category: 'Outdated Policy Language',
        evidence: `Found "${kw}"`,
        severity: 'high',
        points: pts,
        layer: 'rules',
      })
      policyPoints += pts
    }
  }
  totalPoints += policyPoints

  let orphanPoints = 0
  for (const kw of ORPHAN_SIGNALS) {
    if (orphanPoints >= 8) break
    if (text.includes(kw)) {
      const pts = Math.min(4, 8 - orphanPoints)
      indicators.push({
        category: 'Orphan Signal',
        evidence: `Found "${kw}"`,
        severity: 'medium',
        points: pts,
        layer: 'rules',
      })
      orphanPoints += pts
    }
  }
  totalPoints += orphanPoints

  const yearMatches = file.rawText.match(new RegExp(OLD_YEAR_PATTERN.source, OLD_YEAR_PATTERN.flags)) ?? []
  const uniqueYears = [...new Set(yearMatches)]
  if (uniqueYears.length > 0) {
    const yearPoints = Math.min(uniqueYears.length * 2, 10)
    indicators.push({
      category: 'Stale Year References',
      evidence: `Found years: ${uniqueYears.slice(0, 5).join(', ')}`,
      severity: uniqueYears.length >= 4 ? 'medium' : 'low',
      points: yearPoints,
      layer: 'rules',
    })
    totalPoints += yearPoints
  }

  // ── 3. FILENAME SIGNALS (max 15 — existing) ───────────────────────────────
  const nameLower = file.name.toLowerCase()
  let filenamePoints = 0
  for (const signal of VERSION_FILENAME_SIGNALS) {
    if (filenamePoints >= 15) break
    if (nameLower.includes(signal.toLowerCase())) {
      const pts = Math.min(5, 15 - filenamePoints)
      indicators.push({
        category: 'Filename Version Signal',
        evidence: `Filename contains "${signal}"`,
        severity: 'medium',
        points: pts,
        layer: 'rules',
      })
      filenamePoints += pts
    }
  }
  totalPoints += filenamePoints

  // ── 4. OWNERSHIP (max 20) ────────────────────────────────────────────────
  const author = file.metadata.author?.trim().toLowerCase() ?? ''
  if (!author) {
    indicators.push({
      category: 'Missing Ownership',
      evidence: 'No author metadata found',
      severity: 'high',
      points: 20,
      layer: 'rules',
    })
    totalPoints += 20
  } else if (['admin', 'user', 'unknown', ''].includes(author)) {
    indicators.push({
      category: 'Ambiguous Ownership',
      evidence: `Author is "${file.metadata.author}" — ownership unclear`,
      severity: 'medium',
      points: 10,
      layer: 'rules',
    })
    totalPoints += 10
  }

  // ── 5. EXTENDED FILENAME RULES (new) ─────────────────────────────────────
  const nameNoExt = nameLower.replace(/\.[^.]+$/, '')

  if (nameNoExt.includes('draft')) {
    indicators.push({
      category: 'Draft Filename Marker',
      evidence: 'Filename contains "DRAFT" — document may not be finalized',
      severity: 'high',
      points: 20,
      layer: 'rules',
    })
    totalPoints += 20
  }

  const bulkMarkers = ['old', 'archive', 'backup', 'copy', 'temp']
  for (const marker of bulkMarkers) {
    if (nameNoExt.split(/[\s_\-.]/).includes(marker)) {
      indicators.push({
        category: 'Bulk Filename Marker',
        evidence: `Filename contains "${marker.toUpperCase()}" — indicates unmanaged copy`,
        severity: 'medium',
        points: 15,
        layer: 'rules',
      })
      totalPoints += 15
      break
    }
  }

  const versionSuffixes = ['_v1', '_v2', '_old', '_bak']
  for (const suffix of versionSuffixes) {
    if (nameNoExt.includes(suffix)) {
      indicators.push({
        category: 'Version Suffix',
        evidence: `Filename contains "${suffix}" — older version marker`,
        severity: 'low',
        points: 10,
        layer: 'rules',
      })
      totalPoints += 10
      break
    }
  }

  // ── 6. FILE SIZE RULES (new) ──────────────────────────────────────────────
  if (file.size > 0 && file.size < 1024) {
    indicators.push({
      category: 'Stub / Empty Document',
      evidence: `File size is ${file.size} bytes — likely empty or placeholder`,
      severity: 'medium',
      points: 15,
      layer: 'rules',
    })
    totalPoints += 15
  } else if (file.size > 50 * 1024 * 1024) {
    indicators.push({
      category: 'Oversized Document',
      evidence: `File size is ${(file.size / 1048576).toFixed(1)} MB — may be unmanaged or bloated`,
      severity: 'low',
      points: 10,
      layer: 'rules',
    })
    totalPoints += 10
  }

  const ext = file.name.split('.').pop()?.toLowerCase()
  const KNOWN_EXTS = ['pdf', 'docx', 'xlsx', 'txt', 'eml', 'msg', 'doc', 'xls', 'pptx', 'ppt', 'csv']
  if (!ext || !KNOWN_EXTS.includes(ext)) {
    indicators.push({
      category: 'Unrecognized Extension',
      evidence: `File extension ".${ext ?? 'none'}" is not a recognized document format`,
      severity: 'low',
      points: 10,
      layer: 'rules',
    })
    totalPoints += 10
  }

  // ── 7. METADATA CORRUPTION RULES (new) ───────────────────────────────────
  if (file.metadata.modifiedAt && file.metadata.createdAt) {
    const modMs = new Date(file.metadata.modifiedAt).getTime()
    const createMs = new Date(file.metadata.createdAt).getTime()
    if (modMs < createMs) {
      indicators.push({
        category: 'Metadata Corruption',
        evidence: 'Modified date is before created date — metadata may be corrupted',
        severity: 'critical',
        points: 25,
        layer: 'rules',
      })
      totalPoints += 25
    }
  }

  if (file.metadata.createdAt && file.metadata.lastOpenedAt) {
    const createdMs = new Date(file.metadata.createdAt).getTime()
    const openedMs = new Date(file.metadata.lastOpenedAt).getTime()
    const sameDay = Math.abs(openedMs - createdMs) < MS_PER_DAY
    if (sameDay && ageInYears(new Date(file.metadata.createdAt)) > 0.25) {
      indicators.push({
        category: 'Opened Once, Never Returned',
        evidence: 'Document opened once on creation day and not accessed since',
        severity: 'medium',
        points: 15,
        layer: 'rules',
      })
      totalPoints += 15
    }
  }

  // ── 8. GENERIC OWNER RULE (new) ───────────────────────────────────────────
  if (author) {
    const isGeneric = GENERIC_EMAIL_PREFIXES.some((p) => author.startsWith(p))
    if (isGeneric) {
      indicators.push({
        category: 'Generic System Owner',
        evidence: `Author "${file.metadata.author}" is a generic/system email — no real owner`,
        severity: 'high',
        points: 20,
        layer: 'rules',
      })
      totalPoints += 20
    }
  }

  // ── 9. EMAIL-SPECIFIC RULES (new) ────────────────────────────────────────
  const isEmail = file.type === 'eml' || file.type === 'msg'
  if (isEmail && file.emailContent) {
    if (file.emailContent.recipients.length === 0) {
      indicators.push({
        category: 'Email — No Recipients',
        evidence: 'Email document has no recipients — abandoned draft or orphan',
        severity: 'high',
        points: 25,
        layer: 'rules',
      })
      totalPoints += 25
    }

    const senderDomain = file.emailContent.sender?.split('@')[1]?.toLowerCase()
    if (senderDomain && FREE_EMAIL_DOMAINS.includes(senderDomain)) {
      indicators.push({
        category: 'Email — Free Domain Sender',
        evidence: `Sender uses free email domain "@${senderDomain}" — potential domain mismatch with org`,
        severity: 'medium',
        points: 15,
        layer: 'rules',
      })
      totalPoints += 15
    }
  }

  const rulesScore = Math.min(totalPoints, 100)
  const riskLevel = riskFromScore(rulesScore)
  const confidenceScore = confidenceFromMetadata(file.metadata)

  // ── AI LAYER (async, optional) ───────────────────────────────────────────
  let finalScore = rulesScore
  let aiScore: number | undefined
  let contentSummary: string | undefined
  let aiReasoning: string | undefined
  const aiIndicators: ZombieIndicator[] = []

  try {
    const aiResult = await analyzeWithAI(file.name, file.type, file.rawText, {
      author: file.metadata.author,
      modifiedAt: file.metadata.modifiedAt
        ? new Date(file.metadata.modifiedAt)
        : undefined,
      size: file.size,
    })

    console.log('[scorer] AI result object:', aiResult)
    console.log('[scorer] aiScore field:', aiResult?.aiScore)

    if (aiResult) {
      aiScore = Math.max(0, Math.min(100, aiResult.aiScore))
      // Only blend when AI actually returned a meaningful score
      const aiSucceeded = aiScore !== null && aiScore !== undefined && aiScore > 0
      finalScore = aiSucceeded
        ? Math.min(100, Math.round(rulesScore * 0.55 + aiScore * 0.45))
        : rulesScore
      contentSummary = aiResult.contentSummary
      aiReasoning = aiResult.reasoning

      for (const sig of aiResult.signals) {
        const sev: RiskLevel = sig.severity === 'high' ? 'high' : sig.severity === 'medium' ? 'medium' : 'low'
        aiIndicators.push({
          category: sig.type,
          evidence: sig.description,
          severity: sev,
          points: 0,
          layer: 'AI',
        })
      }
    }
  } catch (err) {
    console.error('[AI layer failed]', err)
  }

  console.log('[scorer] rulesScore:', rulesScore, 'aiScore:', aiScore, 'finalScore:', finalScore)

  const allIndicators: ZombieIndicator[] = [...indicators, ...aiIndicators]
  const finalRisk = riskFromScore(finalScore)

  // ── RECOMMENDATIONS ───────────────────────────────────────────────────────
  const recommendations: Recommendation[] = []
  if (finalScore >= 80) {
    recommendations.push({
      action: 'archive',
      reason: `Zombie score of ${finalScore} exceeds critical threshold (80+) — ARCHIVE: high confidence zombie document requiring immediate action`,
      priority: 'immediate',
    })
  } else if (finalScore >= 60) {
    recommendations.push({
      action: 'update',
      reason: `Zombie score of ${finalScore} indicates strong zombie indicators (60-79) — UPDATE: document content or metadata must be refreshed`,
      priority: 'soon',
    })
  } else if (finalScore >= 31) {
    recommendations.push({
      action: 'review',
      reason: `Zombie score of ${finalScore} shows moderate signals (31-59) — REVIEW: legal or compliance team should assess before next retention cycle`,
      priority: 'soon',
    })
  } else {
    recommendations.push({
      action: 'retain',
      reason: `Zombie score of ${finalScore} is within acceptable range (0-30) — KEEP: document appears active and relevant`,
      priority: 'monitor',
    })
  }

  return {
    fileId: file.id,
    zombieScore: finalScore,
    rulesScore,
    aiScore,
    confidenceScore,
    riskLevel: finalRisk,
    indicators: allIndicators,
    recommendations,
    analysedAt: new Date(),
    matterName: '',
    custodian: '',
    legalHoldStatus: 'none',
    reviewStatus: 'unreviewed',
    contentSummary,
    aiReasoning,
  }
}
