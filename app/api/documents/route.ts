import { NextResponse } from 'next/server'
import { getAllDocuments, saveDocument } from '@/lib/database/queries'
import type { UploadedFile, ZombieAnalysis } from '@/types'

export async function GET() {
  try {
    const docs = getAllDocuments()
    return NextResponse.json(docs)
  } catch (err) {
    console.error('[GET /api/documents]', err)
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 })
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as { file: UploadedFile; analysis: ZombieAnalysis }
    const id = saveDocument(body.file, body.analysis)
    return NextResponse.json({ id })
  } catch (err) {
    console.error('[POST /api/documents]', err)
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 })
  }
}
