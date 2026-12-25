import {
  assignLayersAndStepOrder,
  canPlaceItemAt,
  itemPriorityTier,
} from './constraints';
import {
  Dimensions3D,
  EPS,
  findDropYAt,
  getValidOrientations,
  Point3D,
} from './geometry';
import {
  CenterOfGravity,
  ContainerPlan,
  ContainerSpec,
  ItemInstance,
  ItemSpec,
  PackingAlgorithm,
  PackingResult,
  Placement,
  UnplacedItem,
} from './types';
import { validateContainerPlan } from './validator';

const PALETTE = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#f97316',
  '#6366f1',
  '#14b8a6',
  '#ef4444',
];

export function expandItems(specs: ItemSpec[]): ItemInstance[] {
  const instances: ItemInstance[] = [];
  specs.forEach((spec, specIdx) => {
    const qty = Math.max(0, Math.floor(spec.quantity));
    const color = spec.color || PALETTE[specIdx % PALETTE.length];
    for (let i = 1; i <= qty; i++) {
      instances.push({
        instanceId: `${spec.id}#${i}`,
        itemId: spec.id,
        instanceIndex: i,
        name: spec.name,
        length: spec.length,
        width: spec.width,
        height: spec.height,
        weight: spec.weight,
        fragile: spec.fragile,
        keepUpright: spec.keepUpright,
        heavyBase: spec.heavyBase,
        allowRotation: spec.allowRotation,
        color,
      });
    }
  });
  return instances;
}

function itemVolume(item: ItemInstance): number {
  return item.length * item.width * item.height;
}

function itemBaseArea(item: ItemInstance): number {
  return item.length * item.width;
}

export function sortForFFD(items: ItemInstance[]): ItemInstance[] {
  return [...items].sort((a, b) => {
    const tierDiff = itemPriorityTier(a) - itemPriorityTier(b);
    if (tierDiff !== 0) return tierDiff;
    const volDiff = itemVolume(b) - itemVolume(a);
    if (Math.abs(volDiff) > EPS) return volDiff;
    const areaDiff = itemBaseArea(b) - itemBaseArea(a);
    if (Math.abs(areaDiff) > EPS) return areaDiff;
    return b.weight - a.weight;
  });
}

export function sortForLAFF(items: ItemInstance[]): ItemInstance[] {
  return [...items].sort((a, b) => {
    const tierDiff = itemPriorityTier(a) - itemPriorityTier(b);
    if (tierDiff !== 0) return tierDiff;
    const areaDiff = itemBaseArea(b) - itemBaseArea(a);
    if (Math.abs(areaDiff) > EPS) return areaDiff;
    const volDiff = itemVolume(b) - itemVolume(a);
    if (Math.abs(volDiff) > EPS) return volDiff;
    return b.weight - a.weight;
  });
}

function buildExtremePoints(placed: Placement[], container: ContainerSpec): Point3D[] {
  const points: Point3D[] = [{ x: 0, y: 0, z: 0 }];
  const seen = new Set<string>(['0|0|0']);

  const addPoint = (x: number, y: number, z: number) => {
    if (
      x < -EPS ||
      y < -EPS ||
      z < -EPS ||
      x >= container.length - EPS ||
      y >= container.height - EPS ||
      z >= container.width - EPS
    ) {
      return;
    }
    const rx = Math.round(x * 1000) / 1000;
    const ry = Math.round(y * 1000) / 1000;
    const rz = Math.round(z * 1000) / 1000;
    const key = `${rx}|${ry}|${rz}`;
    if (!seen.has(key)) {
      seen.add(key);
      points.push({ x: rx, y: ry, z: rz });
    }
  };

  for (const p of placed) {
    // Adjacent corners on same Y level
    addPoint(p.x + p.dx, p.y, p.z);
    addPoint(p.x, p.y, p.z + p.dz);
    // Directly on top of placed box
    addPoint(p.x, p.y + p.dy, p.z);
    // Gravity drop-down points beside placed box
    if (p.y > EPS) {
      addPoint(p.x + p.dx, findDropYAt(p.x + p.dx, p.z, placed), p.z);
      addPoint(p.x, findDropYAt(p.x, p.z + p.dz, placed), p.z + p.dz);
      addPoint(p.x + p.dx, 0, p.z);
      addPoint(p.x, 0, p.z + p.dz);
    }
  }

  // Bottom-up, back-to-front, left-to-right
  points.sort((a, b) => {
    if (Math.abs(a.y - b.y) > EPS) return a.y - b.y;
    if (Math.abs(a.z - b.z) > EPS) return a.z - b.z;
    return a.x - b.x;
  });

  return points;
}

