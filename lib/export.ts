import { PatternPoint, PatternLine, PatternConstraint, GeoConstraint } from './store'

// ── File download helper ──────────────────────────────────────────────────────
export function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href     = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// ── Project JSON ──────────────────────────────────────────────────────────────
export function buildProjectJSON(
  projectName: string,
  measurements: Record<string, number>,
  points: Record<string, PatternPoint>,
  lines: PatternLine[],
  constraints: PatternConstraint[],
  geoConstraints: GeoConstraint[] = [],
): string {
  const idToName: Record<string, string> = {}
  for (const pt of Object.values(points)) idToName[pt.id] = pt.name

  const lineIdToEnds: Record<string, { from: string; to: string }> = {}
  for (const l of lines) {
    lineIdToEnds[l.id] = { from: idToName[l.fromId] ?? '', to: idToName[l.toId] ?? '' }
  }

  const savedPoints = Object.values(points).map(pt => ({
    name: pt.name,
    x: pt.xFormula,
    y: pt.yFormula,
    ...(pt.isConstruction ? { construction: true } : {}),
  }))

  const savedLines = lines.map(l => ({
    from: idToName[l.fromId] ?? '',
    to:   idToName[l.toId]   ?? '',
    ...(l.isConstruction          ? { construction: true }    : {}),
    ...(l.lineStyle !== 'solid'   ? { style: l.lineStyle }    : {}),
  }))

  const savedConstraints = constraints.map(c => {
    const out: Record<string, unknown> = { type: c.type }
    if (c.text  != null) out.text  = c.text
    if (c.value != null) out.value = c.value
    if (c.pointId) out.pointName = idToName[c.pointId]
    if (c.lineId) {
      const ends = lineIdToEnds[c.lineId]
      if (ends) { out.lineFrom = ends.from; out.lineTo = ends.to }
    }
    return out
  })

  const savedGeoConstraints = geoConstraints.map(gc => ({
    type: gc.type,
    point: idToName[gc.pointId] ?? '',
    refs: gc.refIds.map(id => idToName[id] ?? ''),
    ...(gc.paramName ? { paramName: gc.paramName } : {}),
  }))

  return JSON.stringify({
    __patternCAD: true,
    version: '1.1',
    projectName,
    measurements,
    points: savedPoints,
    lines: savedLines,
    constraints: savedConstraints,
    geoConstraints: savedGeoConstraints,
  }, null, 2)
}

// ── DXF Export ───────────────────────────────────────────────────────────────
export function buildDXF(
  points: Record<string, PatternPoint>,
  lines: PatternLine[],
): string {
  const s = (n: number) => (n * 10).toFixed(4) // cm → mm

  let d = ''
  d += '0\nSECTION\n2\nHEADER\n'
  d += '9\n$INSUNITS\n70\n4\n'   // 4 = millimetres
  d += '0\nENDSEC\n'
  d += '0\nSECTION\n2\nLAYER TABLE\n0\nENDSEC\n'
  d += '0\nSECTION\n2\nENTITIES\n'

  for (const line of lines) {
    const from = points[line.fromId], to = points[line.toId]
    if (!from || !to) continue
    const layer = line.isConstruction ? 'CONSTRUCTION' : 'PATTERN'
    d += `0\nLINE\n8\n${layer}\n`
    d += `10\n${s(from.x)}\n20\n${s(from.y)}\n30\n0.0\n`
    d += `11\n${s(to.x)}\n21\n${s(to.y)}\n31\n0.0\n`
  }

  // Point name labels as TEXT entities
  for (const pt of Object.values(points)) {
    if (pt.isConstruction) continue
    d += `0\nTEXT\n8\nLABELS\n`
    d += `10\n${s(pt.x)}\n20\n${s(pt.y)}\n30\n0.0\n`
    d += `40\n2.0\n`   // 2mm text height
    d += `1\n${pt.name}\n`
  }

  d += '0\nENDSEC\n0\nEOF\n'
  return d
}

