import { create } from 'zustand'
import { evaluateFormulas } from './formula-engine'

export type Units = 'cm' | 'mm' | 'inch'
export type ActiveTool =
  | 'select' | 'point' | 'line'
  | 'midpoint' | 'intersection' | 'perp-foot'
  | 'parallel' | 'offset' | 'point-dist-angle'
  | 'lock-distance' | 'lock-angle' | 'lock-horizontal' | 'lock-vertical' | 'equal-length'
export type LineStyle = 'solid' | 'dashed' | 'dotted'
export type ConstraintType = 'label' | 'dimension' | 'grain-line' | 'seam-allowance'
export type GeoConstraintType = 'lock-distance' | 'lock-angle' | 'lock-horizontal' | 'lock-vertical' | 'equal-length'

export interface PatternPoint {
  id: string
  name: string
  xFormula: string
  yFormula: string
  x: number
  y: number
  isConstruction: boolean
}

export interface PatternLine {
  id: string
  fromId: string
  toId: string
  isConstruction: boolean
  lineStyle: LineStyle
}

// Annotation constraints (visual only — labels, grain lines, seam allowance)
export interface PatternConstraint {
  id: string
  type: ConstraintType
  lineId?: string
  pointId?: string
  text?: string
  value?: number
}

// Geometric constraints — enforce relationships via formula rewriting
export interface GeoConstraint {
  id: string
  type: GeoConstraintType
  pointId: string    // the constrained point (last pick)
  refIds: string[]   // reference point IDs in pick order
  paramName?: string // the c_ measurement name created (if any)
}

export interface PatternState {
  projectName: string
  measurements: Record<string, number>
  points: Record<string, PatternPoint>
  lines: PatternLine[]
  constraints: PatternConstraint[]
  geoConstraints: GeoConstraint[]
  activeTool: ActiveTool
  activeLineStyle: LineStyle
  selectedId: string | null
  selectedLineId: string | null
  showDimensions: boolean
  units: Units
  error: string | null

  // Measurement actions
  setMeasurement: (name: string, value: number) => void
  removeMeasurement: (name: string) => void
  renameMeasurement: (oldName: string, newName: string) => void

  // Point actions
  addPoint: (point: Omit<PatternPoint, 'id' | 'x' | 'y'>) => string
  updatePoint: (id: string, updates: Partial<Omit<PatternPoint, 'x' | 'y'>>) => void
  removePoint: (id: string) => void

  // Line actions
  addLine: (line: Omit<PatternLine, 'id'>) => void
  removeLine: (id: string) => void

  // Annotation constraint actions
  addConstraint: (c: Omit<PatternConstraint, 'id'>) => void
  removeConstraint: (id: string) => void
  updateConstraint: (id: string, updates: Partial<Omit<PatternConstraint, 'id'>>) => void

  // Geometric constraint actions
  addGeoConstraint: (gc: Omit<GeoConstraint, 'id'>) => void
  removeGeoConstraint: (id: string) => void  // also bakes formula + removes c_ measurement

  // UI actions
  setProjectName: (name: string) => void
  setActiveTool: (tool: ActiveTool) => void
  setActiveLineStyle: (style: LineStyle) => void
  setSelectedId: (id: string | null) => void
  setSelectedLineId: (id: string | null) => void
  toggleDimensions: () => void
  setUnits: (units: Units) => void

  recalculate: () => void
}

let pointCounter = 0
function nextPointName(): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  const idx   = pointCounter % 26
  const cycle = Math.floor(pointCounter / 26)
  pointCounter++
  return cycle === 0 ? letters[idx] : letters[idx] + cycle
}

function nextId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

