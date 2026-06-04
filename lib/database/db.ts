import Database from 'better-sqlite3'
import path from 'path'

let db: Database.Database | null = null

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(path.join(process.cwd(), 'zombie-docs.db'))
    db.pragma('journal_mode = WAL')
    initSchema(db)
  }
  return db
}

function initSchema(database: Database.Database): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      fileName TEXT NOT NULL,
      fileType TEXT NOT NULL,
      documentType TEXT,
      uploadedAt TEXT NOT NULL,
      ownerId TEXT,
      lastModified TEXT,
      lastOpened TEXT,
      engagementCount INTEGER DEFAULT 0,
      isPrivilegeFlagged INTEGER DEFAULT 0,
      hasLegalHold INTEGER DEFAULT 0,
      fileSize INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS detection_results (
      id TEXT PRIMARY KEY,
      documentId TEXT NOT NULL,
      status TEXT,
      confidence REAL,
      riskLevel TEXT,
      suggestedAction TEXT,
      explanation TEXT,
      rulesScore REAL,
      detectedAt TEXT NOT NULL,
      FOREIGN KEY (documentId) REFERENCES documents(id)
    );

    CREATE TABLE IF NOT EXISTS signals (
      id TEXT PRIMARY KEY,
      documentId TEXT NOT NULL,
      signalType TEXT,
      signalValue TEXT,
      score REAL,
      layer TEXT,
      FOREIGN KEY (documentId) REFERENCES documents(id)
    );
  `)

  // Migration: add columns to existing tables that predate them
  try {
    database.exec('ALTER TABLE documents ADD COLUMN fileSize INTEGER DEFAULT 0')
  } catch {
    // Column already exists — ignore
  }
  try {
    database.exec('ALTER TABLE documents ADD COLUMN filePath TEXT')
  } catch {
    // Column already exists — ignore
  }
  // Persist the AI layer so it survives reloads (was previously lost on save)
  try {
    database.exec('ALTER TABLE detection_results ADD COLUMN aiScore REAL')
  } catch {
    // Column already exists — ignore
  }
  try {
    database.exec('ALTER TABLE detection_results ADD COLUMN rulesScoreTrue REAL')
  } catch {
    // Column already exists — ignore
  }
  try {
    database.exec('ALTER TABLE signals ADD COLUMN severity TEXT')
  } catch {
    // Column already exists — ignore
  }

  // Clean existing duplicates — keep only the latest row per fileName
  database.exec(`
    DELETE FROM documents WHERE rowid NOT IN (
      SELECT MAX(rowid) FROM documents GROUP BY fileName
    )
  `)

  // BUG 2: Sync stale document scores from latest detection_results
  try {
    database.exec(`
      UPDATE documents SET score = (
        SELECT rulesScore FROM detection_results
        WHERE detection_results.documentId = documents.id
        ORDER BY detectedAt DESC LIMIT 1
      )
    `)
  } catch {
    // score column may not exist — ignore
  }
}
