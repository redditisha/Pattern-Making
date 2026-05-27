'use client'

import { useRef, useState } from 'react'
import { loadTemplate, PatternTemplate } from '@/lib/load-template'

export default function ImportTemplateButton() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<string | null>(null)

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = ev => {
      try {
        const raw = ev.target?.result as string
        const template = JSON.parse(raw) as PatternTemplate

        if (!template.measurements || !template.points || !template.lines) {
          throw new Error('Invalid template format — missing measurements, points, or lines.')
        }

        loadTemplate(template)
        setStatus(`Loaded: ${template.name}`)
        setTimeout(() => setStatus(null), 3000)
      } catch (err) {
        setStatus(`Error: ${(err as Error).message}`)
        setTimeout(() => setStatus(null), 5000)
      }
    }
    reader.readAsText(file)
    // Allow re-loading the same file
    e.target.value = ''
  }

  return (
    <div className="relative">
      <input
        ref={fileRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={handleFile}
      />
      <button
        onClick={() => fileRef.current?.click()}
        className="text-xs px-3 py-1.5 rounded bg-gray-700 hover:bg-gray-600 text-gray-300 hover:text-white transition-colors"
      >
        Load Template
      </button>
      {status && (
        <div className={`absolute top-9 right-0 text-xs px-3 py-1.5 rounded whitespace-nowrap z-50
          ${status.startsWith('Error') ? 'bg-red-900 text-red-200' : 'bg-green-900 text-green-200'}`}>
          {status}
        </div>
      )}
    </div>
  )
}
