'use client'

import { Download } from 'lucide-react'
import { useState } from 'react'

type ExportColumn<T extends Record<string, unknown>> = {
  key: string
  label: string
}

interface ExportButtonProps<T extends Record<string, unknown>> {
  data: T[]
  filename: string
  columns: ExportColumn<T>[]
  format?: 'csv'
}

function getNestedValue(row: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((current, segment) => {
    if (current && typeof current === 'object' && segment in (current as Record<string, unknown>)) {
      return (current as Record<string, unknown>)[segment]
    }
    return ''
  }, row)
}

export function ExportButton<T extends Record<string, unknown>>({ data, filename, columns, format = 'csv' }: ExportButtonProps<T>) {
  const [isExporting, setIsExporting] = useState(false)

  const handleExport = () => {
    if (!data.length) return
    setIsExporting(true)
    
    setTimeout(() => {
      try {
        const headers = columns.map(c => c.label).join(',')
        const rows = data.map(row => 
          columns.map(c => {
            let val: unknown = row[c.key]
            
            // Nested object extraction (e.g. user.email)
            if (c.key.includes('.')) {
              val = getNestedValue(row, c.key)
            }
            
            if (val === null || val === undefined) val = ''
            if (typeof val === 'string') val = `"${val.replace(/"/g, '""')}"`
            return val
          }).join(',')
        )
        const csvContent = [headers, ...rows].join('\n')
        
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${filename}_${new Date().toISOString().split('T')[0]}.${format}`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
      } catch (err) {
        console.error('Export failed', err)
      } finally {
        setIsExporting(false)
      }
    }, 500) // Small delay for UX
  }

  return (
    <button
      onClick={handleExport}
      disabled={isExporting || data.length === 0}
      className="inline-flex items-center gap-2 px-4 py-2 bg-card border border-border/50 text-text rounded-lg text-sm font-medium hover:border-primary/50 transition-colors disabled:opacity-50"
    >
      <Download className="w-4 h-4" />
      {isExporting ? 'Exporting...' : 'Export CSV'}
    </button>
  )
}