function canEverFitInContainer(item: ItemInstance, container: ContainerSpec): string | null {
  if (item.weight > container.maxWeight + EPS) {
    return `Exceeds container max weight (${item.weight} kg > ${container.maxWeight} kg)`;
  }
  const orientations = getValidOrientations(item);
  const fitsDim = orientations.some(
    (o) =>
      o.dx <= container.length + EPS &&
      o.dy <= container.height + EPS &&
      o.dz <= container.width + EPS
  );
  if (!fitsDim) {
    return `Dimensions (${item.length}×${item.width}×${item.height} cm) exceed container bounds with active rotation rules`;
  }
  return null;
}

interface SingleContainerPack {
  placed: Placement[];
  remaining: ItemInstance[];
}

function packSingleContainerFFD(
  items: ItemInstance[],
  container: ContainerSpec
): SingleContainerPack {
  const ordered = sortForFFD(items);
  const placed: Placement[] = [];
  const remaining: ItemInstance[] = [];
  let totalWeight = 0;

  for (const item of ordered) {
    const points = buildExtremePoints(placed, container);
    const orientations = getValidOrientations(item);

    let bestChoice: { pos: Point3D; dims: Dimensions3D; score: number } | null = null;

    for (const pos of points) {
      for (const dims of orientations) {
        if (!canPlaceItemAt(item, pos, dims, container, placed, totalWeight)) {
          continue;
        }
        // FFD picks lowest-Y slot for standard/heavy items; fragile prefers lowest supported top surface (y > 0)
        const wallSlackX = container.length - (pos.x + dims.dx);
        const wallSlackZ = container.width - (pos.z + dims.dz);
        const score = item.fragile
          ? (pos.y > EPS ? -1000000 : 0) +
            pos.y * 100 +
            pos.z * 10 +
            pos.x +
            dims.dy * 2 +
            Math.min(wallSlackX, wallSlackZ) * 0.01
          : pos.y * 100000 +
            pos.z * 100 +
            pos.x +
            dims.dy * 10 +
            Math.min(wallSlackX, wallSlackZ) * 0.01;

        if (!bestChoice || score < bestChoice.score) {
          bestChoice = { pos, dims, score };
        }
      }
      // First-fit short-circuit at lowest valid Y band for non-fragile speed
      if (!item.fragile && bestChoice && pos.y > bestChoice.pos.y + EPS) {
        break;
      }
    }

    if (bestChoice) {
      placed.push({
        instanceId: item.instanceId,
        itemId: item.itemId,
        instanceIndex: item.instanceIndex,
        name: item.name,
        x: bestChoice.pos.x,
        y: bestChoice.pos.y,
        z: bestChoice.pos.z,
        dx: bestChoice.dims.dx,
        dy: bestChoice.dims.dy,
        dz: bestChoice.dims.dz,
        weight: item.weight,
        fragile: item.fragile,
        keepUpright: item.keepUpright,
        heavyBase: item.heavyBase,
        allowRotation: item.allowRotation,
        layer: 'base',
        stepOrder: placed.length + 1,
        color: item.color,
      });
      totalWeight += item.weight;
    } else {
      remaining.push(item);
    }
  }

  return { placed, remaining };
}

