import { analyzeDocument } from './scorer'
import type { UploadedFile, ZombieAnalysis, ZombieIndicator, RiskLevel, EmailContent } from '@/types'

const EMAIL_STALE_DAYS = 30

function riskFromScore(score: number): RiskLevel {
  if (score >= 81) return 'critical'
  if (score >= 61) return 'high'
  if (score >= 41) return 'medium'
  if (score >= 21) return 'low'
  return 'clean'
}

export async function analyzeEmailDocument(
  file: UploadedFile,
  emailContent: EmailContent,
): Promise<ZombieAnalysis> {
  // Run standard document analysis (includes AI layer) on the email body text
  const base = await analyzeDocument(file)

  const extra: ZombieIndicator[] = []
  let delta = 0

  // Email-specific staleness: 30-day threshold (stricter than doc 3-year threshold)
  if (emailContent.sentDate) {
    const ageDays = (Date.now() - emailContent.sentDate.getTime()) / (1000 * 60 * 60 * 24)
    if (ageDays > EMAIL_STALE_DAYS) {
      const pts = Math.min(30, Math.round(ageDays / 30) * 3)
      extra.push({
        category: 'Email Staleness',
        evidence: `Email sent ${Math.floor(ageDays)} days ago — exceeds ${EMAIL_STALE_DAYS}-day freshness threshold`,
        severity: ageDays > 365 ? 'critical' : 'high',
        points: pts,
      })
      delta += pts
    }
  }

  // Missing sender
  if (!emailContent.sender) {
    extra.push({
      category: 'Missing Sender',
      evidence: 'Email has no sender address — orphaned communication',
      severity: 'high',
      points: 25,
    })
    delta += 25
  }

  // Zero recipients
  if (emailContent.recipients.length === 0) {
    extra.push({
      category: 'No Recipients',
      evidence: 'Email has no recipients — possibly a draft or abandoned message',
      severity: 'medium',
      points: 15,
    })
    delta += 15
  }

  // Active FWD/RE chain — reduce zombie score (document is in active use)
  const subjectLower = (emailContent.subject ?? '').toLowerCase()
  if (
    subjectLower.startsWith('re:') ||
    subjectLower.startsWith('fw:') ||
    subjectLower.startsWith('fwd:')
  ) {
    extra.push({
      category: 'Active Email Chain',
      evidence: `Subject indicates an active reply/forward chain: "${emailContent.subject}"`,
      severity: 'clean',
      points: -10,
    })
    delta -= 10
  }

  const newScore = Math.min(100, Math.max(0, base.zombieScore + delta))

  return {
    ...base,
    zombieScore: newScore,
    riskLevel: riskFromScore(newScore),
    indicators: [...base.indicators, ...extra],
  }
}