// ── SVG Export (true-scale, printable) ───────────────────────────────────────
export function buildSVG(
  points: Record<string, PatternPoint>,
  lines: PatternLine[],
  constraints: PatternConstraint[],
  projectName = 'Pattern',
): string {
  const pts = Object.values(points)
  if (pts.length === 0) return '<svg xmlns="http://www.w3.org/2000/svg"></svg>'

  const margin = 2  // cm padding around pattern
  const xs = pts.map(p => p.x)
  const ys = pts.map(p => p.y)
  const minX = Math.min(...xs) - margin
  const maxX = Math.max(...xs) + margin
  const minY = Math.min(...ys) - margin
  const maxY = Math.max(...ys) + margin
  const W = maxX - minX
  const H = maxY - minY

  // Coordinate helpers — SVG y-axis is flipped vs world y
  const sx = (x: number) => (x - minX).toFixed(4)
  const sy = (y: number) => (maxY - y).toFixed(4)

  let svg = `<?xml version="1.0" encoding="UTF-8"?>\n`
  svg += `<svg xmlns="http://www.w3.org/2000/svg"`
  svg += ` width="${W.toFixed(2)}cm" height="${H.toFixed(2)}cm"`
  svg += ` viewBox="0 0 ${W.toFixed(4)} ${H.toFixed(4)}">\n`
  svg += `  <title>${projectName}</title>\n`
  svg += `  <style>text { font-family: Arial, sans-serif; }</style>\n`

  // ── Lines ──
  for (const line of lines) {
    const from = points[line.fromId], to = points[line.toId]
    if (!from || !to) continue
    const stroke = line.isConstruction ? '#999' : '#111'
    const sw     = line.isConstruction ? '0.01' : '0.02'
    let da = ''
    if (line.isConstruction)          da = ` stroke-dasharray="0.1 0.08"`
    else if (line.lineStyle === 'dashed') da = ` stroke-dasharray="0.25 0.1"`
    else if (line.lineStyle === 'dotted') da = ` stroke-dasharray="0.04 0.08"`
    svg += `  <line x1="${sx(from.x)}" y1="${sy(from.y)}" x2="${sx(to.x)}" y2="${sy(to.y)}"`
    svg += ` stroke="${stroke}" stroke-width="${sw}"${da}/>\n`
  }

  // ── Seam allowance offset lines ──
  for (const c of constraints) {
    if (c.type !== 'seam-allowance' || !c.lineId || c.value == null) continue
    const line = lines.find(l => l.id === c.lineId)
    if (!line) continue
    const from = points[line.fromId], to = points[line.toId]
    if (!from || !to) continue
    const dx = to.x - from.x, dy = to.y - from.y, norm = Math.hypot(dx, dy)
    if (norm < 1e-10) continue
    const d  = c.value
    const px = -dy / norm * d, py = dx / norm * d
    svg += `  <line x1="${sx(from.x + px)}" y1="${sy(from.y + py)}" x2="${sx(to.x + px)}" y2="${sy(to.y + py)}"`
    svg += ` stroke="#555" stroke-width="0.01" stroke-dasharray="0.06 0.06"/>\n`
    const mlx = (from.x + to.x) / 2 + px, mly = (from.y + to.y) / 2 + py
    svg += `  <text x="${sx(mlx)}" y="${sy(mly)}" font-size="0.22" fill="#555" text-anchor="middle">${c.value}cm SA</text>\n`
  }

  // ── Grain-line arrows (arrowhead marker) ──
  if (constraints.some(c => c.type === 'grain-line')) {
    svg += `  <defs>\n`
    svg += `    <marker id="arr" markerWidth="5" markerHeight="4" refX="5" refY="2" orient="auto"><polygon points="0 0,5 2,0 4" fill="#6B21A8"/></marker>\n`
    svg += `    <marker id="arr2" markerWidth="5" markerHeight="4" refX="0" refY="2" orient="auto"><polygon points="5 0,0 2,5 4" fill="#6B21A8"/></marker>\n`
    svg += `  </defs>\n`
    for (const c of constraints.filter(c => c.type === 'grain-line' && c.lineId)) {
      const line = lines.find(l => l.id === c.lineId)
      if (!line) continue
      const from = points[line.fromId], to = points[line.toId]
      if (!from || !to) continue
      svg += `  <line x1="${sx(from.x)}" y1="${sy(from.y)}" x2="${sx(to.x)}" y2="${sy(to.y)}"`
      svg += ` stroke="#6B21A8" stroke-width="0.02" marker-start="url(#arr2)" marker-end="url(#arr)"/>\n`
    }
  }

  // ── Point dots and labels ──
  for (const pt of pts) {
    if (pt.isConstruction) continue
    svg += `  <circle cx="${sx(pt.x)}" cy="${sy(pt.y)}" r="0.07" fill="#111"/>\n`
    svg += `  <text x="${(+sx(pt.x) + 0.1).toFixed(4)}" y="${(+sy(pt.y) - 0.06).toFixed(4)}" font-size="0.22" fill="#111">${pt.name}</text>\n`
  }

  // ── Text labels from constraints ──
  for (const c of constraints.filter(c => c.type === 'label' && c.text)) {
    if (c.lineId) {
      const line = lines.find(l => l.id === c.lineId)
      if (!line) continue
      const from = points[line.fromId], to = points[line.toId]
      if (!from || !to) continue
      const mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2
      svg += `  <text x="${sx(mx)}" y="${sy(my)}" font-size="0.28" fill="#92400E" text-anchor="middle" font-weight="bold">${c.text}</text>\n`
    } else if (c.pointId) {
      const pt = points[c.pointId]
      if (!pt) continue
      svg += `  <text x="${(+sx(pt.x) + 0.1).toFixed(4)}" y="${(+sy(pt.y) + 0.35).toFixed(4)}" font-size="0.28" fill="#92400E" font-weight="bold">${c.text}</text>\n`
    }
  }

  svg += `</svg>\n`
  return svg
}
