import {
  boxesOverlap3D,
  Dimensions3D,
  EPS,
  evaluateSupport,
  isInsideContainer,
  overlapAreaXZ,
  Point3D,
} from './geometry';
import { ContainerSpec, ItemInstance, Placement, PlacementLayer } from './types';

export function itemPriorityTier(item: Pick<ItemInstance, 'heavyBase' | 'fragile'>): number {
  if (item.fragile) return 2; // top / last
  if (item.heavyBase) return 0; // floor / first
  return 1; // standard middle
}

export function canPlaceItemAt(
  item: ItemInstance,
  pos: Point3D,
  dims: Dimensions3D,
  container: ContainerSpec,
  placed: Placement[],
  currentWeight: number
): boolean {
  if (currentWeight + item.weight > container.maxWeight + EPS) {
    return false;
  }

  const candidateBox = {
    x: pos.x,
    y: pos.y,
    z: pos.z,
    dx: dims.dx,
    dy: dims.dy,
    dz: dims.dz,
  };

  if (!isInsideContainer(candidateBox, container)) {
    return false;
  }

  for (const other of placed) {
    if (boxesOverlap3D(candidateBox, other)) {
      return false;
    }
  }

  const support = evaluateSupport(candidateBox, placed);
  if (!support.supported) {
    return false;
  }

  // Nothing may rest on top of a fragile item (nor slide a fragile item beneath an overhang)
  for (const sup of support.supportingBoxes) {
    if (sup.fragile) {
      return false;
    }
  }

  if (item.fragile) {
    const topY = pos.y + dims.dy;
    for (const other of placed) {
      if (Math.abs(other.y - topY) <= EPS) {
        const contact = overlapAreaXZ(
          pos.x,
          pos.z,
          dims.dx,
          dims.dz,
          other.x,
          other.z,
          other.dx,
          other.dz
        );
        if (contact > EPS) {
          return false;
        }
      }
    }
  }

  return true;
}

export function assignLayersAndStepOrder(
  placements: Placement[],
  containerHeight: number
): Placement[] {
  if (placements.length === 0) return [];

  // Identify boxes that have at least one box resting directly on top of them
  const hasBoxAbove = new Set<string>();
  for (const upper of placements) {
    if (upper.y <= EPS) continue;
    const support = evaluateSupport(upper, placements);
    for (const lower of support.supportingBoxes) {
      hasBoxAbove.add(lower.instanceId);
    }
  }

  // Sort bottom-up loading order: lowest Y first, then heavyBase first, then Z, then X
  const sorted = [...placements].sort((a, b) => {
    if (Math.abs(a.y - b.y) > EPS) return a.y - b.y;
    if (a.heavyBase !== b.heavyBase) return a.heavyBase ? -1 : 1;
    if (a.fragile !== b.fragile) return a.fragile ? 1 : -1;
    if (Math.abs(a.z - b.z) > EPS) return a.z - b.z;
    return a.x - b.x;
  });

  return sorted.map((p, idx) => {
    let layer: PlacementLayer;
    if (p.fragile || (!hasBoxAbove.has(p.instanceId) && p.y > EPS)) {
      layer = 'top';
    } else if (p.y <= EPS) {
      layer = 'base';
    } else if (p.y + p.dy >= containerHeight * 0.75 && !hasBoxAbove.has(p.instanceId)) {
      layer = 'top';
    } else {
      layer = 'middle';
    }

    return {
      ...p,
      layer,
      stepOrder: idx + 1,
    };
  });
}
