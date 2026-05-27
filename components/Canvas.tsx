'use client'

import { useEffect, useRef, useCallback, useState } from 'react'
import { Stage, Layer, Circle, Line, Text, Group, Arrow, RegularPolygon, Rect } from 'react-konva'
import Konva from 'konva'
import { usePatternStore, nextPointName, LineStyle, ActiveTool } from '@/lib/store'
import { computeConstrainedFormulas } from '@/lib/constraint-helpers'

const CM_PX = 40

interface CanvasProps {
  width: number
  height: number
}

function snapToGrid(val: number, gridCm: number): number {
  return Math.round(val / gridCm) * gridCm
}

function screenToWorld(sx: number, sy: number, offset: { x: number; y: number }, scale: number) {
  return {
    x: (sx - offset.x) / (CM_PX * scale),
    y: -((sy - offset.y) / (CM_PX * scale)),
  }
}

function worldToScreen(wx: number, wy: number, offset: { x: number; y: number }, scale: number) {
  return {
    x: wx * CM_PX * scale + offset.x,
    y: -wy * CM_PX * scale + offset.y,
  }
}

function getLineDash(style: LineStyle, isConstruction: boolean): number[] | undefined {
  if (isConstruction) return [4, 4]
  if (style === 'dashed') return [8, 5]
  if (style === 'dotted') return [2, 4]
  return undefined
}

const TOOL_PICKS: Partial<Record<ActiveTool, string[]>> = {
  'midpoint':         ['First point',           'Second point'],
  'intersection':     ['Line 1 – point A',       'Line 1 – point B',  'Line 2 – point C',  'Line 2 – point D'],
  'perp-foot':        ['The point P',             'Line start A',       'Line end B'],
  'parallel':         ['Ref line – point A',      'Ref line – point B', 'Through-point C'],
  'offset':           ['Line start A',            'Line end B'],
  'point-dist-angle': ['Base point'],
  // Geo constraint tools
  'lock-distance':    ['Reference point A',       'Constrained point B'],
  'lock-angle':       ['Direction start A',       'Direction end B (vertex)', 'Constrained point C'],
  'lock-horizontal':  ['Reference point A (Y)',   'Constrained point B'],
  'lock-vertical':    ['Reference point A (X)',   'Constrained point B'],
  'equal-length':     ['Ref segment start A',     'Ref segment end B',  'Anchor point D',    'Constrained point C'],
}

interface ContextMenu {
  x: number
  y: number
  pointId: string
}

