'use client'

import { useRef, useState, useEffect } from 'react'
import { usePatternStore } from '@/lib/store'
import { buildProjectJSON, buildDXF, buildSVG, downloadFile } from '@/lib/export'
import { loadProject } from '@/lib/load-project'

interface MenuItemProps {
  label: string
  sub?: string
  onClick: () => void
}

function MenuItem({ label, sub, onClick }: MenuItemProps) {
  return (
    <button
      onClick={onClick}
      className="w-full text-left px-3 py-2 text-xs text-gray-300 hover:bg-gray-800 hover:text-white transition-colors"
    >
      <span>{label}</span>
      {sub && <span className="ml-1 text-[10px] text-gray-600">{sub}</span>}
    </button>
  )
}

function SectionLabel({ label }: { label: string }) {
  return (
    <div className="px-3 py-1 text-[9px] font-semibold uppercase tracking-widest text-gray-600 border-t border-gray-800 first:border-t-0">
      {label}
    </div>
  )
}

export default function ExportMenu() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const store = usePatternStore()

  // Close on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  const close = () => setOpen(false)

  const openProject = () => {
    close()
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json'
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return
      try {
        loadProject(await file.text())
      } catch (err) {
        alert(`Failed to load project: ${(err as Error).message}`)
      }
    }
    input.click()
  }

  const saveProject = () => {
    close()
    const json = buildProjectJSON(
      store.projectName, store.measurements,
      store.points, store.lines, store.constraints, store.geoConstraints,
    )
    downloadFile(json, `${store.projectName || 'pattern'}.json`, 'application/json')
  }

  const exportDXF = () => {
    close()
    const dxf = buildDXF(store.points, store.lines)
    downloadFile(dxf, `${store.projectName || 'pattern'}.dxf`, 'application/dxf')
  }

  const exportSVG = () => {
    close()
    const svg = buildSVG(store.points, store.lines, store.constraints, store.projectName)
    downloadFile(svg, `${store.projectName || 'pattern'}.svg`, 'image/svg+xml')
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(v => !v)}
        className={`text-xs px-3 py-1.5 rounded font-medium transition-colors flex items-center gap-1 ${
          open
            ? 'bg-gray-700 text-white'
            : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white'
        }`}
      >
        File
        <span className="text-[9px] opacity-60">▾</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 w-48 bg-gray-900 border border-gray-700 rounded-lg shadow-2xl z-50 overflow-hidden py-1">
          <SectionLabel label="Project" />
          <MenuItem label="Open Project…" onClick={openProject} />
          <MenuItem label="Save Project" sub=".json" onClick={saveProject} />
          <SectionLabel label="Export" />
          <MenuItem label="Export DXF"          sub="CAD / cutter"    onClick={exportDXF} />
          <MenuItem label="Export SVG"          sub="print at 100%"   onClick={exportSVG} />
        </div>
      )}
    </div>
  )
}
