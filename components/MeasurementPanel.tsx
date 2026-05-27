'use client'

import { useState } from 'react'
import { usePatternStore } from '@/lib/store'

type SubTab = 'body' | 'params'

function MeasurementTable({
  entries,
  unitLabel,
  onValueChange,
  onRemove,
  readonlyNames,
}: {
  entries: [string, number][]
  unitLabel: string
  onValueChange: (key: string, raw: string) => void
  onRemove: (key: string) => void
  readonlyNames?: boolean
}) {
  const { measurements, setMeasurement, removeMeasurement } = usePatternStore()
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [newName, setNewName] = useState('')

  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-gray-500 text-xs">
          <th className="px-4 py-2 text-left font-medium">Name</th>
          <th className="px-4 py-2 text-right font-medium">{unitLabel}</th>
          <th className="w-8" />
        </tr>
      </thead>
      <tbody>
        {entries.map(([key, val]) => (
          <tr key={key} className="group border-t border-gray-800 hover:bg-gray-800/50">
            <td className="px-4 py-1.5">
              {!readonlyNames && editingKey === key ? (
                <input
                  autoFocus
                  className="bg-gray-700 text-white rounded px-1.5 py-0.5 w-full text-sm"
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  onBlur={() => {
                    const trimmed = newName.trim()
                    if (trimmed && trimmed !== key) {
                      const v = measurements[key]
                      setMeasurement(trimmed, v)
                      removeMeasurement(key)
                    }
                    setEditingKey(null)
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                    if (e.key === 'Escape') setEditingKey(null)
                  }}
                />
              ) : (
                <span
                  className={`text-gray-200 ${readonlyNames ? 'text-gray-400 font-mono text-[11px]' : 'cursor-pointer'}`}
                  onDoubleClick={() => {
                    if (!readonlyNames) { setEditingKey(key); setNewName(key) }
                  }}
                >
                  {key}
                </span>
              )}
            </td>
            <td className="px-4 py-1.5 text-right">
              <input
                type="number"
                step="0.001"
                className="bg-transparent text-gray-100 text-right w-20 focus:outline-none focus:bg-gray-700 rounded px-1"
                value={val}
                onChange={e => onValueChange(key, e.target.value)}
              />
            </td>
            <td className="pr-2">
              <button
                className="opacity-0 group-hover:opacity-100 text-gray-500 hover:text-red-400 text-xs px-1"
                onClick={() => onRemove(key)}
              >
                ×
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function MeasurementPanel() {
  const { measurements, setMeasurement, removeMeasurement, units } = usePatternStore()
  const [subTab, setSubTab] = useState<SubTab>('body')
  const [addingNew, setAddingNew] = useState(false)
  const [addName, setAddName] = useState('')
  const [addValue, setAddValue] = useState('')

  const bodyEntries = Object.entries(measurements).filter(([k]) => !k.startsWith('c_'))
  const paramEntries = Object.entries(measurements).filter(([k]) => k.startsWith('c_'))

  const handleValueChange = (key: string, raw: string) => {
    const n = parseFloat(raw)
    if (!isNaN(n)) setMeasurement(key, n)
  }

  const handleAddCommit = () => {
    const name = addName.trim()
    const val = parseFloat(addValue)
    if (name && !isNaN(val)) setMeasurement(name, val)
    setAddingNew(false)
    setAddName('')
    setAddValue('')
  }

  return (
    <div className="flex flex-col h-full">
      {/* Sub-tabs */}
      <div className="flex border-b border-gray-800">
        {(['body', 'params'] as SubTab[]).map(tab => (
          <button
            key={tab}
            onClick={() => setSubTab(tab)}
            className={`flex-1 py-2 text-[10px] font-medium capitalize transition-colors relative
              ${subTab === tab ? 'text-white border-b-2 border-blue-500' : 'text-gray-500 hover:text-gray-300'}`}
          >
            {tab === 'body' ? 'Body' : 'Parameters'}
            {tab === 'params' && paramEntries.length > 0 && (
              <span className="ml-1 text-[9px] text-amber-500">{paramEntries.length}</span>
            )}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto">
        {subTab === 'body' ? (
          <>
            {bodyEntries.length === 0 && (
              <p className="px-4 py-3 text-xs text-gray-600">No body measurements yet.</p>
            )}
            <MeasurementTable
              entries={bodyEntries}
              unitLabel={units}
              onValueChange={handleValueChange}
              onRemove={removeMeasurement}
            />
            {addingNew && (
              <div className="border-t border-gray-800 px-4 py-2 flex gap-2">
                <input
                  autoFocus
                  placeholder="name"
                  className="bg-gray-700 text-white rounded px-1.5 py-0.5 flex-1 text-sm"
                  value={addName}
                  onChange={e => setAddName(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') handleAddCommit()
                    if (e.key === 'Escape') { setAddingNew(false); setAddName(''); setAddValue('') }
                  }}
                />
                <input
                  type="number"
                  placeholder="val"
                  className="bg-gray-700 text-white rounded px-1.5 py-0.5 w-16 text-right text-sm"
                  value={addValue}
                  onChange={e => setAddValue(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') handleAddCommit()
                    if (e.key === 'Escape') { setAddingNew(false); setAddName(''); setAddValue('') }
                  }}
                />
              </div>
            )}
          </>
        ) : (
          <>
            {paramEntries.length === 0 ? (
              <p className="px-4 py-3 text-xs text-gray-600">
                No constraint parameters yet. Apply a geometric constraint (Lock Distance, Lock Angle, etc.) to auto-generate parameters here.
              </p>
            ) : (
              <>
                <div className="px-3 pt-2 pb-1 text-[10px] text-amber-600">
                  Auto-generated by constraints. Edit value to adjust; name is locked.
                </div>
                <MeasurementTable
                  entries={paramEntries}
                  unitLabel={units}
                  onValueChange={handleValueChange}
                  onRemove={removeMeasurement}
                  readonlyNames
                />
              </>
            )}
          </>
        )}
      </div>

      {subTab === 'body' && (
        <div className="px-4 py-3 border-t border-gray-700">
          <button
            className="w-full text-sm py-1.5 rounded bg-gray-700 hover:bg-gray-600 text-gray-300 hover:text-white transition-colors"
            onClick={() => setAddingNew(true)}
          >
            + Add measurement
          </button>
        </div>
      )}
    </div>
  )
}
