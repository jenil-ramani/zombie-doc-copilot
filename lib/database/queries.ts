import { getDb } from './db'
import type { UploadedFile, ZombieAnalysis } from '@/types'

function randomId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export function saveDocument(file: UploadedFile, analysis: ZombieAnalysis): string {
  const db = getDb()

  // Check if a document with the same fileName already exists (upsert by fileName)
  const existing = db
    .prepare('SELECT id FROM documents WHERE fileName = ? LIMIT 1')
    .get(file.name) as { id: string } | undefined

  const docId = existing?.id ?? file.id

  if (existing) {
    db.prepare(
      `UPDATE documents SET fileType=?, documentType=?, uploadedAt=?, ownerId=?,
        lastModified=?, lastOpened=?, hasLegalHold=?, fileSize=?, filePath=? WHERE id=?`,
    ).run(
      file.type,
      'document',
      file.uploadedAt instanceof Date ? file.uploadedAt.toISOString() : String(file.uploadedAt),
      file.metadata.author ?? null,
      file.metadata.modifiedAt instanceof Date ? file.metadata.modifiedAt.toISOString() : null,
      file.metadata.lastOpenedAt instanceof Date ? file.metadata.lastOpenedAt.toISOString() : null,
      analysis.legalHoldStatus === 'active' ? 1 : 0,
      file.size,
      file.filePath ?? null,
      docId,
    )
    db.prepare('DELETE FROM detection_results WHERE documentId = ?').run(docId)
    db.prepare('DELETE FROM signals WHERE documentId = ?').run(docId)
  } else {
    db.prepare(
      `INSERT INTO documents
         (id, fileName, fileType, documentType, uploadedAt, ownerId,
          lastModified, lastOpened, engagementCount, isPrivilegeFlagged, hasLegalHold, fileSize, filePath)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)`,
    ).run(
      docId,
      file.name,
      file.type,
      'document',
      file.uploadedAt instanceof Date ? file.uploadedAt.toISOString() : String(file.uploadedAt),
      file.metadata.author ?? null,
      file.metadata.modifiedAt instanceof Date ? file.metadata.modifiedAt.toISOString() : null,
      file.metadata.lastOpenedAt instanceof Date ? file.metadata.lastOpenedAt.toISOString() : null,
      analysis.legalHoldStatus === 'active' ? 1 : 0,
      file.size,
      file.filePath ?? null,
    )
  }

  const resultId = randomId()
  db.prepare(
    `INSERT INTO detection_results
       (id, documentId, status, confidence, riskLevel, suggestedAction,
        explanation, rulesScore, aiScore, rulesScoreTrue, detectedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    resultId,
    docId,
    analysis.reviewStatus,
    analysis.confidenceScore,
    analysis.riskLevel,
    analysis.recommendations[0]?.action ?? null,
    analysis.recommendations[0]?.reason ?? null,
    analysis.zombieScore,
    analysis.aiScore ?? null,
    analysis.rulesScore ?? null,
    analysis.analysedAt instanceof Date
      ? analysis.analysedAt.toISOString()
      : String(analysis.analysedAt),
  )

  const insertSignal = db.prepare(
    `INSERT INTO signals (id, documentId, signalType, signalValue, score, severity, layer)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
  const insertMany = db.transaction((indicators: ZombieAnalysis['indicators']) => {
    for (const ind of indicators) {
      insertSignal.run(randomId(), docId, ind.category, ind.evidence, ind.points, ind.severity, ind.layer ?? 'rules')
    }
  })
  insertMany(analysis.indicators)

  return docId
}

export function saveDetectionResult(
  documentId: string,
  analysis: Partial<ZombieAnalysis>,
): void {
  const db = getDb()
  db.prepare(
    `INSERT OR REPLACE INTO detection_results
       (id, documentId, status, confidence, riskLevel, suggestedAction, explanation, rulesScore, detectedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    randomId(),
    documentId,
    analysis.reviewStatus ?? null,
    analysis.confidenceScore ?? null,
    analysis.riskLevel ?? null,
    analysis.recommendations?.[0]?.action ?? null,
    analysis.recommendations?.[0]?.reason ?? null,
    analysis.zombieScore ?? null,
    analysis.analysedAt instanceof Date
      ? analysis.analysedAt.toISOString()
      : new Date().toISOString(),
  )
}

export interface DocumentRow {
  id: string
  fileName: string
  fileType: string
  documentType: string | null
  uploadedAt: string
  ownerId: string | null
  lastModified: string | null
  lastOpened: string | null
  engagementCount: number
  isPrivilegeFlagged: number
  hasLegalHold: number
  fileSize: number
  filePath: string | null
  riskLevel: string | null
  confidence: number | null
  rulesScore: number | null
  aiScore: number | null
  rulesScoreTrue: number | null
  status: string | null
  suggestedAction: string | null
}

export function getAllDocuments(): DocumentRow[] {
  const db = getDb()
  return db
    .prepare(
      `SELECT d.*, dr.riskLevel, dr.confidence, dr.rulesScore, dr.aiScore, dr.rulesScoreTrue, dr.status, dr.suggestedAction
       FROM documents d
       LEFT JOIN (
         SELECT documentId, riskLevel, confidence, rulesScore, aiScore, rulesScoreTrue, status, suggestedAction
         FROM detection_results
         WHERE rowid IN (SELECT MAX(rowid) FROM detection_results GROUP BY documentId)
       ) dr ON dr.documentId = d.id
       WHERE d.rowid IN (SELECT MAX(rowid) FROM documents GROUP BY fileName)
       ORDER BY d.uploadedAt DESC`,
    )
    .all() as DocumentRow[]
}

export interface DocumentDetail extends DocumentRow {
  signals: Array<{
    id: string
    signalType: string
    signalValue: string
    score: number
    severity: string | null
    layer: string
  }>
}

export function getDocumentById(id: string): DocumentDetail | null {
  const db = getDb()
  const doc = db
    .prepare(
      `SELECT d.*, dr.riskLevel, dr.confidence, dr.rulesScore, dr.aiScore, dr.rulesScoreTrue, dr.status, dr.suggestedAction
       FROM documents d
       LEFT JOIN (
         SELECT documentId, riskLevel, confidence, rulesScore, aiScore, rulesScoreTrue, status, suggestedAction
         FROM detection_results
         WHERE rowid IN (SELECT MAX(rowid) FROM detection_results GROUP BY documentId)
       ) dr ON dr.documentId = d.id
       WHERE d.id = ?`,
    )
    .get(id) as DocumentRow | undefined

  if (!doc) return null

  const signals = db
    .prepare(`SELECT * FROM signals WHERE documentId = ? ORDER BY score DESC`)
    .all(id) as DocumentDetail['signals']

  return { ...doc, signals }
}

export interface ZombieStats {
  total: number
  byRisk: Record<string, number>
  avgConfidence: number
  zombieCount: number
}

export function getZombieStats(): ZombieStats {
  const db = getDb()

  const total = (
    db.prepare('SELECT COUNT(*) as c FROM documents').get() as { c: number }
  ).c

  const byRiskRows = db
    .prepare(
      `SELECT riskLevel, COUNT(*) as c
       FROM detection_results
       WHERE riskLevel IS NOT NULL
       GROUP BY riskLevel`,
    )
    .all() as Array<{ riskLevel: string; c: number }>

  const byRisk: Record<string, number> = {}
  for (const row of byRiskRows) byRisk[row.riskLevel] = row.c

  const avgRow = db
    .prepare('SELECT AVG(confidence) as avg FROM detection_results')
    .get() as { avg: number | null }

  const zombieCount = (
    db
      .prepare('SELECT COUNT(*) as c FROM detection_results WHERE rulesScore > 60')
      .get() as { c: number }
  ).c

  return {
    total,
    byRisk,
    avgConfidence: avgRow.avg ?? 0,
    zombieCount,
  }
}
