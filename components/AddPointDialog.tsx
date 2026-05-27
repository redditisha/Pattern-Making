'use client'

import { useState } from 'react'
import { usePatternStore, nextPointName } from '@/lib/store'

export default function AddPointDialog() {
  const { addPoint } = usePatternStore()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [xFormula, setXFormula] = useState('0')
  const [yFormula, setYFormula] = useState('0')

  const handleOpen = () => {
    setName(nextPointName())
    setXFormula('0')
    setYFormula('0')
    setOpen(true)
  }

  const handleCommit = () => {
    if (!name.trim()) return
    addPoint({
      name: name.trim(),
      xFormula,
      yFormula,
      isConstruction: false,
    })
    setOpen(false)
  }

  if (!open) {
    return (
      <button
        onClick={handleOpen}
        className="text-xs px-3 py-1.5 rounded bg-gray-700 hover:bg-gray-600 text-gray-300 hover:text-white transition-colors"
      >
        + Add point
      </button>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="bg-gray-900 border border-gray-700 rounded-lg p-5 w-80 shadow-xl">
        <h3 className="text-sm font-semibold text-white mb-4">Add Point</h3>

        <div className="space-y-3">
          <label className="block">
            <span className="text-xs text-gray-400">Name</span>
            <input
              autoFocus
              className="mt-1 block w-full bg-gray-800 text-white rounded px-2 py-1.5 text-sm font-mono"
              value={name}
              onChange={e => setName(e.target.value)}
            />
          </label>

          <label className="block">
            <span className="text-xs text-gray-400">X formula</span>
            <input
              className="mt-1 block w-full bg-gray-800 text-white rounded px-2 py-1.5 text-sm font-mono"
              placeholder='e.g. 0  or  A.x + shoulder'
              value={xFormula}
              onChange={e => setXFormula(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleCommit() }}
            />
          </label>

          <label className="block">
            <span className="text-xs text-gray-400">Y formula</span>
            <input
              className="mt-1 block w-full bg-gray-800 text-white rounded px-2 py-1.5 text-sm font-mono"
              placeholder='e.g. 0  or  A.y - bust/4'
              value={yFormula}
              onChange={e => setYFormula(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleCommit() }}
            />
          </label>
        </div>

        <div className="flex gap-2 mt-5">
          <button
            onClick={handleCommit}
            className="flex-1 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium"
          >
            Add
          </button>
          <button
            onClick={() => setOpen(false)}
            className="flex-1 py-1.5 rounded bg-gray-700 hover:bg-gray-600 text-gray-300 text-sm"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