function packSingleContainerLAFF(
  items: ItemInstance[],
  container: ContainerSpec
): SingleContainerPack {
  const pool = sortForLAFF(items);
  const placed: Placement[] = [];
  let totalWeight = 0;

  // Iterative layer-building: pick largest base-area non-fragile anchor, fill level, then fragile top layer
  const unplacedSet = new Set<string>(pool.map((i) => i.instanceId));
  let currentLayerY = 0;
  let safetyCounter = 0;

  while (unplacedSet.size > 0 && currentLayerY < container.height - EPS && safetyCounter < 500) {
    safetyCounter++;
    const remainingPool = pool.filter((i) => unplacedSet.has(i.instanceId));

    // Determine whether only fragile items remain or non-fragile items are still left
    const nonFragileLeft = remainingPool.some((i) => !i.fragile);
    const eligibleTierPool = nonFragileLeft
      ? remainingPool.filter((i) => !i.fragile)
      : remainingPool;

    type AnchorCandidate = {
      item: ItemInstance;
      pos: Point3D;
      dims: Dimensions3D;
      baseArea: number;
    };

    const candidatePoints = buildExtremePoints(placed, container).filter(
      (pt) => pt.y <= currentLayerY + EPS
    );

    const findAnchor = (): AnchorCandidate | null => {
      let best: AnchorCandidate | null = null;
      for (const item of eligibleTierPool) {
        const orientations = getValidOrientations(item);
        for (const pos of candidatePoints) {
          for (const dims of orientations) {
            if (!canPlaceItemAt(item, pos, dims, container, placed, totalWeight)) continue;
            const area = dims.dx * dims.dz;
            const priorityBonus = item.heavyBase ? 100000 : 0;
            const bestScore = best
              ? best.baseArea + (best.item.heavyBase ? 100000 : 0)
              : -1;
            if (area + priorityBonus > bestScore) {
              best = { item, pos, dims, baseArea: area };
            }
          }
        }
        if (best && !item.heavyBase) {
          break;
        }
      }
      return best;
    };

    const anchor = findAnchor();

    if (!anchor) {
      // Advance to the next highest top face above currentLayerY
      const nextLevels = placed
        .map((p) => p.y + p.dy)
        .filter((top) => top > currentLayerY + EPS)
        .sort((a, b) => a - b);
      if (nextLevels.length === 0) break;
      currentLayerY = nextLevels[0];
      continue;
    }

    // Place layer anchor
    placed.push({
      instanceId: anchor.item.instanceId,
      itemId: anchor.item.itemId,
      instanceIndex: anchor.item.instanceIndex,
      name: anchor.item.name,
      x: anchor.pos.x,
      y: anchor.pos.y,
      z: anchor.pos.z,
      dx: anchor.dims.dx,
      dy: anchor.dims.dy,
      dz: anchor.dims.dz,
      weight: anchor.item.weight,
      fragile: anchor.item.fragile,
      keepUpright: anchor.item.keepUpright,
      heavyBase: anchor.item.heavyBase,
      allowRotation: anchor.item.allowRotation,
      layer: 'base',
      stepOrder: placed.length + 1,
      color: anchor.item.color,
    });
    totalWeight += anchor.item.weight;
    unplacedSet.delete(anchor.item.instanceId);

    const layerHeight = anchor.dims.dy;

    // Fill remaining space within this layer [currentLayerY, currentLayerY + layerHeight]
    let filledMore = true;
    while (filledMore) {
      filledMore = false;
      const layerPoints = buildExtremePoints(placed, container).filter(
        (pt) => pt.y < currentLayerY + layerHeight - EPS
      );

      let bestFill: {
        item: ItemInstance;
        pos: Point3D;
        dims: Dimensions3D;
        wasteScore: number;
      } | null = null;

      const currentRemaining = pool.filter((i) => unplacedSet.has(i.instanceId));
      for (const item of currentRemaining) {
        if (nonFragileLeft && item.fragile) continue;
        const orientations = getValidOrientations(item);
        for (const pos of layerPoints) {
          for (const dims of orientations) {
            if (pos.y + dims.dy > currentLayerY + layerHeight + EPS) continue;
            if (!canPlaceItemAt(item, pos, dims, container, placed, totalWeight)) continue;
            const heightGap = Math.abs(currentLayerY + layerHeight - (pos.y + dims.dy));
            const area = dims.dx * dims.dz;
            const wasteScore = pos.y * 1000 + heightGap * 50 - area * 0.1;
            if (!bestFill || wasteScore < bestFill.wasteScore) {
              bestFill = { item, pos, dims, wasteScore };
            }
          }
        }
      }

      if (bestFill) {
        placed.push({
          instanceId: bestFill.item.instanceId,
          itemId: bestFill.item.itemId,
          instanceIndex: bestFill.item.instanceIndex,
          name: bestFill.item.name,
          x: bestFill.pos.x,
          y: bestFill.pos.y,
          z: bestFill.pos.z,
          dx: bestFill.dims.dx,
          dy: bestFill.dims.dy,
          dz: bestFill.dims.dz,
          weight: bestFill.item.weight,
          fragile: bestFill.item.fragile,
          keepUpright: bestFill.item.keepUpright,
          heavyBase: bestFill.item.heavyBase,
          allowRotation: bestFill.item.allowRotation,
          layer: 'base',
          stepOrder: placed.length + 1,
          color: bestFill.item.color,
        });
        totalWeight += bestFill.item.weight;
        unplacedSet.delete(bestFill.item.instanceId);
        filledMore = true;
      }
    }

    // Move to next available vertical plane
    const nextLevels = placed
      .map((p) => p.y + p.dy)
      .filter((top) => top > currentLayerY + EPS)
      .sort((a, b) => a - b);
    if (nextLevels.length === 0) break;
    currentLayerY = nextLevels[0];
  }

  // Final pass: place any remaining items (including fragile items) at highest feasible extreme points
  const leftover = pool.filter((i) => unplacedSet.has(i.instanceId));
  const finalRemaining: ItemInstance[] = [];

  for (const item of leftover) {
    const points = buildExtremePoints(placed, container);
    const orientations = getValidOrientations(item);
    let chosen: { pos: Point3D; dims: Dimensions3D } | null = null;

    for (const pos of points) {
      for (const dims of orientations) {
        if (canPlaceItemAt(item, pos, dims, container, placed, totalWeight)) {
          chosen = { pos, dims };
          break;
        }
      }
      if (chosen) break;
    }

    if (chosen) {
      placed.push({
        instanceId: item.instanceId,
        itemId: item.itemId,
        instanceIndex: item.instanceIndex,
        name: item.name,
        x: chosen.pos.x,
        y: chosen.pos.y,
        z: chosen.pos.z,
        dx: chosen.dims.dx,
        dy: chosen.dims.dy,
        dz: chosen.dims.dz,
        weight: item.weight,
        fragile: item.fragile,
        keepUpright: item.keepUpright,
        heavyBase: item.heavyBase,
        allowRotation: item.allowRotation,
        layer: 'top',
        stepOrder: placed.length + 1,
        color: item.color,
      });
      totalWeight += item.weight;
      unplacedSet.delete(item.instanceId);
    } else {
      finalRemaining.push(item);
    }
  }

  return { placed, remaining: finalRemaining };
}

