export interface AISignal {
  type: string
  description: string
  severity: 'high' | 'medium' | 'low'
}

export interface AIAnalysisResult {
  aiScore: number
  signals: AISignal[]
  contentSummary: string
  recommendation: 'Archive' | 'Review' | 'Keep'
  reasoning: string
}

export async function analyzeWithAI(
  fileName: string,
  fileType: string,
  text: string,
  metadata: { author?: string; modifiedAt?: Date; size: number },
): Promise<AIAnalysisResult | null> {
  console.log('[AI] Calling AI analyze route...')

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 30000)

  try {
    const res = await fetch('/api/ai-analyze', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName,
        fileType,
        contentPreview: text.slice(0, 2000),
        metadata: {
          owner: metadata.author ?? null,
          modifiedAt: metadata.modifiedAt?.toISOString() ?? null,
          size: metadata.size,
        },
      }),
    })

    if (!res.ok) {
      console.error('[AI] Route error:', await res.text())
      return null
    }

    const data = await res.json() as AIAnalysisResult
    console.log('[AI] Raw response from route:', data)
    console.log('[AI] aiScore from response:', data.aiScore)

    // Basic validation — route always returns aiScore now
    if (typeof data.aiScore !== 'number' || !Array.isArray(data.signals)) return null
    return data
  } catch (err) {
    console.error('[AI] fetch error:', err)
    return null
  } finally {
    clearTimeout(timeout)
  }
}
