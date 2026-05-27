import { usePatternStore, PatternPoint, PatternLine, PatternConstraint, ConstraintType, GeoConstraint, GeoConstraintType, setPointCounter } from './store'

function makeId(): string {
  return `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

export function loadProject(json: string): void {
  const data = JSON.parse(json)

  if (!data.__patternCAD) {
    throw new Error('Not a valid Pattern CAD project file')
  }

  // ── Points ──
  const nameToId: Record<string, string> = {}
  const points: Record<string, PatternPoint> = {}

  for (const tp of (data.points ?? [])) {
    const id = makeId()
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

  // ── Lines ──
  const lines: PatternLine[] = []
  // Key "from→to" → lineId for constraint resolution
  const lineKey2Id: Record<string, string> = {}

  for (const tl of (data.lines ?? [])) {
    const fromId = nameToId[tl.from]
    const toId   = nameToId[tl.to]
    if (!fromId || !toId) continue
    const id = makeId()
    lineKey2Id[`${tl.from}→${tl.to}`] = id
    lines.push({
      id,
      fromId,
      toId,
      isConstruction: tl.construction ?? false,
      lineStyle: tl.style ?? 'solid',
    })
  }

  // ── Constraints ──
  const constraints: PatternConstraint[] = []

  for (const sc of (data.constraints ?? [])) {
    const c: PatternConstraint = { id: makeId(), type: sc.type as ConstraintType }
    if (sc.text  != null) c.text  = sc.text
    if (sc.value != null) c.value = sc.value
    if (sc.pointName) c.pointId = nameToId[sc.pointName]
    if (sc.lineFrom && sc.lineTo) {
      c.lineId = lineKey2Id[`${sc.lineFrom}→${sc.lineTo}`]
    }
    if (c.lineId || c.pointId) constraints.push(c)
  }

  // ── Geo Constraints ──
  const geoConstraints: GeoConstraint[] = []
  for (const sgc of (data.geoConstraints ?? [])) {
    const pointId = nameToId[sgc.point]
    if (!pointId) continue
    const refIds = (sgc.refs as string[]).map((name: string) => nameToId[name]).filter(Boolean)
    if (refIds.length !== (sgc.refs as string[]).length) continue
    geoConstraints.push({
      id: makeId(),
      type: sgc.type as GeoConstraintType,
      pointId,
      refIds,
      ...(sgc.paramName ? { paramName: sgc.paramName } : {}),
    })
  }

  usePatternStore.setState({
    projectName: data.projectName ?? 'Untitled Pattern',
    measurements: { ...data.measurements },
    points,
    lines,
    constraints,
    geoConstraints,
    selectedId: null,
    selectedLineId: null,
    activeTool: 'select',
    error: null,
  })

  setPointCounter(26)
  usePatternStore.getState().recalculate()
}
