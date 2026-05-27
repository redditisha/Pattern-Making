import { GeoConstraint, PatternPoint } from './store'

/**
 * Given a geo constraint and the current drag world position,
 * return the updated { xFormula, yFormula } for the constrained point.
 * The free DOF is updated as a raw number; the locked DOF stays as a formula.
 */
export function computeConstrainedFormulas(
  gc: GeoConstraint,
  world: { x: number; y: number },
  points: Record<string, PatternPoint>,
): { xFormula: string; yFormula: string } | null {
  const n = (id: string) => points[id]?.name ?? ''
  const p = (id: string) => points[id]

  switch (gc.type) {
    case 'lock-distance': {
      // refIds[0] = A (anchor), pointId = B (constrained at fixed dist)
      const A = p(gc.refIds[0])
      if (!A || !gc.paramName) return null
      const newAngle = Math.atan2(world.y - A.y, world.x - A.x)
      const nA = n(gc.refIds[0])
      return {
        xFormula: `${nA}.x + ${gc.paramName} * cos(${newAngle.toFixed(6)})`,
        yFormula: `${nA}.y + ${gc.paramName} * sin(${newAngle.toFixed(6)})`,
      }
    }

    case 'lock-angle': {
      // refIds[0] = A, refIds[1] = B (vertex), pointId = C
      // Angle of A→B direction + c_angle is locked; length B→C is free
      const B = p(gc.refIds[1])
      if (!B || !gc.paramName) return null
      const nA = n(gc.refIds[0])
      const nB = n(gc.refIds[1])
      const newLen = Math.hypot(world.x - B.x, world.y - B.y)
      return {
        xFormula: `${nB}.x + ${newLen.toFixed(4)} * cos(atan2(${nB}.y-${nA}.y,${nB}.x-${nA}.x) + ${gc.paramName})`,
        yFormula: `${nB}.y + ${newLen.toFixed(4)} * sin(atan2(${nB}.y-${nA}.y,${nB}.x-${nA}.x) + ${gc.paramName})`,
      }
    }

    case 'lock-horizontal': {
      // refIds[0] = A (provides fixed Y), pointId = B; X is free
      const nA = n(gc.refIds[0])
      return {
        xFormula: world.x.toFixed(4),
        yFormula: `${nA}.y`,
      }
    }

    case 'lock-vertical': {
      // refIds[0] = A (provides fixed X), pointId = B; Y is free
      const nA = n(gc.refIds[0])
      return {
        xFormula: `${nA}.x`,
        yFormula: world.y.toFixed(4),
      }
    }

    case 'equal-length': {
      // refIds[0]=A, refIds[1]=B (reference segment A–B), refIds[2]=D (anchor)
      // pointId = C; angle from D is free
      const D = p(gc.refIds[2])
      if (!D) return null
      const nA = n(gc.refIds[0])
      const nB = n(gc.refIds[1])
      const nD = n(gc.refIds[2])
      const newAngle = Math.atan2(world.y - D.y, world.x - D.x)
      return {
        xFormula: `${nD}.x + dist2(${nA}.x,${nA}.y,${nB}.x,${nB}.y) * cos(${newAngle.toFixed(6)})`,
        yFormula: `${nD}.y + dist2(${nA}.x,${nA}.y,${nB}.x,${nB}.y) * sin(${newAngle.toFixed(6)})`,
      }
    }

    default:
      return null
  }
}
