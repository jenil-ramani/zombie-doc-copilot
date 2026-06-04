import { NextResponse } from 'next/server'
import { getZombieStats } from '@/lib/database/queries'

export async function GET() {
  try {
    const stats = getZombieStats()
    return NextResponse.json(stats)
  } catch (err) {
    console.error('[GET /api/stats]', err)
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 })
  }
}
