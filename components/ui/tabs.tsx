'use client'

import * as React from 'react'
import { Tabs } from '@base-ui/react/tabs'
import { cn } from '@/lib/utils'

const TabsRoot = React.forwardRef<
  React.ElementRef<typeof Tabs.Root>,
  React.ComponentPropsWithoutRef<typeof Tabs.Root>
>(({ className, ...props }, ref) => (
  <Tabs.Root ref={ref} className={cn('flex flex-col', className)} {...props} />
))
TabsRoot.displayName = 'Tabs'

const TabsList = React.forwardRef<
  React.ElementRef<typeof Tabs.List>,
  React.ComponentPropsWithoutRef<typeof Tabs.List>
>(({ className, ...props }, ref) => (
  <Tabs.List
    ref={ref}
    className={cn(
      'inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/60 p-1',
      className,
    )}
    {...props}
  />
))
TabsList.displayName = 'TabsList'

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof Tabs.Tab>,
  React.ComponentPropsWithoutRef<typeof Tabs.Tab>
>(({ className, ...props }, ref) => (
  <Tabs.Tab
    ref={ref}
    className={cn(
      'inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-all',
      'text-slate-400 hover:text-slate-200',
      'aria-selected:bg-slate-700 aria-selected:text-slate-100 aria-selected:shadow-sm',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500',
      'disabled:pointer-events-none disabled:opacity-50',
      className,
    )}
    {...props}
  />
))
TabsTrigger.displayName = 'TabsTrigger'

const TabsContent = React.forwardRef<
  React.ElementRef<typeof Tabs.Panel>,
  React.ComponentPropsWithoutRef<typeof Tabs.Panel>
>(({ className, ...props }, ref) => (
  <Tabs.Panel
    ref={ref}
    className={cn('mt-4 focus-visible:outline-none', className)}
    {...props}
  />
))
TabsContent.displayName = 'TabsContent'

export { TabsRoot as Tabs, TabsList, TabsTrigger, TabsContent }
