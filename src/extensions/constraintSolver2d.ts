import type {
  ConstraintSolveInput,
  ConstraintSolveResult,
  IConstraintSolverPlugin,
  Sketch2DSystem,
  SketchConstraint2D,
  SketchDofStatus,
} from './contracts';

interface MutablePoint {
  id: string;
  x: number;
  y: number;
  fixed: boolean;
}

/**
 * Odhadne počet zbývajících stupňů volnosti (DOF) 2D skici.
 * Každý volný bod má 2 DOF; vazby odebírají 2 DOF (coincident) nebo 1 DOF (distance/parallel/perpendicular).
 */
export function evaluateSketchDof(system: Sketch2DSystem): {
  dofRemaining: number;
  dofStatus: SketchDofStatus;
} {
  const freePoints = system.points.filter((p) => !p.fixed).length;
  let removed = 0;
  for (const c of system.constraints) {
    removed += c.kind === 'coincident' ? 2 : 1;
  }
  const dofRemaining = freePoints * 2 - removed;
  const dofStatus: SketchDofStatus =
    dofRemaining > 0
      ? 'under_constrained'
      : dofRemaining < 0
        ? 'over_constrained'
        : 'fully_constrained';
  return { dofRemaining, dofStatus };
}

/**
 * Iterativní 2D řešič geometrických vazeb.
 * Podporované vazby:
 * - `coincident`: shoda dvou bodů (nulová vzdálenost)
 * - `distance`: vzdálenost mezi dvěma body (např. délka úsečky)
 * - `parallel`: rovnoběžnost dvou úseček (nulový 2D vektorový součin směrů)
 * - `perpendicular`: kolmost dvou úseček (nulový 2D skalární součin směrů)
 */