function finalizeContainerPlan(
  containerIndex: number,
  container: ContainerSpec,
  rawPlacements: Placement[]
): ContainerPlan {
  const placements = assignLayersAndStepOrder(rawPlacements, container.height);
  const totalVolume = container.length * container.width * container.height;
  const usedVolume = placements.reduce((sum, p) => sum + p.dx * p.dy * p.dz, 0);
  const unusedVolume = Math.max(0, totalVolume - usedVolume);
  const volumeUtilisationPct = totalVolume > 0 ? (usedVolume / totalVolume) * 100 : 0;
  const totalWeight = placements.reduce((sum, p) => sum + p.weight, 0);

  let cog: CenterOfGravity = {
    x: container.length / 2,
    y: 0,
    z: container.width / 2,
    normalizedY: 0,
  };

  if (totalWeight > EPS) {
    let wx = 0;
    let wy = 0;
    let wz = 0;
    for (const p of placements) {
      wx += p.weight * (p.x + p.dx / 2);
      wy += p.weight * (p.y + p.dy / 2);
      wz += p.weight * (p.z + p.dz / 2);
    }
    cog = {
      x: wx / totalWeight,
      y: wy / totalWeight,
      z: wz / totalWeight,
      normalizedY: container.height > 0 ? wy / totalWeight / container.height : 0,
    };
  }

  const planWithoutValidation: ContainerPlan = {
    containerIndex,
    container,
    placements,
    usedVolume,
    totalVolume,
    unusedVolume,
    volumeUtilisationPct,
    totalWeight,
    centerOfGravity: cog,
    validation: {
      valid: true,
      overlapCount: 0,
      outOfBoundsCount: 0,
      floatingCount: 0,
      fragileViolationCount: 0,
      weightExceeded: false,
      issues: [],
    },
  };

  planWithoutValidation.validation = validateContainerPlan(planWithoutValidation);
  return planWithoutValidation;
}

function runAlgorithmOnContainer(
  items: ItemInstance[],
  container: ContainerSpec,
  algorithm: PackingAlgorithm
): SingleContainerPack {
  return algorithm === 'FFD'
    ? packSingleContainerFFD(items, container)
    : packSingleContainerLAFF(items, container);
}

