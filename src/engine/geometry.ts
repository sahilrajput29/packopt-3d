import { ContainerSpec, ItemInstance, Placement } from './types';

export const EPS = 1e-5;
export const MIN_SUPPORT_RATIO = 0.75;

export interface Dimensions3D {
  dx: number;
  dy: number;
  dz: number;
}

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

/**
 * Generates deduplicated axis-aligned orientations respecting rotation flags.
 * Coordinate convention: X = length, Y = height (vertical), Z = width.
 */
export function getValidOrientations(item: ItemInstance): Dimensions3D[] {
  const { length: l, width: w, height: h, allowRotation, keepUpright } = item;

  let candidates: Dimensions3D[];
  if (!allowRotation) {
    candidates = [{ dx: l, dy: h, dz: w }];
  } else if (keepUpright) {
    candidates = [
      { dx: l, dy: h, dz: w },
      { dx: w, dy: h, dz: l },
    ];
  } else {
    candidates = [
      { dx: l, dy: h, dz: w },
      { dx: w, dy: h, dz: l },
      { dx: l, dy: w, dz: h },
      { dx: h, dy: w, dz: l },
      { dx: w, dy: l, dz: h },
      { dx: h, dy: l, dz: w },
    ];
  }

  const seen = new Set<string>();
  const unique: Dimensions3D[] = [];
  for (const c of candidates) {
    const key = `${c.dx}|${c.dy}|${c.dz}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(c);
    }
  }
  return unique;
}

export function boxesOverlap3D(
  a: { x: number; y: number; z: number; dx: number; dy: number; dz: number },
  b: { x: number; y: number; z: number; dx: number; dy: number; dz: number }
): boolean {
  return (
    a.x < b.x + b.dx - EPS &&
    a.x + a.dx > b.x + EPS &&
    a.y < b.y + b.dy - EPS &&
    a.y + a.dy > b.y + EPS &&
    a.z < b.z + b.dz - EPS &&
    a.z + a.dz > b.z + EPS
  );
}

export function isInsideContainer(
  box: { x: number; y: number; z: number; dx: number; dy: number; dz: number },
  container: ContainerSpec
): boolean {
  return (
    box.x >= -EPS &&
    box.y >= -EPS &&
    box.z >= -EPS &&
    box.x + box.dx <= container.length + EPS &&
    box.y + box.dy <= container.height + EPS &&
    box.z + box.dz <= container.width + EPS
  );
}

export function overlapAreaXZ(
  ax: number,
  az: number,
  adx: number,
  adz: number,
  bx: number,
  bz: number,
  bdx: number,
  bdz: number
): number {
  const ox = Math.max(0, Math.min(ax + adx, bx + bdx) - Math.max(ax, bx));
  const oz = Math.max(0, Math.min(az + adz, bz + bdz) - Math.max(az, bz));
  return ox * oz;
}

export interface SupportEvaluation {
  supported: boolean;
  supportRatio: number;
  supportingBoxes: Placement[];
}

export function evaluateSupport(
  box: { x: number; y: number; z: number; dx: number; dy: number; dz: number },
  placed: Placement[]
): SupportEvaluation {
  if (box.y <= EPS) {
    return { supported: true, supportRatio: 1, supportingBoxes: [] };
  }

  const baseArea = box.dx * box.dz;
  if (baseArea <= EPS) {
    return { supported: false, supportRatio: 0, supportingBoxes: [] };
  }

  let supportedArea = 0;
  const supportingBoxes: Placement[] = [];

  for (const other of placed) {
    const otherTop = other.y + other.dy;
    if (Math.abs(otherTop - box.y) > EPS) continue;

    const area = overlapAreaXZ(
      box.x,
      box.z,
      box.dx,
      box.dz,
      other.x,
      other.z,
      other.dx,
      other.dz
    );
    if (area > EPS) {
      supportedArea += area;
      supportingBoxes.push(other);
    }
  }

  const supportRatio = Math.min(1, supportedArea / baseArea);
  return {
    supported: supportRatio >= MIN_SUPPORT_RATIO - EPS,
    supportRatio,
    supportingBoxes,
  };
}

/**
 * Finds the highest resting Y surface beneath a point (x, z) among already placed boxes.
 */
export function findDropYAt(x: number, z: number, placed: Placement[]): number {
  let maxY = 0;
  for (const p of placed) {
    if (x >= p.x - EPS && x < p.x + p.dx - EPS && z >= p.z - EPS && z < p.z + p.dz - EPS) {
      maxY = Math.max(maxY, p.y + p.dy);
    }
  }
  return maxY;
}
