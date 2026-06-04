import { NextResponse } from 'next/server'
import { getDocumentById } from '@/lib/database/queries'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const doc = getDocumentById(id)
    if (!doc) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json(doc)
  } catch (err) {
    console.error('[GET /api/documents/:id]', err)
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 })
  }
}
