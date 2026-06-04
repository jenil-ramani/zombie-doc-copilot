export const runtime = 'nodejs'

import Groq from 'groq-sdk'

export async function POST(req: Request) {
  try {
    const body = await req.json() as {
      fileName?: string
      content?: string
      contentPreview?: string
      fileType?: string
    }
    // ai-analyzer.ts sends contentPreview; normalize to content
    const { fileName, fileType } = body
    const content = body.content ?? body.contentPreview ?? ''

    console.log('[AI Route] Called for:', fileName)
    console.log('[AI Route] Key exists:', !!process.env.GROQ_API_KEY)

    if (!process.env.GROQ_API_KEY) {
      console.error('[AI Route] GROQ_API_KEY missing')
      return Response.json({
        aiScore: 0, signals: [],
        contentSummary: '', recommendation: 'Keep',
        reasoning: '', error: 'API key not configured',
      })
    }

    const groq = new Groq({
      apiKey: process.env.GROQ_API_KEY,
    })

    const prompt = `You are a legal document analyst detecting zombie documents.
Analyze this document and return ONLY a JSON object.

Document name: ${fileName}
Document type: ${fileType}
Content preview: ${content?.slice(0, 2000) ?? 'No content'}

Return this exact JSON structure:
{
  "aiZombieScore": <number 0-100>,
  "signals": [
    {
      "category": "<finding category>",
      "finding": "<what you found>",
      "severity": "high|medium|low",
      "scoreContribution": <number>
    }
  ],
  "contentSummary": "<one sentence summary>",
  "recommendation": "Keep|Review|Update|Archive",
  "reasoning": "<why this score>"
}

Scoring guide:
- 0-30: Active document, relevant content
- 31-59: Some zombie signals, needs review
- 60-79: Strong zombie signals, update needed
- 80-100: High confidence zombie, archive it`

    console.log('[AI Route] Calling Groq...')

    const response = await groq.chat.completions.create({
      model: 'llama-3.1-8b-instant',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      temperature: 0.1,
      max_tokens: 1000,
    })

    console.log('[AI Route] Groq responded OK')

    let rawContent = response.choices[0].message.content ?? '{}'
    rawContent = rawContent
      .replace(/```json\n?/g, '')
      .replace(/```\n?/g, '')
      .trim()

    console.log('[AI Route] Raw content:', rawContent)

    const parsed = JSON.parse(rawContent) as {
      aiZombieScore?: number
      signals?: Array<{ category?: string; finding?: string; severity?: string; scoreContribution?: number }>
      contentSummary?: string
      recommendation?: string
      reasoning?: string
    }

    console.log('[AI Route] aiZombieScore:', parsed.aiZombieScore)

    // Coerce to a number — small models sometimes return the score as a string,
    // which would otherwise fail the strict typeof check in ai-analyzer.ts
    const rawScore = Number(parsed.aiZombieScore)
    const aiScore = Number.isFinite(rawScore) ? rawScore : 0

    // Normalize Groq signal shape → { type, description, severity } expected by ai-analyzer.ts
    const signals = (parsed.signals ?? []).map((s) => ({
      type: s.category ?? '',
      description: s.finding ?? '',
      severity: (s.severity ?? 'low') as 'high' | 'medium' | 'low',
    }))

    return Response.json({
      aiScore,
      signals,
      contentSummary: parsed.contentSummary ?? '',
      recommendation: parsed.recommendation ?? 'Keep',
      reasoning: parsed.reasoning ?? '',
    })
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error)
    console.error('[AI Route] FULL ERROR:', error)
    console.error('[AI Route] ERROR message:', msg)
    return Response.json({
      aiScore: 0, signals: [],
      contentSummary: '', recommendation: 'Keep',
      reasoning: '', error: msg,
    })
  }
}