export default function PatternCanvas({ width, height }: CanvasProps) {
  const {
    points, lines, constraints, geoConstraints, activeTool, activeLineStyle,
    selectedId, selectedLineId, showDimensions,
    setSelectedId, setSelectedLineId, addPoint, addLine, updatePoint, removePoint,
    setMeasurement, addGeoConstraint, removeGeoConstraint, error,
  } = usePatternStore()

  const stageRef = useRef<Konva.Stage>(null)
  const [scale, setScale]   = useState(1)
  const [offset, setOffset] = useState({ x: width / 2, y: height / 2 })
  const offsetRef = useRef({ x: width / 2, y: height / 2 })
  const scaleRef  = useRef(1)

  const [lineStart,     setLineStart]     = useState<string | null>(null)
  const [mouseScreen,   setMouseScreen]   = useState<{ x: number; y: number } | null>(null)
  const [hoveredId,     setHoveredId]     = useState<string | null>(null)
  const [snapId,        setSnapId]        = useState<string | null>(null)
  const [snapMidpoint,  setSnapMidpoint]  = useState<{ x: number; y: number } | null>(null)
  const [contextMenu,   setContextMenu]   = useState<ContextMenu | null>(null)

  // Pick state
  const [picks,           setPicks]           = useState<string[]>([])
  const [showOffsetInput, setShowOffsetInput] = useState(false)
  const [offsetDist,      setOffsetDist]      = useState('1')
  const [distAngle,       setDistAngle]       = useState<{ dist: string; angle: string } | null>(null)

  // Pan/drag state
  const isPanning = useRef(false)
  const panStart  = useRef({ mouseX: 0, mouseY: 0, offsetX: 0, offsetY: 0 })
  const panMoved  = useRef(false)
  const dragState = useRef<{ pointId: string; startX: number; startY: number; active: boolean } | null>(null)

  const syncOffset = (o: { x: number; y: number }) => { offsetRef.current = o; setOffset(o) }
  const syncScale  = (s: number)                    => { scaleRef.current  = s; setScale(s) }

  useEffect(() => { syncOffset({ x: width / 2, y: height / 2 }) }, [])

  useEffect(() => {
    setPicks([])
    setShowOffsetInput(false)
    setDistAngle(null)
    setLineStart(null)
  }, [activeTool])

  // Close context menu on outside click
  useEffect(() => {
    const handler = () => setContextMenu(null)
    window.addEventListener('click', handler)
    return () => window.removeEventListener('click', handler)
  }, [])

  useEffect(() => {
    const onUp = () => {
      isPanning.current = false
      if (dragState.current) {
        if (!dragState.current.active) setSelectedId(dragState.current.pointId)
        dragState.current = null
        setSnapId(null)
        setSnapMidpoint(null)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPicks([])
        setLineStart(null)
        setShowOffsetInput(false)
        setDistAngle(null)
        setContextMenu(null)
      }
    }
    window.addEventListener('mouseup', onUp)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mouseup', onUp)
      window.removeEventListener('keydown', onKey)
    }
  }, [setSelectedId])

  const handleWheel = useCallback((e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault()
    const pointer  = stageRef.current!.getPointerPosition()!
    const oldScale = scaleRef.current
    const factor   = e.evt.deltaY < 0 ? 1.08 : 1 / 1.08
    const newScale = Math.max(0.1, Math.min(10, oldScale * factor))
    const wx = (pointer.x - offsetRef.current.x) / (CM_PX * oldScale)
    const wy = (pointer.y - offsetRef.current.y) / (CM_PX * oldScale)
    syncOffset({ x: pointer.x - wx * CM_PX * newScale, y: pointer.y - wy * CM_PX * newScale })
    syncScale(newScale)
  }, [])

  const handleMouseDown = useCallback((e: Konva.KonvaEventObject<MouseEvent>) => {
    panMoved.current = false
    const isMiddle     = e.evt.button === 1
    const isSelectOnBg = activeTool === 'select' && e.target === stageRef.current
    if (isMiddle || isSelectOnBg) {
      isPanning.current = true
      panStart.current  = {
        mouseX: e.evt.clientX, mouseY: e.evt.clientY,
        offsetX: offsetRef.current.x, offsetY: offsetRef.current.y,
      }
      e.evt.preventDefault()
    }
  }, [activeTool])

  const handlePointMouseDown = useCallback((pointId: string, e: Konva.KonvaEventObject<MouseEvent>) => {
    panMoved.current = false
    if (activeTool !== 'select') return
    e.cancelBubble = true
    const pos = stageRef.current!.getPointerPosition()!
    dragState.current = { pointId, startX: pos.x, startY: pos.y, active: false }
  }, [activeTool])

  const handleMouseMove = useCallback((e: Konva.KonvaEventObject<MouseEvent>) => {
    const pos = stageRef.current!.getPointerPosition()!
    setMouseScreen(pos)

    if (isPanning.current) {
      const dx = e.evt.clientX - panStart.current.mouseX
      const dy = e.evt.clientY - panStart.current.mouseY
      if (Math.hypot(dx, dy) > 3) panMoved.current = true
      const newOffset = { x: panStart.current.offsetX + dx, y: panStart.current.offsetY + dy }
      offsetRef.current = newOffset
      setOffset(newOffset)
      return
    }

    if (dragState.current) {
      const { pointId, startX, startY } = dragState.current
      if (Math.hypot(pos.x - startX, pos.y - startY) > 4) {
        dragState.current.active = true
        panMoved.current = true
      }
      if (!dragState.current.active) return

      const world = screenToWorld(pos.x, pos.y, offsetRef.current, scaleRef.current)

      // Check for geo constraint — if one exists, project onto free DOF
      const gc = geoConstraints.find(c => c.pointId === pointId)
      if (gc) {
        const formulas = computeConstrainedFormulas(gc, world, points)
        if (formulas) {
          updatePoint(pointId, formulas)
          return
        }
      }

      // Normal free drag
      let finalX = world.x, finalY = world.y
      let snappedPt: string | null = null
      let snappedMid: { x: number; y: number } | null = null

      for (const [id, pt] of Object.entries(points)) {
        if (id === pointId) continue
        const ps = worldToScreen(pt.x, pt.y, offsetRef.current, scaleRef.current)
        if (Math.hypot(pos.x - ps.x, pos.y - ps.y) < 15) {
          finalX = pt.x; finalY = pt.y; snappedPt = id; break
        }
      }

      if (!snappedPt) {
        for (const line of lines) {
          const lf = points[line.fromId], lt = points[line.toId]
          if (!lf || !lt) continue
          const mx = (lf.x + lt.x) / 2, my = (lf.y + lt.y) / 2
          const ms = worldToScreen(mx, my, offsetRef.current, scaleRef.current)
          if (Math.hypot(pos.x - ms.x, pos.y - ms.y) < 15) {
            finalX = mx; finalY = my; snappedMid = { x: mx, y: my }; break
          }
        }
      }

      setSnapId(snappedPt)
      setSnapMidpoint(snappedMid)

      if (!snappedPt && !snappedMid) {
        const g = scaleRef.current > 1.5 ? 0.5 : scaleRef.current > 0.5 ? 1 : 2
        finalX = snapToGrid(world.x, g)
        finalY = snapToGrid(world.y, g)
      }

      updatePoint(pointId, {
        xFormula: String(+finalX.toFixed(3)),
        yFormula: String(+finalY.toFixed(3)),
      })
    }
  }, [points, lines, geoConstraints, updatePoint])

  const handleMouseUp = useCallback(() => {
    isPanning.current = false
    setSnapId(null)
    setSnapMidpoint(null)
  }, [])

  const completeTool = useCallback((
    tool: ActiveTool,
    pickIds: string[],
    extra?: { dist?: number; angle?: number }
  ) => {
    const n = (id: string) => points[id]?.name ?? ''
    const pt = (id: string) => points[id]
    const [nA, nB, nC, nD] = pickIds.map(n)

    switch (tool) {
      case 'midpoint': {
        addPoint({ name: nextPointName(), xFormula: `(${nA}.x + ${nB}.x) / 2`, yFormula: `(${nA}.y + ${nB}.y) / 2`, isConstruction: false })
        break
      }
      case 'intersection': {
        addPoint({
          name: nextPointName(),
          xFormula: `intX(${nA}.x, ${nA}.y, ${nB}.x, ${nB}.y, ${nC}.x, ${nC}.y, ${nD}.x, ${nD}.y)`,
          yFormula: `intY(${nA}.x, ${nA}.y, ${nB}.x, ${nB}.y, ${nC}.x, ${nC}.y, ${nD}.x, ${nD}.y)`,
          isConstruction: false,
        })
        break
      }
      case 'perp-foot': {
        addPoint({
          name: nextPointName(),
          xFormula: `perpX(${nA}.x, ${nA}.y, ${nB}.x, ${nB}.y, ${nC}.x, ${nC}.y)`,
          yFormula: `perpY(${nA}.x, ${nA}.y, ${nB}.x, ${nB}.y, ${nC}.x, ${nC}.y)`,
          isConstruction: false,
        })
        break
      }
      case 'parallel': {
        const newId = addPoint({
          name: nextPointName(),
          xFormula: `${nC}.x + (${nB}.x - ${nA}.x)`,
          yFormula: `${nC}.y + (${nB}.y - ${nA}.y)`,
          isConstruction: false,
        })
        addLine({ fromId: pickIds[2], toId: newId, isConstruction: false, lineStyle: activeLineStyle })
        break
      }
      case 'offset': {
        const d = extra?.dist ?? 1
        const perpX = (base: string) =>
          `${base}.x - ${d} * (${nB}.y - ${nA}.y) / dist2(${nA}.x, ${nA}.y, ${nB}.x, ${nB}.y)`
        const perpY = (base: string) =>
          `${base}.y + ${d} * (${nB}.x - ${nA}.x) / dist2(${nA}.x, ${nA}.y, ${nB}.x, ${nB}.y)`
        const id1 = addPoint({ name: nextPointName(), xFormula: perpX(nA), yFormula: perpY(nA), isConstruction: false })
        const id2 = addPoint({ name: nextPointName(), xFormula: perpX(nB), yFormula: perpY(nB), isConstruction: false })
        addLine({ fromId: id1, toId: id2, isConstruction: false, lineStyle: activeLineStyle })
        break
      }
      case 'point-dist-angle': {
        const d   = extra?.dist  ?? 1
        const ang = extra?.angle ?? 0
        addPoint({
          name: nextPointName(),
          xFormula: `${nA}.x + ${d} * cos(${ang} * pi / 180)`,
          yFormula: `${nA}.y + ${d} * sin(${ang} * pi / 180)`,
          isConstruction: false,
        })
        break
      }

      // ── Geometric constraints ──────────────────────────────────────────────

      case 'lock-distance': {
        // A = ref, B = constrained; fix |AB|, free angle
        const ptA = pt(pickIds[0]), ptB = pt(pickIds[1])
        if (!ptA || !ptB) break
        const dist  = Math.hypot(ptB.x - ptA.x, ptB.y - ptA.y)
        const angle = Math.atan2(ptB.y - ptA.y, ptB.x - ptA.x)
        const param = `c_dist_${nA}${nB}`
        setMeasurement(param, +dist.toFixed(4))
        updatePoint(pickIds[1], {
          xFormula: `${nA}.x + ${param} * cos(${angle.toFixed(6)})`,
          yFormula: `${nA}.y + ${param} * sin(${angle.toFixed(6)})`,
        })
        addGeoConstraint({ type: 'lock-distance', pointId: pickIds[1], refIds: [pickIds[0]], paramName: param })
        break
      }

      case 'lock-angle': {
        // A = direction start, B = vertex, C = constrained; fix angle, free length B→C
        const ptA = pt(pickIds[0]), ptB = pt(pickIds[1]), ptC = pt(pickIds[2])
        if (!ptA || !ptB || !ptC) break
        const angleAB = Math.atan2(ptB.y - ptA.y, ptB.x - ptA.x)
        const angleBC = Math.atan2(ptC.y - ptB.y, ptC.x - ptB.x)
        const offset  = angleBC - angleAB
        const lenBC   = Math.hypot(ptC.x - ptB.x, ptC.y - ptB.y)
        const param   = `c_angle_${nA}${nB}${nC}`
        setMeasurement(param, +offset.toFixed(6))
        updatePoint(pickIds[2], {
          xFormula: `${nB}.x + ${lenBC.toFixed(4)} * cos(atan2(${nB}.y-${nA}.y,${nB}.x-${nA}.x) + ${param})`,
          yFormula: `${nB}.y + ${lenBC.toFixed(4)} * sin(atan2(${nB}.y-${nA}.y,${nB}.x-${nA}.x) + ${param})`,
        })
        addGeoConstraint({ type: 'lock-angle', pointId: pickIds[2], refIds: [pickIds[0], pickIds[1]], paramName: param })
        break
      }

      case 'lock-horizontal': {
        // A = reference (provides Y), B = constrained; free X
        const ptA = pt(pickIds[0]), ptB = pt(pickIds[1])
        if (!ptA || !ptB) break
        updatePoint(pickIds[1], {
          xFormula: ptB.x.toFixed(4),
          yFormula: `${nA}.y`,
        })
        addGeoConstraint({ type: 'lock-horizontal', pointId: pickIds[1], refIds: [pickIds[0]] })
        break
      }

      case 'lock-vertical': {
        // A = reference (provides X), B = constrained; free Y
        const ptA = pt(pickIds[0]), ptB = pt(pickIds[1])
        if (!ptA || !ptB) break
        updatePoint(pickIds[1], {
          xFormula: `${nA}.x`,
          yFormula: ptB.y.toFixed(4),
        })
        addGeoConstraint({ type: 'lock-vertical', pointId: pickIds[1], refIds: [pickIds[0]] })
        break
      }

      case 'equal-length': {
        // A–B: reference segment, D: anchor, C: constrained; |DC| = |AB|, free angle
        const ptA = pt(pickIds[0]), ptB = pt(pickIds[1])
        const ptD = pt(pickIds[2]), ptC = pt(pickIds[3])
        if (!ptA || !ptB || !ptD || !ptC) break
        const angle = Math.atan2(ptC.y - ptD.y, ptC.x - ptD.x)
        updatePoint(pickIds[3], {
          xFormula: `${nD}.x + dist2(${nA}.x,${nA}.y,${nB}.x,${nB}.y) * cos(${angle.toFixed(6)})`,
          yFormula: `${nD}.y + dist2(${nA}.x,${nA}.y,${nB}.x,${nB}.y) * sin(${angle.toFixed(6)})`,
        })
        addGeoConstraint({ type: 'equal-length', pointId: pickIds[3], refIds: [pickIds[0], pickIds[1], pickIds[2]] })
        break
      }
    }
  }, [points, addPoint, addLine, activeLineStyle, setMeasurement, updatePoint, addGeoConstraint])

  const commitOffset = useCallback(() => {
    const d = parseFloat(offsetDist)
    if (!isFinite(d) || d === 0) return
    completeTool('offset', picks, { dist: d })
    setPicks([]); setShowOffsetInput(false)
  }, [picks, offsetDist, completeTool])

  const commitDistAngle = useCallback(() => {
    if (!distAngle) return
    const d   = parseFloat(distAngle.dist)
    const ang = parseFloat(distAngle.angle)
    if (!isFinite(d) || !isFinite(ang)) return
    completeTool('point-dist-angle', picks, { dist: d, angle: ang })
    setPicks([]); setDistAngle(null)
  }, [picks, distAngle, completeTool])

  // ── Stage click ──
  const handleStageClick = useCallback((e: Konva.KonvaEventObject<MouseEvent>) => {
    if (panMoved.current) return

    if (activeTool === 'select') {
      if (e.target === stageRef.current) { setSelectedId(null); setSelectedLineId(null) }
      return
    }

    if (activeTool === 'point') {
      const pos   = stageRef.current!.getPointerPosition()!
      const world = screenToWorld(pos.x, pos.y, offsetRef.current, scaleRef.current)

      let finalX = world.x, finalY = world.y
      for (const line of lines) {
        const lf = points[line.fromId], lt = points[line.toId]
        if (!lf || !lt) continue
        const mx = (lf.x + lt.x) / 2, my = (lf.y + lt.y) / 2
        const ms = worldToScreen(mx, my, offsetRef.current, scaleRef.current)
        if (Math.hypot(pos.x - ms.x, pos.y - ms.y) < 15) {
          finalX = mx; finalY = my; break
        }
      }

      if (finalX === world.x) {
        const g = scaleRef.current > 1.5 ? 0.5 : scaleRef.current > 0.5 ? 1 : 2
        finalX = snapToGrid(world.x, g)
        finalY = snapToGrid(world.y, g)
      }

      addPoint({
        name: nextPointName(),
        xFormula: String(+finalX.toFixed(2)),
        yFormula: String(+finalY.toFixed(2)),
        isConstruction: false,
      })
    }
  }, [activeTool, addPoint, setSelectedId, setSelectedLineId, lines, points])

  // ── Point click ──
  const handlePointClick = useCallback((pointId: string, e: Konva.KonvaEventObject<MouseEvent>) => {
    e.cancelBubble = true
    if (dragState.current?.active) return

    if (activeTool === 'line') {
      if (lineStart === null) {
        setLineStart(pointId)
      } else if (lineStart !== pointId) {
        addLine({ fromId: lineStart, toId: pointId, isConstruction: false, lineStyle: activeLineStyle })
        setLineStart(null)
      }
      return
    }

    const pickPrompts = TOOL_PICKS[activeTool]
    if (pickPrompts) {
      if (picks.includes(pointId)) return
      const newPicks = [...picks, pointId]
      if (newPicks.length >= pickPrompts.length) {
        if (activeTool === 'offset') {
          setPicks(newPicks); setShowOffsetInput(true)
        } else if (activeTool === 'point-dist-angle') {
          setPicks(newPicks); setDistAngle({ dist: '1', angle: '0' })
        } else {
          completeTool(activeTool, newPicks); setPicks([])
        }
      } else {
        setPicks(newPicks)
      }
    }
  }, [activeTool, picks, lineStart, addLine, activeLineStyle, completeTool])

  // ── Right-click context menu ──
  const handlePointContextMenu = useCallback((pointId: string, e: Konva.KonvaEventObject<MouseEvent>) => {
    e.evt.preventDefault()
    e.cancelBubble = true
    const pos = stageRef.current!.getPointerPosition()!
    setContextMenu({ x: pos.x, y: pos.y, pointId })
  }, [])

  // ── Grid ──
  const gridCm = scale > 1.5 ? 1 : scale > 0.5 ? 2 : 5
  const gridLines: React.ReactElement[] = []
  const wLeft   = (0 - offset.x) / (CM_PX * scale)
  const wRight  = (width - offset.x) / (CM_PX * scale)
  const wBottom = (offset.y - height) / (CM_PX * scale)
  const wTop    = offset.y / (CM_PX * scale)

  for (let gx = Math.floor(wLeft / gridCm) * gridCm; gx <= wRight; gx += gridCm) {
    const sx = gx * CM_PX * scale + offset.x
    gridLines.push(<Line key={`x${gx}`} points={[sx, 0, sx, height]}
      stroke={gx === 0 ? '#374151' : '#111827'} strokeWidth={gx === 0 ? 1 : 0.5} listening={false} />)
  }
  for (let gy = Math.floor(wBottom / gridCm) * gridCm; gy <= wTop; gy += gridCm) {
    const sy = -gy * CM_PX * scale + offset.y
    gridLines.push(<Line key={`y${gy}`} points={[0, sy, width, sy]}
      stroke={gy === 0 ? '#374151' : '#111827'} strokeWidth={gy === 0 ? 1 : 0.5} listening={false} />)
  }

  // ── Preview line ──
  const previewLine = (() => {
    if (activeTool !== 'line' || lineStart === null || !mouseScreen) return null
    const pt = points[lineStart]
    if (!pt) return null
    const { x: sx, y: sy } = worldToScreen(pt.x, pt.y, offset, scale)
    return <Line points={[sx, sy, mouseScreen.x, mouseScreen.y]}
      stroke="#3B82F6" strokeWidth={1} dash={[4, 4]} listening={false} />
  })()

  // ── Status bar text ──
  const pickPrompts   = TOOL_PICKS[activeTool]
  const pickPrompt    = pickPrompts && picks.length < pickPrompts.length
    ? `${pickPrompts[picks.length]} (${picks.length + 1}/${pickPrompts.length})`
    : null
  const statusExtra =
    activeTool === 'line' && lineStart   ? ' · click second point to finish'
    : activeTool === 'line' && !lineStart ? ' · click a point to start line'
    : pickPrompt                          ? ` · ${pickPrompt}`
    : snapMidpoint                        ? ' · snapping to midpoint'
    : snapId                              ? ' · snapping to point'
    : ''

  const cursor = dragState.current?.active ? 'grabbing'
    : activeTool === 'select' ? 'default' : 'crosshair'

  const tooltipPt     = hoveredId && !dragState.current ? points[hoveredId] : null
  const tooltipScreen = tooltipPt ? worldToScreen(tooltipPt.x, tooltipPt.y, offset, scale) : null

  const constrainedPointIds = new Set(geoConstraints.map(gc => gc.pointId))

  const GEO_TOOLS = new Set(['lock-distance', 'lock-angle', 'lock-horizontal', 'lock-vertical', 'equal-length'])
  const isPickTool = TOOL_PICKS[activeTool] != null
  const allPickPrompts = TOOL_PICKS[activeTool]

  return (
    <div style={{ cursor, position: 'relative', userSelect: 'none' }}>

      {/* Error banner */}
      {error && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-red-900/90 text-red-200 text-xs px-3 py-1.5 rounded z-10 max-w-md text-center pointer-events-none">
          {error}
        </div>
      )}

      {/* Pick wizard banner — shown for any pick-based tool */}
      {isPickTool && allPickPrompts && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-10 pointer-events-none
          bg-gray-900/95 border border-gray-700 rounded-lg shadow-xl px-3 py-2 flex items-center gap-2 max-w-lg">
          {GEO_TOOLS.has(activeTool) && (
            <span className="text-amber-400 text-sm flex-shrink-0">⬡</span>
          )}
          <div className="flex items-center gap-1.5 flex-wrap">
            {allPickPrompts.map((prompt, i) => {
              const done = i < picks.length
              const active = i === picks.length
              return (
                <span key={i} className="flex items-center gap-1">
                  {i > 0 && <span className="text-gray-700 text-[10px]">→</span>}
                  <span className={`text-xs px-2 py-0.5 rounded font-medium border ${
                    done   ? 'bg-green-900/60 border-green-700 text-green-400 line-through opacity-60'
                    : active ? 'bg-amber-900/60 border-amber-600 text-amber-300'
                    : 'bg-gray-800/60 border-gray-700 text-gray-500'
                  }`}>
                    {done ? (points[picks[i]]?.name ?? '✓') : prompt}
                  </span>
                </span>
              )
            })}
          </div>
          {picks.length > 0 && (
            <button
              className="pointer-events-auto ml-1 text-gray-600 hover:text-gray-400 text-xs flex-shrink-0"
              onClick={() => setPicks([])}
              title="Cancel picks (Escape)"
            >
              ✕
            </button>
          )}
        </div>
      )}

      {/* Hover tooltip */}
      {tooltipPt && tooltipScreen && (
        <div
          className="absolute z-20 pointer-events-none bg-gray-900 border border-gray-700 rounded-lg shadow-xl p-2.5 text-xs min-w-[140px]"
          style={{ left: tooltipScreen.x + 14, top: Math.max(8, tooltipScreen.y - 8) }}
        >
          <div className="font-semibold text-blue-300 mb-1.5">{tooltipPt.name}</div>
          <div className="space-y-0.5 text-gray-400">
            <div>x = <span className="text-gray-200 font-mono">{tooltipPt.x.toFixed(2)}</span></div>
            <div>y = <span className="text-gray-200 font-mono">{tooltipPt.y.toFixed(2)}</span></div>
          </div>
          {(tooltipPt.xFormula !== String(+tooltipPt.x.toFixed(3)) ||
            tooltipPt.yFormula !== String(+tooltipPt.y.toFixed(3))) && (
            <div className="mt-1.5 pt-1.5 border-t border-gray-800 font-mono text-[10px] text-gray-500 space-y-0.5">
              <div>x: {tooltipPt.xFormula}</div>
              <div>y: {tooltipPt.yFormula}</div>
            </div>
          )}
          {tooltipPt.isConstruction && <div className="mt-1 text-[10px] text-amber-600">construction</div>}
          {constrainedPointIds.has(tooltipPt.id) && (
            <div className="mt-1 text-[10px] text-amber-400">constrained · right-click to remove</div>
          )}
        </div>
      )}

      {/* Offset input overlay */}
      {showOffsetInput && (
        <div className="absolute bottom-10 left-4 bg-gray-900 border border-gray-700 rounded-lg p-3 shadow-xl z-20 text-xs">
          <div className="text-gray-400 mb-2 font-medium">Offset distance (cm)</div>
          <input autoFocus
            className="w-28 bg-gray-800 text-white rounded px-2 py-1 font-mono text-xs"
            value={offsetDist} onChange={e => setOffsetDist(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') commitOffset()
              if (e.key === 'Escape') { setShowOffsetInput(false); setPicks([]) }
            }} />
          <div className="flex gap-1 mt-2">
            <button onClick={commitOffset} className="px-3 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium">OK</button>
            <button onClick={() => { setShowOffsetInput(false); setPicks([]) }} className="px-3 py-1 rounded bg-gray-700 text-gray-300 text-xs">Cancel</button>
          </div>
        </div>
      )}

      {/* Dist+Angle overlay */}
      {distAngle && (
        <div className="absolute bottom-10 left-4 bg-gray-900 border border-gray-700 rounded-lg p-3 shadow-xl z-20 text-xs">
          <div className="text-gray-400 mb-2 font-medium">Point at distance + angle</div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="text-gray-500 w-14">Dist (cm)</span>
              <input autoFocus className="w-20 bg-gray-800 text-white rounded px-2 py-1 font-mono text-xs"
                value={distAngle.dist} onChange={e => setDistAngle(p => p ? { ...p, dist: e.target.value } : p)}
                onKeyDown={e => { if (e.key === 'Enter') commitDistAngle(); if (e.key === 'Escape') { setDistAngle(null); setPicks([]) } }} />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-gray-500 w-14">Angle (°)</span>
              <input className="w-20 bg-gray-800 text-white rounded px-2 py-1 font-mono text-xs"
                value={distAngle.angle} onChange={e => setDistAngle(p => p ? { ...p, angle: e.target.value } : p)}
                onKeyDown={e => { if (e.key === 'Enter') commitDistAngle(); if (e.key === 'Escape') { setDistAngle(null); setPicks([]) } }} />
            </div>
          </div>
          <div className="flex gap-1 mt-2">
            <button onClick={commitDistAngle} className="px-3 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium">OK</button>
            <button onClick={() => { setDistAngle(null); setPicks([]) }} className="px-3 py-1 rounded bg-gray-700 text-gray-300 text-xs">Cancel</button>
          </div>
        </div>
      )}

      {/* Right-click context menu */}
      {contextMenu && (
        <div
          className="absolute z-30 bg-gray-900 border border-gray-700 rounded-lg shadow-2xl py-1 text-xs min-w-[160px]"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={e => e.stopPropagation()}
        >
          {(() => {
            const gc = geoConstraints.find(c => c.pointId === contextMenu.pointId)
            const pt = points[contextMenu.pointId]
            return (
              <>
                {gc && (
                  <button
                    className="w-full text-left px-3 py-2 text-amber-400 hover:bg-gray-800 transition-colors"
                    onClick={() => { removeGeoConstraint(gc.id); setContextMenu(null) }}
                  >
                    Remove constraint
                  </button>
                )}
                {pt && (
                  <button
                    className="w-full text-left px-3 py-2 text-gray-300 hover:bg-gray-800 transition-colors"
                    onClick={() => {
                      updatePoint(contextMenu.pointId, {
                        xFormula: String(+pt.x.toFixed(4)),
                        yFormula: String(+pt.y.toFixed(4)),
                      })
                      setContextMenu(null)
                    }}
                  >
                    Bake to literals
                  </button>
                )}
                <div className="border-t border-gray-800 mt-1 pt-1">
                  <button
                    className="w-full text-left px-3 py-2 text-red-400 hover:bg-gray-800 transition-colors"
                    onClick={() => { removePoint(contextMenu.pointId); setContextMenu(null) }}
                  >
                    Delete point
                  </button>
                </div>
              </>
            )
          })()}
        </div>
      )}

      <Stage ref={stageRef} width={width} height={height}
        onWheel={handleWheel} onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove} onMouseUp={handleMouseUp}
        onClick={handleStageClick}>

        {/* Grid */}
        <Layer listening={false}>
          {gridLines}
          <Circle x={offset.x} y={offset.y} radius={3} fill="#4B5563" listening={false} />
        </Layer>

        {/* Geometry */}
        <Layer>

          {/* ── Lines ── */}
          {lines.map(line => {
            const from = points[line.fromId], to = points[line.toId]
            if (!from || !to) return null
            const fs = worldToScreen(from.x, from.y, offset, scale)
            const ts = worldToScreen(to.x,   to.y,   offset, scale)
            const isSelLine = selectedLineId === line.id

            return (
              <Line key={line.id}
                points={[fs.x, fs.y, ts.x, ts.y]}
                stroke={isSelLine ? '#60A5FA' : line.isConstruction ? '#4B5563' : '#D1D5DB'}
                strokeWidth={isSelLine ? 2.5 : line.isConstruction ? 1 : 1.5}
                dash={getLineDash(line.lineStyle, line.isConstruction)}
                hitStrokeWidth={10}
                listening={activeTool === 'select'}
                onClick={e => {
                  e.cancelBubble = true
                  if (activeTool === 'select') setSelectedLineId(line.id)
                }}
              />
            )
          })}

          {previewLine}

          {/* ── Dimension labels ── */}
          {showDimensions && lines.map(line => {
            const from = points[line.fromId], to = points[line.toId]
            if (!from || !to || line.isConstruction) return null
            const len = Math.hypot(to.x - from.x, to.y - from.y)
            const mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2
            const ms = worldToScreen(mx, my, offset, scale)
            const dx = (to.x - from.x), dy = (to.y - from.y), norm = Math.hypot(dx, dy)
            const px = norm > 0 ? -dy / norm * 12 : 0
            const py = norm > 0 ?  dx / norm * 12 : 0
            return (
              <Text key={`dim-${line.id}`}
                x={ms.x + px - 14} y={ms.y + py - 6}
                text={`${len.toFixed(1)}`}
                fontSize={9} fill="#60A5FA" fontFamily="monospace" listening={false}
              />
            )
          })}

          {/* ── Constraint annotations ── */}
          {constraints.map(c => {
            if (c.lineId && c.type === 'label' && c.text) {
              const line = lines.find(l => l.id === c.lineId)
              if (!line) return null
              const from = points[line.fromId], to = points[line.toId]
              if (!from || !to) return null
              const ms = worldToScreen((from.x + to.x) / 2, (from.y + to.y) / 2, offset, scale)
              return (
                <Text key={c.id} x={ms.x - 20} y={ms.y + 10}
                  text={c.text} fontSize={10} fill="#FCD34D"
                  fontFamily="sans-serif" fontStyle="bold" listening={false}
                />
              )
            }

            if (c.pointId && c.type === 'label' && c.text) {
              const pt = points[c.pointId]
              if (!pt) return null
              const ps = worldToScreen(pt.x, pt.y, offset, scale)
              return (
                <Text key={c.id} x={ps.x + 8} y={ps.y + 4}
                  text={c.text} fontSize={10} fill="#FCD34D"
                  fontFamily="sans-serif" fontStyle="bold" listening={false}
                />
              )
            }

            if (c.lineId && c.type === 'grain-line') {
              const line = lines.find(l => l.id === c.lineId)
              if (!line) return null
              const from = points[line.fromId], to = points[line.toId]
              if (!from || !to) return null
              const fs = worldToScreen(from.x, from.y, offset, scale)
              const ts = worldToScreen(to.x, to.y, offset, scale)
              return (
                <Arrow key={c.id}
                  points={[fs.x, fs.y, ts.x, ts.y]}
                  stroke="#A78BFA" fill="#A78BFA"
                  strokeWidth={1.5} pointerLength={8} pointerWidth={6}
                  pointerAtBeginning pointerAtEnding listening={false}
                />
              )
            }

            if (c.lineId && c.type === 'seam-allowance' && c.value != null) {
              const line = lines.find(l => l.id === c.lineId)
              if (!line) return null
              const from = points[line.fromId], to = points[line.toId]
              if (!from || !to) return null
              const dx = to.x - from.x, dy = to.y - from.y
              const norm = Math.hypot(dx, dy)
              if (norm < 1e-10) return null
              const d = c.value
              const px = -dy / norm * d, py = dx / norm * d
              const fs = worldToScreen(from.x + px, from.y + py, offset, scale)
              const ts = worldToScreen(to.x + px, to.y + py, offset, scale)
              const ms = worldToScreen((from.x + to.x) / 2 + px, (from.y + to.y) / 2 + py, offset, scale)
              return (
                <Group key={c.id} listening={false}>
                  <Line points={[fs.x, fs.y, ts.x, ts.y]}
                    stroke="#6B7280" strokeWidth={1} dash={[3, 3]} />
                  <Text x={ms.x - 10} y={ms.y - 14}
                    text={`${d}cm SA`} fontSize={8} fill="#6B7280" fontFamily="monospace" />
                </Group>
              )
            }

            if (c.lineId && c.type === 'dimension') {
              const line = lines.find(l => l.id === c.lineId)
              if (!line) return null
              const from = points[line.fromId], to = points[line.toId]
              if (!from || !to) return null
              const len = Math.hypot(to.x - from.x, to.y - from.y)
              const mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2
              const ms = worldToScreen(mx, my, offset, scale)
              const dx = to.x - from.x, dy = to.y - from.y, n = Math.hypot(dx, dy)
              const perpx = n > 0 ? -dy / n * 16 : 0
              const perpy = n > 0 ?  dx / n * 16 : 0
              return (
                <Text key={c.id} x={ms.x + perpx - 14} y={ms.y + perpy - 6}
                  text={`${len.toFixed(2)}`} fontSize={9} fill="#34D399"
                  fontFamily="monospace" listening={false}
                />
              )
            }

            return null
          })}

          {/* ── Snap-to-midpoint indicator ── */}
          {snapMidpoint && (() => {
            const ms = worldToScreen(snapMidpoint.x, snapMidpoint.y, offset, scale)
            return (
              <RegularPolygon key="snap-mid"
                x={ms.x} y={ms.y} sides={4} radius={6}
                fill="#10B981" stroke="#6EE7B7" strokeWidth={1}
                rotation={45} listening={false}
              />
            )
          })()}

          {/* ── Points ── */}
          {Object.values(points).map(pt => {
            const { x: sx, y: sy } = worldToScreen(pt.x, pt.y, offset, scale)
            const isSelected    = selectedId  === pt.id
            const isLineFrom    = lineStart   === pt.id
            const isSnapTarget  = snapId      === pt.id
            const isPicked      = picks.includes(pt.id)
            const isDragging    = dragState.current?.pointId === pt.id && dragState.current.active
            const isConstrained = constrainedPointIds.has(pt.id)

            const fill = isSnapTarget ? '#10B981'
              : isPicked    ? '#F59E0B'
              : isLineFrom  ? '#F59E0B'
              : isSelected  ? '#3B82F6'
              : isDragging  ? '#60A5FA'
              : pt.isConstruction ? '#6B7280'
              : '#FFFFFF'

            return (
              <Group key={pt.id} x={sx} y={sy}
                onMouseDown={e => handlePointMouseDown(pt.id, e)}
                onClick={e => handlePointClick(pt.id, e)}
                onContextMenu={e => handlePointContextMenu(pt.id, e)}
                onMouseEnter={() => setHoveredId(pt.id)}
                onMouseLeave={() => setHoveredId(null)}
              >
                <Circle radius={12} fill="rgba(0,0,0,0.001)" />
                {/* Constraint lock indicator */}
                {isConstrained && (
                  <Rect
                    x={-5} y={-5} width={10} height={10}
                    fill="none" stroke="#F59E0B" strokeWidth={1.5}
                    rotation={45} listening={false}
                  />
                )}
                <Circle
                  radius={isSelected || isSnapTarget || isPicked ? 6 : 4}
                  fill={fill}
                  stroke={isSelected ? '#93C5FD' : isSnapTarget ? '#6EE7B7' : isPicked ? '#FCD34D' : isConstrained ? '#F59E0B' : '#6B7280'}
                  strokeWidth={1}
                />
                <Text text={pt.name} x={8} y={-12}
                  fontSize={11} fill={isSelected ? '#93C5FD' : isPicked ? '#FCD34D' : '#9CA3AF'}
                  fontFamily="monospace" listening={false}
                />
              </Group>
            )
          })}

        </Layer>
      </Stage>

      {/* Status bar */}
      <div className="absolute bottom-2 right-3 text-xs text-gray-600 font-mono select-none pointer-events-none">
        {scale.toFixed(2)}x · {gridCm}cm grid{statusExtra}
      </div>
    </div>
  )
}
