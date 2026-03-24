'use client'

import { Download } from 'lucide-react'
import { useState } from 'react'

interface ExportButtonProps {
  data: any[]
  filename: string
  columns: { key: string; label: string }[]
  format?: 'csv'
}

export function ExportButton({ data, filename, columns, format = 'csv' }: ExportButtonProps) {
  const [isExporting, setIsExporting] = useState(false)

  const handleExport = () => {
    if (!data.length) return
    setIsExporting(true)
    
    setTimeout(() => {
      try {
        const headers = columns.map(c => c.label).join(',')
        const rows = data.map(row => 
          columns.map(c => {
            let val = row[c.key]
            
            // Nested object extraction (e.g. user.email)
            if (c.key.includes('.')) {
              val = c.key.split('.').reduce((o, i) => (o ? o[i] : ''), row)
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
        a.download = `${filename}_${new Date().toISOString().split('T')[0]}.csv`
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
