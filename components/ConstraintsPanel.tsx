'use client'

import { useState } from 'react'
import { usePatternStore, ConstraintType, PatternConstraint, GeoConstraint, GeoConstraintType } from '@/lib/store'

const CONSTRAINT_ICONS: Record<ConstraintType, string> = {
  'label':          '🏷',
  'dimension':      '↔',
  'grain-line':     '⇕',
  'seam-allowance': '⊟',
}

const CONSTRAINT_LABELS: Record<ConstraintType, string> = {
  'label':          'Label',
  'dimension':      'Dimension',
  'grain-line':     'Grain Line',
  'seam-allowance': 'Seam Allow.',
}

const GEO_LABELS: Record<GeoConstraintType, string> = {
  'lock-distance':   'Lock Dist',
  'lock-angle':      'Lock Angle',
  'lock-horizontal': 'Horizontal',
  'lock-vertical':   'Vertical',
  'equal-length':    'Equal Len',
}

const GEO_ICONS: Record<GeoConstraintType, string> = {
  'lock-distance':   '↔',
  'lock-angle':      '∠',
  'lock-horizontal': '—',
  'lock-vertical':   '|',
  'equal-length':    '=',
}

function GeoConstraintRow({ gc }: { gc: GeoConstraint }) {
  const { points, measurements, removeGeoConstraint } = usePatternStore()
  const pt = points[gc.pointId]
  const refNames = gc.refIds.map(id => points[id]?.name ?? '?').join(', ')

  return (
    <div className="group flex items-center gap-2 px-3 py-1.5 border-t border-gray-800/60 hover:bg-gray-800/30">
      <span className="text-sm leading-none w-4 text-center flex-shrink-0 text-amber-400" title={GEO_LABELS[gc.type]}>
        {GEO_ICONS[gc.type]}
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-[10px] text-gray-400 font-mono truncate">
          {pt?.name ?? '?'} ← {refNames}
        </div>
        <div className="text-[10px] text-gray-600 truncate">
          {GEO_LABELS[gc.type]}
          {gc.paramName && measurements[gc.paramName] != null && (
            <span className="ml-1 text-amber-700">{measurements[gc.paramName].toFixed(4)}</span>
          )}
        </div>
      </div>
      <button
        className="opacity-0 group-hover:opacity-100 text-gray-600 hover:text-red-400 text-xs w-4 text-center flex-shrink-0"
        title="Remove constraint (bakes position)"
        onClick={() => removeGeoConstraint(gc.id)}
      >
        ×
      </button>
    </div>
  )
}

interface AddFormProps {
  type: ConstraintType
  lineId?: string
  pointId?: string
  onDone: () => void
}

