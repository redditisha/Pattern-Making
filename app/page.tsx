'use client'

import { useState } from 'react'
import MeasurementPanel from '@/components/MeasurementPanel'
import PointsPanel from '@/components/PointsPanel'
import ConstraintsPanel from '@/components/ConstraintsPanel'
import ToolPanel from '@/components/ToolPanel'
import CanvasWrapper from '@/components/CanvasWrapper'
import ImportTemplateButton from '@/components/ImportTemplateButton'
import ExportMenu from '@/components/ExportMenu'
import { usePatternStore, Units } from '@/lib/store'

type LeftTab = 'measurements' | 'points' | 'constraints'

const UNITS: Units[] = ['cm', 'mm', 'inch']

export default function Home() {
  const [leftTab, setLeftTab] = useState<LeftTab>('measurements')
  const {
    recalculate, showDimensions, toggleDimensions,
    projectName, setProjectName,
    units, setUnits,
  } = usePatternStore()

  const [editingName, setEditingName] = useState(false)
  const [nameDraft,   setNameDraft]   = useState(projectName)

  const commitName = () => {
    setProjectName(nameDraft.trim() || 'Untitled Pattern')
    setEditingName(false)
  }

  return (
    <div className="flex flex-col h-screen bg-gray-950 text-gray-100 overflow-hidden">
      {/* Top bar */}
      <header className="flex items-center gap-2 px-4 h-10 border-b border-gray-800 flex-shrink-0 bg-gray-900">

        {/* Project name */}
        {editingName ? (
          <input
            autoFocus
            className="text-sm font-semibold bg-gray-800 text-white rounded px-2 py-0.5 w-48"
            value={nameDraft}
            onChange={e => setNameDraft(e.target.value)}
            onBlur={commitName}
            onKeyDown={e => {
              if (e.key === 'Enter') commitName()
              if (e.key === 'Escape') { setNameDraft(projectName); setEditingName(false) }
            }}
          />
        ) : (
          <span
            className="text-sm font-semibold text-gray-200 cursor-pointer hover:text-white"
            title="Double-click to rename"
            onDoubleClick={() => { setNameDraft(projectName); setEditingName(true) }}
          >
            {projectName}
          </span>
        )}

        <div className="flex-1" />

        {/* Units selector */}
        <div className="flex items-center gap-0.5 bg-gray-800 rounded p-0.5">
          {UNITS.map(u => (
            <button
              key={u}
              onClick={() => setUnits(u)}
              className={`text-[10px] px-2 py-1 rounded font-medium transition-colors ${
                units === u
                  ? 'bg-gray-600 text-white'
                  : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              {u}
            </button>
          ))}
        </div>

        <ImportTemplateButton />
        <ExportMenu />

        <button
          onClick={toggleDimensions}
          className={`text-xs px-3 py-1.5 rounded font-medium transition-colors ${
            showDimensions
              ? 'bg-blue-700 text-white hover:bg-blue-600'
              : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white'
          }`}
        >
          Dimensions
        </button>

        <button
          onClick={recalculate}
          className="text-xs px-3 py-1.5 rounded bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white font-medium transition-colors"
        >
          Recalculate
        </button>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Tool strip */}
        <div className="flex-shrink-0 w-20 bg-gray-900 border-r border-gray-800 flex flex-col py-1">
          <ToolPanel />
        </div>

        {/* Left panel */}
        <div className="flex-shrink-0 w-56 bg-gray-900 border-r border-gray-800 flex flex-col">
          <div className="flex border-b border-gray-800">
            {(['measurements', 'points', 'constraints'] as LeftTab[]).map(tab => (
              <button
                key={tab}
                onClick={() => setLeftTab(tab)}
                className={`flex-1 py-2 text-[10px] font-medium capitalize transition-colors
                  ${leftTab === tab
                    ? 'text-white border-b-2 border-blue-500'
                    : 'text-gray-500 hover:text-gray-300'}`}
              >
                {tab === 'constraints' ? 'Constrain' : tab}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-hidden">
            {leftTab === 'measurements' && <MeasurementPanel />}
            {leftTab === 'points'       && <PointsPanel />}
            {leftTab === 'constraints'  && <ConstraintsPanel />}
          </div>
        </div>

        {/* Canvas */}
        <div className="flex-1 overflow-hidden">
          <CanvasWrapper />
        </div>
      </div>
    </div>
  )
}
