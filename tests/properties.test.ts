import { describe, expect, it } from 'vitest';
import { packOrder } from '../src/engine/packers';
import { DEFAULT_CONTAINERS, ORDER_PRESETS } from '../src/engine/presets';
import { ItemSpec, PackingAlgorithm } from '../src/engine/types';

function seededRand(seed: number) {
  let a = seed;
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertResultInvariants(
  items: ItemSpec[],
  algorithm: PackingAlgorithm,
  autoSelectSmallest: boolean,
  selectedContainerId?: string
) {
  const result = packOrder(items, DEFAULT_CONTAINERS, {
    algorithm,
    autoSelectSmallest,
    selectedContainerId,
  });

  const expectedTotal = items.reduce((s, i) => s + Math.max(0, Math.floor(i.quantity)), 0);
  expect(result.totalItemsRequested).toBe(expectedTotal);
  expect(result.totalItemsPlaced + result.unplacedItems.length).toBe(expectedTotal);
  expect(Number.isFinite(result.overallUtilisationPct)).toBe(true);
  expect(result.executionTimeMs).toBeGreaterThanOrEqual(0);

  const seenIds = new Set<string>();
  const itemById = new Map(items.map((i) => [i.id, i]));

  for (const plan of result.containers) {
    expect(plan.validation.valid).toBe(true);
    expect(plan.validation.issues).toEqual([]);
    expect(plan.usedVolume + plan.unusedVolume).toBeCloseTo(plan.totalVolume, 3);
    expect(plan.totalWeight).toBeLessThanOrEqual(plan.container.maxWeight + 1e-5);
    expect(plan.volumeUtilisationPct).toBeGreaterThan(0);
    expect(plan.volumeUtilisationPct).toBeLessThanOrEqual(100.001);

    // Center of Gravity strictly within container bounds
    expect(plan.centerOfGravity.x).toBeGreaterThanOrEqual(0);
    expect(plan.centerOfGravity.x).toBeLessThanOrEqual(plan.container.length);
    expect(plan.centerOfGravity.y).toBeGreaterThanOrEqual(0);
    expect(plan.centerOfGravity.y).toBeLessThanOrEqual(plan.container.height);
    expect(plan.centerOfGravity.z).toBeGreaterThanOrEqual(0);
    expect(plan.centerOfGravity.z).toBeLessThanOrEqual(plan.container.width);

    // Contiguous step ordering 1..N and rotation/upright locks
    const steps = plan.placements.map((p) => p.stepOrder);
    expect(steps).toEqual(plan.placements.map((_, idx) => idx + 1));

    for (const p of plan.placements) {
      expect(seenIds.has(p.instanceId)).toBe(false);
      seenIds.add(p.instanceId);

      const spec = itemById.get(p.itemId)!;
      if (!spec.allowRotation) {
        expect(p.dx).toBe(spec.length);
        expect(p.dy).toBe(spec.height);
        expect(p.dz).toBe(spec.width);
      } else if (spec.keepUpright) {
        expect(p.dy).toBe(spec.height);
      }
    }
  }

  for (const u of result.unplacedItems) {
    expect(seenIds.has(u.instanceId)).toBe(false);
    seenIds.add(u.instanceId);
    expect(u.reason.length).toBeGreaterThan(0);
  }
  expect(seenIds.size).toBe(expectedTotal);

  return result;
}

describe('Comprehensive Packing Invariants & Edge Cases', () => {
  it('handles empty item list, empty containers list, and zero-quantity items safely', () => {
    const emptyItems = packOrder([], DEFAULT_CONTAINERS, { algorithm: 'FFD' });
    expect(emptyItems.containers).toHaveLength(0);
    expect(emptyItems.totalItemsRequested).toBe(0);
    expect(emptyItems.overallUtilisationPct).toBe(0);

    const emptyContainers = packOrder(ORDER_PRESETS[0].items, [], { algorithm: 'LAFF' });
    expect(emptyContainers.containers).toHaveLength(0);
    expect(emptyContainers.unplacedItems).toHaveLength(5);

    const zeroQty = packOrder(
      [{ ...ORDER_PRESETS[0].items[0], quantity: 0 }],
      DEFAULT_CONTAINERS,
      { algorithm: 'FFD' }
    );
    expect(zeroQty.totalItemsRequested).toBe(0);
    expect(zeroQty.containers).toHaveLength(0);
  });

  it('rejects a single item exceeding maxWeight with explicit reason', () => {
    const heavy: ItemSpec[] = [
      {
        id: 'anvil',
        name: 'Steel anvil',
        length: 20,
        width: 20,
        height: 20,
        weight: 600,
        quantity: 1,
        fragile: false,
        keepUpright: true,
        heavyBase: true,
        allowRotation: true,
      },
    ];
    const res = packOrder(heavy, DEFAULT_CONTAINERS, { algorithm: 'FFD', autoSelectSmallest: true });
    expect(res.totalItemsPlaced).toBe(0);
    expect(res.unplacedItems[0].reason).toContain('max weight');
  });

  it('packs fragile-only orders flat on the floor without stacking on fragile boxes', () => {
    const fragileOnly: ItemSpec[] = [
      {
        id: 'glass',
        name: 'Glass vase',
        length: 25,
        width: 25,
        height: 25,
        weight: 2,
        quantity: 6,
        fragile: true,
        keepUpright: true,
        heavyBase: false,
        allowRotation: true,
      },
    ];

    for (const alg of ['FFD', 'LAFF'] as const) {
      const res = assertResultInvariants(fragileOnly, alg, false, 'standard-crate');
      // 100x60 floor fits 4 x 25x25 in row 1 (z=0..25) and 4 in row 2 (z=25..50) = 8 on floor
      expect(res.containers).toHaveLength(1);
      expect(res.containers[0].placements.every((p) => p.y === 0)).toBe(true);
    }
  });

  it('validates all built-in presets under both FFD and LAFF in auto and manual container modes', () => {
    for (const preset of ORDER_PRESETS) {
      for (const alg of ['FFD', 'LAFF'] as const) {
        assertResultInvariants(preset.items, alg, true);
        assertResultInvariants(preset.items, alg, false, 'standard-crate');
      }
    }
  });

  it('passes 30 randomized fuzz orders (mixed decimal dims, rotation locks, fragile, heavy) for both FFD and LAFF', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rand = seededRand(seed * 97);
      const skuCount = 4 + Math.floor(rand() * 10);
      const items: ItemSpec[] = [];

      for (let i = 0; i < skuCount; i++) {
        const fragile = rand() < 0.28;
        const heavyBase = !fragile && rand() < 0.3;
        const keepUpright = fragile || rand() < 0.55;
        const allowRotation = rand() > 0.15;

        items.push({
          id: `fuzz-${seed}-${i}`,
          name: `SKU ${i}`,
          length: Number((10 + rand() * 38).toFixed(1)),
          width: Number((10 + rand() * 28).toFixed(1)),
          height: Number((8 + rand() * 26).toFixed(1)),
          weight: Number((0.5 + rand() * 18).toFixed(1)),
          quantity: 1 + Math.floor(rand() * 3),
          fragile,
          keepUpright,
          heavyBase,
          allowRotation,
        });
      }

      for (const alg of ['FFD', 'LAFF'] as const) {
        const res = assertResultInvariants(items, alg, true);
        expect(res.unplacedItems).toHaveLength(0);
      }
    }
  });

  it('prevents fragile items from sliding underneath non-fragile overhangs', () => {
    const overhangOrder: ItemSpec[] = [
      {
        id: 'pillar',
        name: 'Pillar',
        length: 30,
        width: 30,
        height: 20,
        weight: 10,
        quantity: 1,
        fragile: false,
        keepUpright: true,
        heavyBase: true,
        allowRotation: false,
      },
      {
        id: 'wide-top',
        name: 'Wide beam',
        length: 40,
        width: 30,
        height: 15,
        weight: 8,
        quantity: 1,
        fragile: false,
        keepUpright: true,
        heavyBase: false,
        allowRotation: false,
      },
      {
        id: 'frag-wedge',
        name: 'Fragile wedge',
        length: 10,
        width: 20,
        height: 20,
        weight: 1,
        quantity: 2,
        fragile: true,
        keepUpright: true,
        heavyBase: false,
        allowRotation: false,
      },
    ];

    for (const alg of ['FFD', 'LAFF'] as const) {
      assertResultInvariants(overhangOrder, alg, false, 'medium-carton');
    }
  });
});
