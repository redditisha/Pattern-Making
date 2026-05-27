'use client'

import { useState } from 'react'
import { usePatternStore, ActiveTool, LineStyle, nextPointName } from '@/lib/store'

const lineStyles: { id: LineStyle; label: string; dash: string }[] = [
  { id: 'solid',  label: 'Solid',  dash: '——' },
  { id: 'dashed', label: 'Dashed', dash: '- -' },
  { id: 'dotted', label: 'Dotted', dash: '···' },
]

interface AddPointFormProps {
  onClose: () => void
}

function AddPointForm({ onClose }: AddPointFormProps) {
  const { addPoint } = usePatternStore()
  const [name, setName]         = useState(nextPointName())
  const [xFormula, setXFormula] = useState('0')
  const [yFormula, setYFormula] = useState('0')

  const commit = () => {
    if (!name.trim()) return
    addPoint({ name: name.trim(), xFormula, yFormula, isConstruction: false })
    onClose()
  }

  return (
    <div className="px-2 pb-2 space-y-1.5">
      <div className="text-[10px] text-gray-500 uppercase tracking-wider pt-1">Add Point</div>
      <input
        autoFocus
        placeholder="Name"
        className="w-full bg-gray-800 text-white rounded px-2 py-1 text-xs font-mono"
        value={name}
        onChange={e => setName(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') onClose() }}
      />
      <input
        placeholder="x formula"
        className="w-full bg-gray-800 text-white rounded px-2 py-1 text-xs font-mono"
        value={xFormula}
        onChange={e => setXFormula(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') onClose() }}
      />
      <input
        placeholder="y formula"
        className="w-full bg-gray-800 text-white rounded px-2 py-1 text-xs font-mono"
        value={yFormula}
        onChange={e => setYFormula(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') onClose() }}
      />
      <div className="flex gap-1 pt-0.5">
        <button onClick={commit}
          className="flex-1 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium">
          Add
        </button>
        <button onClick={onClose}
          className="flex-1 py-1 rounded bg-gray-700 hover:bg-gray-600 text-gray-300 text-xs">
          Cancel
        </button>
      </div>
    </div>
  )
}

function Divider({ label }: { label: string }) {
  return (
    <div className="px-2 pt-2 pb-0.5">
      <div className="text-[9px] font-semibold uppercase tracking-widest text-gray-600">{label}</div>
    </div>
  )
}

function ToolBtn({ label, icon, hint, active, onClick }: {
  label: string; icon: string; hint?: string; active: boolean; onClick: () => void
}) {
  return (
    <button
      title={hint ?? label}
      onClick={onClick}
      className={`flex flex-col items-center justify-center w-full h-11 rounded text-sm transition-colors
        ${active ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white'}`}
    >
      <span className="text-base leading-none">{icon}</span>
      <span className="text-[9px] mt-0.5 leading-tight text-center px-0.5">{label}</span>
    </button>
  )
}

export default function ToolPanel() {
  const { activeTool, setActiveTool, activeLineStyle, setActiveLineStyle } = usePatternStore()
  const [showAddPoint, setShowAddPoint] = useState(false)

  const setTool = (t: ActiveTool) => {
    setActiveTool(t)
    setShowAddPoint(false)
  }

  return (
    <div className="flex flex-col w-full gap-0.5 py-1 px-1.5 overflow-y-auto">

      <Divider label="Select" />
      <ToolBtn label="Select" icon="↖" active={activeTool === 'select'} onClick={() => setTool('select')} />

      <Divider label="Points" />
      <ToolBtn label="Point" icon="⊕" hint="Click canvas to place a point" active={activeTool === 'point'} onClick={() => setTool('point')} />
      <ToolBtn label="Midpoint" icon="⊙" hint="Pick 2 points → midpoint" active={activeTool === 'midpoint'} onClick={() => setTool('midpoint')} />
      <ToolBtn label="Dist+Ang" icon="↗" hint="Pick base point → enter distance & angle" active={activeTool === 'point-dist-angle'} onClick={() => setTool('point-dist-angle')} />
      <ToolBtn label="Intersect" icon="✕" hint="Pick 4 points (2 lines) → intersection" active={activeTool === 'intersection'} onClick={() => setTool('intersection')} />
      <ToolBtn label="Perp Foot" icon="⊥" hint="Pick point P, then line A–B → foot of perpendicular" active={activeTool === 'perp-foot'} onClick={() => setTool('perp-foot')} />

      <Divider label="Lines" />
      <ToolBtn label="Line" icon="╱" hint="Click two points to draw a line" active={activeTool === 'line'} onClick={() => setTool('line')} />
      <ToolBtn label="Parallel" icon="∥" hint="Pick ref line A–B, then through-point C" active={activeTool === 'parallel'} onClick={() => setTool('parallel')} />
      <ToolBtn label="Offset" icon="⇥" hint="Pick line A–B → enter offset distance" active={activeTool === 'offset'} onClick={() => setTool('offset')} />

      <Divider label="Constrain" />
      <ToolBtn label="Lock Dist" icon="↔" hint="Pick ref point A, constrained point B → locks distance" active={activeTool === 'lock-distance'} onClick={() => setTool('lock-distance')} />
      <ToolBtn label="Lock Ang" icon="∠" hint="Pick A (dir start), B (vertex), C (constrained) → locks angle" active={activeTool === 'lock-angle'} onClick={() => setTool('lock-angle')} />
      <ToolBtn label="Horiz" icon="—" hint="Pick ref A (gives Y), constrained B → locks Y" active={activeTool === 'lock-horizontal'} onClick={() => setTool('lock-horizontal')} />
      <ToolBtn label="Vert" icon="|" hint="Pick ref A (gives X), constrained B → locks X" active={activeTool === 'lock-vertical'} onClick={() => setTool('lock-vertical')} />
      <ToolBtn label="Equal Len" icon="=" hint="Pick A–B (ref length), D (anchor), C (constrained) → |DC|=|AB|" active={activeTool === 'equal-length'} onClick={() => setTool('equal-length')} />

      {/* Line style sub-options */}
      {(activeTool === 'line' || activeTool === 'parallel' || activeTool === 'offset') && (
        <div className="flex flex-col gap-0.5 px-0.5 pt-0.5">
          {lineStyles.map(ls => (
            <button
              key={ls.id}
              onClick={() => setActiveLineStyle(ls.id)}
              className={`flex items-center gap-1.5 px-2 py-1 rounded text-[10px] transition-colors
                ${activeLineStyle === ls.id
                  ? 'bg-blue-900 text-blue-300'
                  : 'text-gray-500 hover:bg-gray-800 hover:text-gray-300'}`}
            >
              <span className="font-mono text-[11px] w-5">{ls.dash}</span>
              <span>{ls.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Add Point form at bottom */}
      <div className="flex-1" />
      <div className="border-t border-gray-800 mt-1 pt-1">
        {showAddPoint ? (
          <AddPointForm onClose={() => setShowAddPoint(false)} />
        ) : (
          <button
            onClick={() => { setShowAddPoint(true); setActiveTool('select') }}
            className="w-full py-1.5 rounded bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white text-[10px] transition-colors"
          >
            + Add Point
          </button>
        )}
      </div>

    </div>
  )
}
