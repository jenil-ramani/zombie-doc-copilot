'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ShieldAlert, LayoutDashboard, Upload, Play } from 'lucide-react'
import { useDocumentStore } from '@/lib/store/useDocumentStore'
import { cn } from '@/lib/utils'

export function NavBar() {
  const pathname = usePathname()
  const router = useRouter()
  const { files, loadDemoData, hydrateFromApi } = useDocumentStore()

  useEffect(() => {
    void hydrateFromApi()
  }, [hydrateFromApi])

  const handleDemo = () => {
    loadDemoData()
    router.push('/')
  }

  const navLink =
    'flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors'
  const active = 'bg-slate-800 text-slate-200'
  const inactive = 'text-slate-500 hover:bg-slate-800/60 hover:text-slate-300'

  return (
    <nav className="print:hidden border-b border-slate-700/80 bg-slate-900 px-4 py-2.5">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
        {/* Logo */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 rounded-lg px-2 py-1 transition-colors hover:bg-slate-800/60"
        >
          <ShieldAlert className="size-5 text-red-400" />
          <span className="text-sm font-bold text-slate-200">Zombie Doc Copilot</span>
        </Link>

        {/* Nav links */}
        <div className="flex items-center gap-1">
          <Link
            href="/"
            className={cn(navLink, pathname === '/' ? active : inactive)}
          >
            <LayoutDashboard className="size-3.5" />
            Dashboard
          </Link>
          <Link
            href="/upload"
            className={cn(navLink, pathname === '/upload' ? active : inactive)}
          >
            <Upload className="size-3.5" />
            Upload
          </Link>
          <button
            onClick={handleDemo}
            className={cn(navLink, inactive)}
          >
            <Play className="size-3.5" />
            Demo Data
          </button>
        </div>

        {/* Badge */}
        <div className="shrink-0">
          <span className="rounded-full border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-400">
            {files.length}{' '}
            <span className="text-slate-500">
              {files.length === 1 ? 'document' : 'documents'} analyzed
            </span>
          </span>
        </div>
      </div>
    </nav>
  )
}