function tryPlaceSingleItem(
  item: ItemInstance,
  placed: Placement[],
  currentWeight: number,
  container: ContainerSpec
): Placement | null {
  const points = buildExtremePoints(placed, container);
  const orientations = getValidOrientations(item);
  let bestChoice: { pos: Point3D; dims: Dimensions3D; score: number } | null = null;

  for (const pos of points) {
    for (const dims of orientations) {
      if (!canPlaceItemAt(item, pos, dims, container, placed, currentWeight)) {
        continue;
      }
      const wallSlackX = container.length - (pos.x + dims.dx);
      const wallSlackZ = container.width - (pos.z + dims.dz);
      const score = item.fragile
        ? (pos.y > EPS ? -1000000 : 0) +
          pos.y * 100 +
          pos.z * 10 +
          pos.x +
          dims.dy * 2 +
          Math.min(wallSlackX, wallSlackZ) * 0.01
        : pos.y * 100000 +
          pos.z * 100 +
          pos.x +
          dims.dy * 10 +
          Math.min(wallSlackX, wallSlackZ) * 0.01;

      if (!bestChoice || score < bestChoice.score) {
        bestChoice = { pos, dims, score };
      }
    }
    if (!item.fragile && bestChoice && pos.y > bestChoice.pos.y + EPS) {
      break;
    }
  }

  if (!bestChoice) return null;

  return {
    instanceId: item.instanceId,
    itemId: item.itemId,
    instanceIndex: item.instanceIndex,
    name: item.name,
    x: bestChoice.pos.x,
    y: bestChoice.pos.y,
    z: bestChoice.pos.z,
    dx: bestChoice.dims.dx,
    dy: bestChoice.dims.dy,
    dz: bestChoice.dims.dz,
    weight: item.weight,
    fragile: item.fragile,
    keepUpright: item.keepUpright,
    heavyBase: item.heavyBase,
    allowRotation: item.allowRotation,
    layer: item.fragile ? 'top' : 'base',
    stepOrder: placed.length + 1,
    color: item.color,
  };
}

function packItemsAcrossContainers(
  packable: ItemInstance[],
  chosenTemplate: ContainerSpec,
  algorithm: PackingAlgorithm,
  unplaceableReasons: Map<string, string>
): ContainerPlan[] {
  const nonFragile = packable.filter((i) => !i.fragile);
  const fragile =
    algorithm === 'LAFF' ? sortForLAFF(packable.filter((i) => i.fragile)) : sortForFFD(packable.filter((i) => i.fragile));

  const templateVol =
    chosenTemplate.length * chosenTemplate.width * chosenTemplate.height;
  const openBins: { placed: Placement[]; weight: number; usedVol: number }[] = [];

  // Phase 1: Pack non-fragile items (heavyBase -> standard) into bins, refilling earlier open bins
  let pendingNonFragile = nonFragile;
  while (pendingNonFragile.length > 0 && openBins.length < 200) {
    if (openBins.length > 0) {
      const stillLeft: ItemInstance[] = [];
      for (const item of pendingNonFragile) {
        const iv = item.length * item.width * item.height;
        let fitted = false;
        for (const bin of openBins) {
          if (bin.weight + item.weight > chosenTemplate.maxWeight + EPS) continue;
          if (bin.usedVol + iv > templateVol + EPS) continue;
          const p = tryPlaceSingleItem(item, bin.placed, bin.weight, chosenTemplate);
          if (p) {
            bin.placed.push(p);
            bin.weight += item.weight;
            bin.usedVol += iv;
            fitted = true;
            break;
          }
        }
        if (!fitted) stillLeft.push(item);
      }
      pendingNonFragile = stillLeft;
      if (pendingNonFragile.length === 0) break;
    }

    const res = runAlgorithmOnContainer(pendingNonFragile, chosenTemplate, algorithm);
    if (res.placed.length === 0) {
      for (const rem of res.remaining) {
        unplaceableReasons.set(
          rem.instanceId,
          'Could not fit with active stacking/support constraints'
        );
      }
      break;
    }
    const weight = res.placed.reduce((s, p) => s + p.weight, 0);
    const usedVol = res.placed.reduce((s, p) => s + p.dx * p.dy * p.dz, 0);
    openBins.push({ placed: res.placed, weight, usedVol });
    pendingNonFragile = res.remaining;
  }

  // Phase 2: Place fragile items onto tops/bays of ALL existing open bins before opening new bins
  let pendingFragile = fragile;
  while (pendingFragile.length > 0 && openBins.length < 200) {
    const stillLeft: ItemInstance[] = [];
    for (const item of pendingFragile) {
      const iv = item.length * item.width * item.height;
      let fitted = false;
      for (const bin of openBins) {
        if (bin.weight + item.weight > chosenTemplate.maxWeight + EPS) continue;
        if (bin.usedVol + iv > templateVol + EPS) continue;
        const p = tryPlaceSingleItem(item, bin.placed, bin.weight, chosenTemplate);
        if (p) {
          bin.placed.push(p);
          bin.weight += item.weight;
          bin.usedVol += iv;
          fitted = true;
          break;
        }
      }
      if (!fitted) stillLeft.push(item);
    }

    if (stillLeft.length === 0) break;

    // Only open a new container if no existing open bin could hold remaining fragile items
    const res = runAlgorithmOnContainer(stillLeft, chosenTemplate, algorithm);
    if (res.placed.length === 0) {
      for (const rem of res.remaining) {
        unplaceableReasons.set(
          rem.instanceId,
          'Could not fit with active stacking/support constraints'
        );
      }
      break;
    }
    const weight = res.placed.reduce((s, p) => s + p.weight, 0);
    const usedVol = res.placed.reduce((s, p) => s + p.dx * p.dy * p.dz, 0);
    openBins.push({ placed: res.placed, weight, usedVol });
    pendingFragile = res.remaining;
  }

  return openBins.map((bin, idx) =>
    finalizeContainerPlan(idx + 1, chosenTemplate, bin.placed)
  );
}