function AddForm({ type, lineId, pointId, onDone }: AddFormProps) {
  const { addConstraint } = usePatternStore()
  const [text,  setText]  = useState('')
  const [value, setValue] = useState('1')

  const commit = () => {
    const base = lineId ? { lineId } : { pointId }
    if (type === 'label') {
      if (!text.trim()) return
      addConstraint({ type, ...base, text: text.trim() })
    } else if (type === 'seam-allowance') {
      const v = parseFloat(value)
      if (!isFinite(v)) return
      addConstraint({ type, ...base, value: v })
    } else {
      addConstraint({ type, ...base })
    }
    onDone()
  }

  return (
    <div className="px-3 py-2 bg-gray-800/60 rounded mx-2 mb-2 space-y-1.5">
      <div className="text-[10px] text-gray-400 font-medium uppercase tracking-wider">
        {CONSTRAINT_LABELS[type]}
      </div>
      {type === 'label' && (
        <input
          autoFocus
          placeholder="Label text…"
          className="w-full bg-gray-700 text-white rounded px-2 py-1 text-xs"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') onDone() }}
        />
      )}
      {type === 'seam-allowance' && (
        <div className="flex items-center gap-2">
          <span className="text-gray-500 text-xs">cm</span>
          <input
            autoFocus
            type="number" step="0.1"
            className="w-20 bg-gray-700 text-white rounded px-2 py-1 text-xs font-mono"
            value={value}
            onChange={e => setValue(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') onDone() }}
          />
        </div>
      )}
      {(type === 'grain-line' || type === 'dimension') && (
        <div className="text-[10px] text-gray-500">No extra options needed.</div>
      )}
      <div className="flex gap-1 pt-0.5">
        <button onClick={commit}
          className="flex-1 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium">
          Add
        </button>
        <button onClick={onDone}
          className="flex-1 py-1 rounded bg-gray-700 hover:bg-gray-600 text-gray-300 text-xs">
          Cancel
        </button>
      </div>
    </div>
  )
}

function AnnotationConstraintRow({ c }: { c: PatternConstraint }) {
  const { points, lines, removeConstraint, updateConstraint } = usePatternStore()
  const [editing, setEditing] = useState(false)
  const [draft,   setDraft]   = useState(c.text ?? String(c.value ?? ''))

  const attachedName = c.lineId
    ? (() => {
        const line = lines.find(l => l.id === c.lineId)
        if (!line) return '?'
        const f = points[line.fromId], t = points[line.toId]
        return f && t ? `${f.name}–${t.name}` : '?'
      })()
    : c.pointId
    ? (points[c.pointId]?.name ?? '?')
    : '?'

  const commitEdit = () => {
    if (c.type === 'label') updateConstraint(c.id, { text: draft })
    if (c.type === 'seam-allowance') {
      const v = parseFloat(draft)
      if (isFinite(v)) updateConstraint(c.id, { value: v })
    }
    setEditing(false)
  }

  return (
    <div className="group flex items-center gap-2 px-3 py-1.5 border-t border-gray-800/60 hover:bg-gray-800/30">
      <span className="text-base leading-none w-4 text-center flex-shrink-0"
        title={CONSTRAINT_LABELS[c.type]}>
        {CONSTRAINT_ICONS[c.type]}
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-[10px] text-gray-500 truncate">{attachedName}</div>
        {editing ? (
          <input
            autoFocus
            className="w-full bg-gray-700 text-white rounded px-1.5 py-0.5 text-xs mt-0.5"
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={e => { if (e.key === 'Enter') commitEdit(); if (e.key === 'Escape') setEditing(false) }}
          />
        ) : (
          <div
            className="text-xs text-gray-300 truncate cursor-text"
            onDoubleClick={() => {
              if (c.type === 'label' || c.type === 'seam-allowance') {
                setDraft(c.text ?? String(c.value ?? ''))
                setEditing(true)
              }
            }}
          >
            {c.type === 'label'          && (c.text || '—')}
            {c.type === 'dimension'      && 'show length'}
            {c.type === 'grain-line'     && 'grain direction'}
            {c.type === 'seam-allowance' && `${c.value ?? 0} cm`}
          </div>
        )}
      </div>
      <button
        className="opacity-0 group-hover:opacity-100 text-gray-600 hover:text-red-400 text-xs w-4 text-center flex-shrink-0"
        onClick={() => removeConstraint(c.id)}
      >
        ×
      </button>
    </div>
  )
}

const LINE_TYPES: ConstraintType[]  = ['label', 'dimension', 'grain-line', 'seam-allowance']
const POINT_TYPES: ConstraintType[] = ['label']

export default function ConstraintsPanel() {
  const { constraints, geoConstraints, selectedId, selectedLineId, points, lines } = usePatternStore()
  const [adding, setAdding] = useState<ConstraintType | null>(null)

  const selPoint = selectedId ? points[selectedId] : null
  const selLine  = selectedLineId ? lines.find(l => l.id === selectedLineId) : null
  const selLineLabel = selLine
    ? (() => {
        const f = points[selLine.fromId], t = points[selLine.toId]
        return f && t ? `${f.name}–${t.name}` : selLine.id
      })()
    : null

  const availableTypes: ConstraintType[] = selLine ? LINE_TYPES : selPoint ? POINT_TYPES : []

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-2.5 border-b border-gray-700">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">Constraints</h2>
        <p className="text-[10px] text-gray-600 mt-0.5">Select a point or line to add annotation</p>
      </div>

      {/* ── Geometric constraints list ── */}
      {geoConstraints.length > 0 && (
        <div className="border-b border-gray-700">
          <div className="px-3 py-1 text-[9px] font-semibold uppercase tracking-widest text-amber-700">
            Geometric ({geoConstraints.length})
          </div>
          {geoConstraints.map(gc => <GeoConstraintRow key={gc.id} gc={gc} />)}
        </div>
      )}

      {/* Selection context */}
      <div className="px-3 py-2 border-b border-gray-800">
        {selLine ? (
          <div className="text-xs text-blue-300 font-mono">Line: {selLineLabel}</div>
        ) : selPoint ? (
          <div className="text-xs text-blue-300 font-mono">Point: {selPoint.name}</div>
        ) : (
          <div className="text-xs text-gray-600 italic">Nothing selected</div>
        )}
      </div>

      {/* Add annotation buttons */}
      {availableTypes.length > 0 && !adding && (
        <div className="px-2 py-2 flex flex-wrap gap-1 border-b border-gray-800">
          {availableTypes.map(t => (
            <button
              key={t}
              onClick={() => setAdding(t)}
              className="flex items-center gap-1 px-2 py-1 rounded bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white text-[10px] transition-colors"
            >
              <span>{CONSTRAINT_ICONS[t]}</span>
              <span>+ {CONSTRAINT_LABELS[t]}</span>
            </button>
          ))}
        </div>
      )}

      {/* Add form */}
      {adding && (
        <div className="border-b border-gray-800 py-1">
          <AddForm
            type={adding}
            lineId={selLine?.id}
            pointId={selPoint?.id}
            onDone={() => setAdding(null)}
          />
        </div>
      )}

      {/* ── Annotation constraints list ── */}
      <div className="flex-1 overflow-y-auto">
        {constraints.length === 0 && geoConstraints.length === 0 ? (
          <p className="px-4 py-3 text-xs text-gray-600">No constraints yet.</p>
        ) : constraints.length === 0 ? (
          <p className="px-4 py-3 text-xs text-gray-600">No annotations yet.</p>
        ) : (
          constraints.map(c => <AnnotationConstraintRow key={c.id} c={c} />)
        )}
      </div>
    </div>
  )
}
