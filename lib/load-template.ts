import { usePatternStore, PatternPoint, PatternLine, setPointCounter } from './store'

export interface TemplatePoint {
  name: string
  x: string
  y: string
  construction?: boolean
  note?: string
}

export interface TemplateLine {
  from: string   // point name
  to: string     // point name
  construction?: boolean
  note?: string
}

export interface PatternTemplate {
  name: string
  version?: string
  description?: string
  measurements: Record<string, number>
  points: TemplatePoint[]
  lines: TemplateLine[]
}

function makeId(tag: string): string {
  return `tmpl-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

export function loadTemplate(template: PatternTemplate): void {
  // Build points map (keyed by ID)
  const nameToId: Record<string, string> = {}
  const points: Record<string, PatternPoint> = {}

  for (const tp of template.points) {
    const id = makeId(tp.name)
    nameToId[tp.name] = id
    points[id] = {
      id,
      name: tp.name,
      xFormula: tp.x,
      yFormula: tp.y,
      x: 0,
      y: 0,
      isConstruction: tp.construction ?? false,
    }
  }

  // Build lines (skip any with unresolved point names)
  const lines: PatternLine[] = []
  for (const tl of template.lines) {
    const fromId = nameToId[tl.from]
    const toId   = nameToId[tl.to]
    if (!fromId || !toId) continue
    lines.push({
      id: makeId(`${tl.from}-${tl.to}`),
      fromId,
      toId,
      isConstruction: tl.construction ?? false,
      lineStyle: 'solid',
    })
  }

  // Replace entire store state in one commit
  usePatternStore.setState({
    projectName: template.name,
    measurements: { ...template.measurements },
    points,
    lines,
    constraints: [],
    geoConstraints: [],
    selectedId: null,
    selectedLineId: null,
    activeTool: 'select',
    error: null,
  })

  // Advance the auto-name counter past single letters so new points don't clash
  setPointCounter(26)

  // Evaluate all formulas
  usePatternStore.getState().recalculate()
}