export function packOrder(
  itemSpecs: ItemSpec[],
  containers: ContainerSpec[],
  options: {
    algorithm: PackingAlgorithm;
    selectedContainerId?: string;
    autoSelectSmallest?: boolean;
  }
): PackingResult {
  const start = performance.now();
  const instances = expandItems(itemSpecs);
  const { algorithm, selectedContainerId, autoSelectSmallest = true } = options;

  if (containers.length === 0) {
    return {
      algorithm,
      selectionMode: autoSelectSmallest ? 'auto-smallest' : 'selected-container',
      containers: [],
      unplacedItems: instances.map((i) => ({
        instanceId: i.instanceId,
        itemId: i.itemId,
        name: i.name,
        dimensions: `${i.length}×${i.width}×${i.height} cm`,
        weight: i.weight,
        reason: 'No container defined',
      })),
      totalItemsRequested: instances.length,
      totalItemsPlaced: 0,
      overallUtilisationPct: 0,
      executionTimeMs: performance.now() - start,
    };
  }

  const sortedByVol = [...containers].sort(
    (a, b) => a.length * a.width * a.height - b.length * b.width * b.height
  );

  let chosenTemplate: ContainerSpec;
  if (!autoSelectSmallest && selectedContainerId) {
    chosenTemplate =
      containers.find((c) => c.id === selectedContainerId) ?? sortedByVol[0];
  } else {
    // Auto-select smallest container that holds all items in 1 carton if possible;
    // otherwise choose largest available container for multi-carton packing.
    let singleFit: ContainerSpec | null = null;
    for (const candidate of sortedByVol) {
      const attempt = runAlgorithmOnContainer(instances, candidate, algorithm);
      if (attempt.remaining.length === 0) {
        singleFit = candidate;
        break;
      }
    }
    chosenTemplate = singleFit ?? sortedByVol[sortedByVol.length - 1];
  }

  const unplaceableReasons = new Map<string, string>();
  const packable: ItemInstance[] = [];
  for (const inst of instances) {
    const err = canEverFitInContainer(inst, chosenTemplate);
    if (err) {
      unplaceableReasons.set(inst.instanceId, err);
    } else {
      packable.push(inst);
    }
  }

  const plans = packItemsAcrossContainers(
    packable,
    chosenTemplate,
    algorithm,
    unplaceableReasons
  );

  const unplacedItems: UnplacedItem[] = instances
    .filter((i) => unplaceableReasons.has(i.instanceId))
    .map((i) => ({
      instanceId: i.instanceId,
      itemId: i.itemId,
      name: i.name,
      dimensions: `${i.length}×${i.width}×${i.height} cm`,
      weight: i.weight,
      reason: unplaceableReasons.get(i.instanceId)!,
    }));

  const totalPlaced = plans.reduce((sum, p) => sum + p.placements.length, 0);
  const totalUsedVol = plans.reduce((sum, p) => sum + p.usedVolume, 0);
  const totalContainerVol = plans.reduce((sum, p) => sum + p.totalVolume, 0);
  const overallUtilisationPct =
    totalContainerVol > 0 ? (totalUsedVol / totalContainerVol) * 100 : 0;

  return {
    algorithm,
    selectionMode: autoSelectSmallest ? 'auto-smallest' : 'selected-container',
    containers: plans,
    unplacedItems,
    totalItemsRequested: instances.length,
    totalItemsPlaced: totalPlaced,
    overallUtilisationPct,
    executionTimeMs: performance.now() - start,
  };
}