export const usePatternStore = create<PatternState>((set, get) => ({
  projectName: 'Untitled Pattern',
  measurements: { bust: 89, waist: 70, hip: 95, shoulder: 11.5 },
  points: {},
  lines: [],
  constraints: [],
  geoConstraints: [],
  activeTool: 'select',
  activeLineStyle: 'solid',
  selectedId: null,
  selectedLineId: null,
  showDimensions: false,
  units: 'cm',
  error: null,

  setMeasurement: (name, value) => {
    set(s => ({ measurements: { ...s.measurements, [name]: value } }))
  },

  removeMeasurement: (name) => {
    set(s => {
      const m = { ...s.measurements }
      delete m[name]
      return { measurements: m }
    })
  },

  renameMeasurement: (oldName, newName) => {
    set(s => {
      const m = { ...s.measurements }
      m[newName] = m[oldName]
      delete m[oldName]
      return { measurements: m }
    })
  },

  addPoint: (point) => {
    const id = nextId()
    set(s => ({ points: { ...s.points, [id]: { ...point, id, x: 0, y: 0 } } }))
    get().recalculate()
    return id
  },

  updatePoint: (id, updates) => {
    set(s => ({ points: { ...s.points, [id]: { ...s.points[id], ...updates } } }))
    get().recalculate()
  },

  removePoint: (id) => {
    const s = get()
    const pts = { ...s.points }
    delete pts[id]

    // Bake any constrained points whose reference was this point
    const orphaned = s.geoConstraints.filter(gc => gc.refIds.includes(id))
    for (const gc of orphaned) {
      const pt = pts[gc.pointId]
      if (pt) {
        pts[gc.pointId] = { ...pt, xFormula: String(+pt.x.toFixed(4)), yFormula: String(+pt.y.toFixed(4)) }
      }
    }

    set({
      points: pts,
      lines: s.lines.filter(l => l.fromId !== id && l.toId !== id),
      constraints: s.constraints.filter(c => c.pointId !== id),
      geoConstraints: s.geoConstraints.filter(gc => gc.pointId !== id && !gc.refIds.includes(id)),
    })
  },

  addLine: (line) => {
    const id = nextId()
    set(s => ({ lines: [...s.lines, { ...line, lineStyle: line.lineStyle ?? 'solid', id }] }))
  },

  removeLine: (id) => {
    set(s => ({
      lines: s.lines.filter(l => l.id !== id),
      constraints: s.constraints.filter(c => c.lineId !== id),
      selectedLineId: s.selectedLineId === id ? null : s.selectedLineId,
    }))
  },

  addConstraint: (c) => {
    const id = nextId()
    set(s => ({ constraints: [...s.constraints, { ...c, id }] }))
  },

  removeConstraint: (id) => {
    set(s => ({ constraints: s.constraints.filter(c => c.id !== id) }))
  },

  updateConstraint: (id, updates) => {
    set(s => ({ constraints: s.constraints.map(c => c.id === id ? { ...c, ...updates } : c) }))
  },

  addGeoConstraint: (gc) => {
    const id = nextId()
    set(s => ({ geoConstraints: [...s.geoConstraints, { ...gc, id }] }))
  },

  removeGeoConstraint: (id) => {
    const gc = get().geoConstraints.find(c => c.id === id)
    if (!gc) return
    // Bake current computed position to literals
    const pt = get().points[gc.pointId]
    if (pt) {
      set(s => ({
        points: {
          ...s.points,
          [gc.pointId]: { ...s.points[gc.pointId], xFormula: String(+pt.x.toFixed(4)), yFormula: String(+pt.y.toFixed(4)) },
        },
      }))
    }
    // Remove auto-generated c_ measurement
    if (gc.paramName) {
      set(s => {
        const m = { ...s.measurements }
        delete m[gc.paramName!]
        return { measurements: m }
      })
    }
    set(s => ({ geoConstraints: s.geoConstraints.filter(c => c.id !== id) }))
  },

  setProjectName: (name) => set({ projectName: name }),
  setActiveTool: (tool) => set({ activeTool: tool }),
  setActiveLineStyle: (style) => set({ activeLineStyle: style }),
  setSelectedId: (id) => set({ selectedId: id, selectedLineId: null }),
  setSelectedLineId: (id) => set({ selectedLineId: id, selectedId: null }),
  toggleDimensions: () => set(s => ({ showDimensions: !s.showDimensions })),
  setUnits: (units) => set({ units }),

  recalculate: () => {
    const { measurements, points } = get()
    const result = evaluateFormulas(measurements, points)
    if (result.error) {
      set({ error: result.error })
    } else {
      const nameToId: Record<string, string> = {}
      for (const [id, pt] of Object.entries(points)) nameToId[pt.name] = id
      set(s => {
        const updated = { ...s.points }
        for (const [name, coords] of Object.entries(result.computed)) {
          const ptId = nameToId[name]
          if (ptId && updated[ptId]) updated[ptId] = { ...updated[ptId], x: coords.x, y: coords.y }
        }
        return { points: updated, error: null }
      })
    }
  },
}))

export { nextPointName }
export function setPointCounter(n: number) { pointCounter = n }
