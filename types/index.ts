export type FileType = 'pdf' | 'docx' | 'xlsx' | 'txt' | 'eml' | 'msg'

export interface EmailContent {
  subject: string
  sender: string
  recipients: string[]
  sentDate: Date | undefined
  body: string
  attachmentCount: number
}
export type RiskLevel = 'critical' | 'high' | 'medium' | 'low' | 'clean'
export type ActionType = 'archive' | 'delete' | 'review' | 'update' | 'retain'
export type LegalHoldStatus = 'active' | 'released' | 'pending' | 'none'
export type ReviewStatus = 'unreviewed' | 'reviewed' | 'flagged'

export interface FileMetadata {
  createdAt?: Date
  modifiedAt?: Date
  lastOpenedAt?: Date
  author?: string
  pageCount?: number
  wordCount?: number
}

export interface ZombieIndicator {
  category: string
  evidence: string
  severity: RiskLevel
  points: number
  layer?: 'rules' | 'AI'
}

export interface Recommendation {
  action: ActionType
  reason: string
  priority: 'immediate' | 'soon' | 'monitor'
}

export interface ZombieAnalysis {
  fileId: string
  zombieScore: number
  confidenceScore: number
  riskLevel: RiskLevel
  indicators: ZombieIndicator[]
  recommendations: Recommendation[]
  analysedAt: Date
  matterName: string
  custodian: string
  legalHoldStatus: LegalHoldStatus
  reviewStatus: ReviewStatus
  // AI layer fields (optional — present only when AI analysis ran successfully)
  rulesScore?: number
  aiScore?: number
  contentSummary?: string
  aiReasoning?: string
}

export interface UploadedFile {
  id: string
  name: string
  size: number
  type: FileType
  uploadedAt: Date
  rawText: string
  metadata: FileMetadata
  emailContent?: EmailContent
  fromDb?: boolean
  filePath?: string
}