export function solveSketch2D(
  system: Sketch2DSystem,
  maxIterations = 120,
  tolerance = 1e-5,
): ConstraintSolveResult {
  const points = new Map<string, MutablePoint>();
  for (const pt of system.points) {
    points.set(pt.id, {
      id: pt.id,
      x: pt.x,
      y: pt.y,
      fixed: pt.fixed === true,
    });
  }

  const lines = new Map(system.lines.map((line) => [line.id, line]));
  const diagnostics: string[] = [];

  const applyCoincident = (c: Extract<SketchConstraint2D, { kind: 'coincident' }>): number => {
    const a = points.get(c.p1);
    const b = points.get(c.p2);
    if (!a || !b) {
      diagnostics.push(`Vazba "${c.id}": chybějící bod (${c.p1} / ${c.p2}).`);
      return 0;
    }
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-9) return 0;

    if (a.fixed && b.fixed) {
      return dist;
    }
    if (a.fixed) {
      b.x = a.x;
      b.y = a.y;
    } else if (b.fixed) {
      a.x = b.x;
      a.y = b.y;
    } else {
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      a.x = mx;
      a.y = my;
      b.x = mx;
      b.y = my;
    }
    return dist;
  };

  const applyDistance = (c: Extract<SketchConstraint2D, { kind: 'distance' }>): number => {
    const a = points.get(c.p1);
    const b = points.get(c.p2);
    if (!a || !b) {
      diagnostics.push(`Vazba "${c.id}": chybějící bod (${c.p1} / ${c.p2}).`);
      return 0;
    }

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const err = dist - c.targetDistance;
    if (Math.abs(err) < 1e-9) {
      return 0;
    }

    const ux = dist > 1e-9 ? dx / dist : 1;
    const uy = dist > 1e-9 ? dy / dist : 0;

    const wA = a.fixed ? 0 : 1;
    const wB = b.fixed ? 0 : 1;
    const wSum = wA + wB;
    if (wSum === 0) {
      return Math.abs(err);
    }

    const step = err * 0.7;
    if (!a.fixed) {
      a.x += (wA / wSum) * step * ux;
      a.y += (wA / wSum) * step * uy;
    }
    if (!b.fixed) {
      b.x -= (wB / wSum) * step * ux;
      b.y -= (wB / wSum) * step * uy;
    }
    return Math.abs(err);
  };

  const applyAngleTarget = (
    c: Extract<SketchConstraint2D, { kind: 'parallel' | 'perpendicular' }>,
    mode: 'parallel' | 'perpendicular',
  ): number => {
    const la = lines.get(c.lineA);
    const lb = lines.get(c.lineB);
    if (!la || !lb) {
      diagnostics.push(`Vazba "${c.id}": chybějící úsečka (${c.lineA} / ${c.lineB}).`);
      return 0;
    }

    const a1 = points.get(la.p1);
    const a2 = points.get(la.p2);
    const b1 = points.get(lb.p1);
    const b2 = points.get(lb.p2);
    if (!a1 || !a2 || !b1 || !b2) {
      return 0;
    }

    const vax = a2.x - a1.x;
    const vay = a2.y - a1.y;
    const lenA = Math.hypot(vax, vay);
    const vbx = b2.x - b1.x;
    const vby = b2.y - b1.y;
    const lenB = Math.hypot(vbx, vby);

    if (lenA < 1e-9 || lenB < 1e-9) {
      return 0;
    }

    const uax = vax / lenA;
    const uay = vay / lenA;
    const ubx = vbx / lenB;
    const uby = vby / lenB;

    const cross = uax * uby - uay * ubx;
    const dot = uax * ubx + uay * uby;
    const errMag = mode === 'parallel' ? Math.abs(cross) : Math.abs(dot);
    if (errMag < 1e-9) {
      return 0;
    }

    // Cílový směrový vektor pro druhou úsečku
    const refDirA =
      mode === 'parallel'
        ? dot >= 0
          ? [uax, uay]
          : [-uax, -uay]
        : cross >= 0
          ? [-uay, uax]
          : [uay, -uax];

    const refDirB =
      mode === 'parallel'
        ? dot >= 0
          ? [ubx, uby]
          : [-ubx, -uby]
        : cross <= 0
          ? [-uby, ubx]
          : [uby, -ubx];

    const rotateTowards = (
      pivot: MutablePoint,
      moving: MutablePoint,
      curX: number,
      curY: number,
      targetX: number,
      targetY: number,
      len: number,
      signDir: 1 | -1,
    ) => {
      const targetAngle = Math.atan2(targetY, targetX);
      const currentAngle = Math.atan2(curY, curX);
      let delta = targetAngle - currentAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      const nextAngle = currentAngle + delta * 0.6;
      moving.x = pivot.x + signDir * Math.cos(nextAngle) * len;
      moving.y = pivot.y + signDir * Math.sin(nextAngle) * len;
    };

    if (!b2.fixed) {
      rotateTowards(b1, b2, ubx, uby, refDirA[0]!, refDirA[1]!, lenB, 1);
    } else if (!b1.fixed) {
      rotateTowards(b2, b1, ubx, uby, refDirA[0]!, refDirA[1]!, lenB, -1);
    } else if (!a2.fixed) {
      rotateTowards(a1, a2, uax, uay, refDirB[0]!, refDirB[1]!, lenA, 1);
    } else if (!a1.fixed) {
      rotateTowards(a2, a1, uax, uay, refDirB[0]!, refDirB[1]!, lenA, -1);
    }

    return errMag;
  };

  let residualError = Infinity;
  let iterations = 0;

  for (let iter = 1; iter <= maxIterations; iter += 1) {
    iterations = iter;
    let maxErr = 0;
    for (const c of system.constraints) {
      let e = 0;
      if (c.kind === 'distance') e = applyDistance(c);
      else if (c.kind === 'coincident') e = applyCoincident(c);
      else if (c.kind === 'parallel') e = applyAngleTarget(c, 'parallel');
      else e = applyAngleTarget(c, 'perpendicular');
      if (e > maxErr) maxErr = e;
    }
    residualError = maxErr;
    if (residualError <= tolerance) {
      break;
    }
  }

  const solvedPoints: Record<string, readonly [number, number]> = {};
  for (const [id, pt] of points.entries()) {
    solvedPoints[id] = [Math.round(pt.x * 1e4) / 1e4, Math.round(pt.y * 1e4) / 1e4];
  }

  const { dofRemaining, dofStatus } = evaluateSketchDof(system);
  const converged = residualError <= tolerance;
  diagnostics.unshift(
    converged
      ? `Řešič konvergoval po ${iterations} iteracích (chyba ${residualError.toExponential(2)}).`
      : `Řešič nedosáhl tolerance ${tolerance} po ${iterations} iteracích (chyba ${residualError.toExponential(2)}).`,
  );

  return {
    converged,
    iterations,
    residualError,
    updatedParameters: {},
    solvedPoints,
    dofRemaining,
    dofStatus,
    diagnostics,
  };
}

export const simple2DConstraintSolverPlugin: IConstraintSolverPlugin = {
  id: 'solver-2d-basic',
  name: '2D Constraint Solver (coincident + distance + parallel + perpendicular)',
  version: '1.1.0',
  kind: 'constraint-solver',
  implemented: true,
  async solve(input: ConstraintSolveInput): Promise<ConstraintSolveResult> {
    const payload = input.constraintPayload as Sketch2DSystem | undefined;
    if (!payload || !Array.isArray(payload.points) || !Array.isArray(payload.constraints)) {
      return {
        converged: false,
        iterations: 0,
        residualError: Infinity,
        updatedParameters: input.parameterValues,
        diagnostics: ['Neplatný vstupní payload 2D skici.'],
      };
    }
    return solveSketch2D(payload);
  },
};
