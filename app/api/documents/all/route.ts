import { NextResponse } from 'next/server'
import { getDb } from '@/lib/database/db'

export async function DELETE() {
  try {
    const db = getDb()
    db.exec('DELETE FROM signals WHERE 1=1')
    db.exec('DELETE FROM detection_results WHERE 1=1')
    db.exec('DELETE FROM documents WHERE 1=1')
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('[DELETE /api/documents/all]', err)
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 })
  }
}
