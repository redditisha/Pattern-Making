'use client'

import { useState } from 'react'
import { usePatternStore } from '@/lib/store'

type EditingField = { id: string; field: 'x' | 'y' } | null

export default function PointsPanel() {
  const { points, updatePoint, removePoint, selectedId, setSelectedId } = usePatternStore()
  const [editing, setEditing] = useState<EditingField>(null)

  const pts = Object.values(points)

  const startEdit = (id: string, field: 'x' | 'y') => setEditing({ id, field })
  const stopEdit  = () => setEditing(null)

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-2.5 border-b border-gray-700">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">Points</h2>
        <p className="text-[10px] text-gray-600 mt-0.5">Double-click a formula to edit</p>
      </div>

      <div className="flex-1 overflow-y-auto">
        {pts.length === 0 ? (
          <p className="px-4 py-3 text-xs text-gray-500">No points yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-600 text-[10px] border-b border-gray-800">
                <th className="px-3 py-1 text-left font-medium">PT</th>
                <th className="px-1 py-1 text-left font-medium">x</th>
                <th className="px-1 py-1 text-left font-medium">y</th>
                <th className="w-5" />
              </tr>
            </thead>
            <tbody>
              {pts.map(pt => {
                const isSelected = selectedId === pt.id
                const editX = editing?.id === pt.id && editing.field === 'x'
                const editY = editing?.id === pt.id && editing.field === 'y'

                return (
                  <tr
                    key={pt.id}
                    className={`group border-t border-gray-800/60 cursor-pointer
                      ${isSelected ? 'bg-blue-900/25' : 'hover:bg-gray-800/40'}`}
                    onClick={() => setSelectedId(pt.id)}
                  >
                    <td className="px-3 py-1">
                      <span className={`font-mono text-xs font-semibold ${pt.isConstruction ? 'text-gray-500' : 'text-blue-300'}`}>
                        {pt.name}
                      </span>
                    </td>

                    {/* X formula */}
                    <td className="px-1 py-0.5">
                      {editX ? (
                        <input
                          autoFocus
                          className="bg-gray-700 text-white rounded px-1 py-0.5 w-full text-xs font-mono"
                          value={pt.xFormula}
                          onChange={e => updatePoint(pt.id, { xFormula: e.target.value })}
                          onBlur={stopEdit}
                          onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') stopEdit() }}
                        />
                      ) : (
                        <span
                          className="block font-mono text-xs text-gray-300 hover:text-white cursor-text truncate max-w-[72px]"
                          title={pt.xFormula}
                          onDoubleClick={e => { e.stopPropagation(); startEdit(pt.id, 'x') }}
                        >
                          {pt.xFormula || '0'}
                        </span>
                      )}
                    </td>

                    {/* Y formula */}
                    <td className="px-1 py-0.5">
                      {editY ? (
                        <input
                          autoFocus
                          className="bg-gray-700 text-white rounded px-1 py-0.5 w-full text-xs font-mono"
                          value={pt.yFormula}
                          onChange={e => updatePoint(pt.id, { yFormula: e.target.value })}
                          onBlur={stopEdit}
                          onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') stopEdit() }}
                        />
                      ) : (
                        <span
                          className="block font-mono text-xs text-gray-300 hover:text-white cursor-text truncate max-w-[72px]"
                          title={pt.yFormula}
                          onDoubleClick={e => { e.stopPropagation(); startEdit(pt.id, 'y') }}
                        >
                          {pt.yFormula || '0'}
                        </span>
                      )}
                    </td>

                    <td className="pr-1.5">
                      <button
                        className="opacity-0 group-hover:opacity-100 text-gray-600 hover:text-red-400 text-xs w-4 text-center"
                        onClick={e => { e.stopPropagation(); removePoint(pt.id) }}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
