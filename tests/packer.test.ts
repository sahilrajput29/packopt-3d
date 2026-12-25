import { describe, expect, it } from 'vitest';
import { packOrder } from '../src/engine/packers';
import { DEFAULT_CONTAINERS, ORDER_PRESETS } from '../src/engine/presets';
import { ContainerPlan, ItemSpec } from '../src/engine/types';
import { validateContainerPlan } from '../src/engine/validator';

describe('3D Bin-Packing Engine & Independent Validator', () => {
  it('packs Project.txt worked example with heavy items on floor and fragile on top', () => {
    const preset = ORDER_PRESETS[0];
    for (const algorithm of ['FFD', 'LAFF'] as const) {
      const result = packOrder(preset.items, preset.containers, {
        algorithm,
        autoSelectSmallest: false,
        selectedContainerId: 'standard-crate',
      });

      expect(result.unplacedItems).toHaveLength(0);
      expect(result.containers).toHaveLength(1);
      const plan = result.containers[0];
      expect(plan.placements).toHaveLength(5);
      expect(plan.validation.valid).toBe(true);

      // Heavy tool kits rest on the floor (y === 0)
      const heavyBoxes = plan.placements.filter((p) => p.heavyBase);
      expect(heavyBoxes.every((b) => b.y === 0)).toBe(true);

      // Glassware fragile item has nothing resting on top of it
      const fragileBoxes = plan.placements.filter((p) => p.fragile);
      expect(fragileBoxes).toHaveLength(1);
      expect(fragileBoxes[0].layer).toBe('top');
    }
  });

  it('auto-selects the smallest suitable container for exact-fit items', () => {
    const items: ItemSpec[] = [
      {
        id: 'exact-1',
        name: 'Exact half box',
        length: 40,
        width: 30,
        height: 15,
        weight: 5,
        quantity: 2,
        fragile: false,
        keepUpright: true,
        heavyBase: false,
        allowRotation: true,
      },
    ];

    const result = packOrder(items, DEFAULT_CONTAINERS, {
      algorithm: 'FFD',
      autoSelectSmallest: true,
    });

    expect(result.containers).toHaveLength(1);
    expect(result.containers[0].container.id).toBe('small-parcel');
    expect(result.containers[0].volumeUtilisationPct).toBeCloseTo(100, 3);
    expect(result.containers[0].validation.valid).toBe(true);
  });

  it('rejects oversized items with a clear reason', () => {
    const items: ItemSpec[] = [
      {
        id: 'too-long',
        name: 'Long rail',
        length: 180,
        width: 20,
        height: 20,
        weight: 10,
        quantity: 1,
        fragile: false,
        keepUpright: true,
        heavyBase: false,
        allowRotation: true,
      },
    ];

    const result = packOrder(items, DEFAULT_CONTAINERS, {
      algorithm: 'FFD',
      autoSelectSmallest: true,
    });

    expect(result.containers).toHaveLength(0);
    expect(result.unplacedItems).toHaveLength(1);
    expect(result.unplacedItems[0].reason).toContain('exceed container bounds');
  });

  it('enforces keepUpright and allowRotation=false locks', () => {
    const items: ItemSpec[] = [
      {
        id: 'locked',
        name: 'Locked upright tall box',
        length: 20,
        width: 20,
        height: 45,
        weight: 6,
        quantity: 1,
        fragile: false,
        keepUpright: true,
        heavyBase: false,
        allowRotation: false,
      },
    ];

    // Should NOT fit inside small-parcel (height 30) because keepUpright forbids tipping height 45 onto side
    const smallOnly = packOrder(items, [DEFAULT_CONTAINERS[0]], {
      algorithm: 'FFD',
      autoSelectSmallest: false,
      selectedContainerId: 'small-parcel',
    });
    expect(smallOnly.totalItemsPlaced).toBe(0);
    expect(smallOnly.unplacedItems).toHaveLength(1);

    // Fits inside standard-crate (height 60) preserving dy === 45
    const crate = packOrder(items, [DEFAULT_CONTAINERS[2]], {
      algorithm: 'FFD',
      autoSelectSmallest: false,
      selectedContainerId: 'standard-crate',
    });
    expect(crate.totalItemsPlaced).toBe(1);
    expect(crate.containers[0].placements[0].dy).toBe(45);
  });

  it('splits loads into multiple containers when weight limit is tight', () => {
    const items: ItemSpec[] = [
      {
        id: 'dense',
        name: 'Dense block',
        length: 20,
        width: 20,
        height: 15,
        weight: 10,
        quantity: 3,
        fragile: false,
        keepUpright: true,
        heavyBase: true,
        allowRotation: true,
      },
    ];

    // Small parcel maxWeight = 15 kg -> max 1 unit per carton
    const result = packOrder(items, [DEFAULT_CONTAINERS[0]], {
      algorithm: 'FFD',
      autoSelectSmallest: false,
      selectedContainerId: 'small-parcel',
    });

    expect(result.containers).toHaveLength(3);
    expect(result.containers.every((c) => c.totalWeight <= 15 && c.validation.valid)).toBe(true);
  });

  it('independent validator catches overlaps, floating boxes, out-of-bounds, fragile violations, and overweight', () => {
    const brokenPlan: ContainerPlan = {
      containerIndex: 1,
      container: { id: 'c', name: 'Test', length: 50, width: 50, height: 50, maxWeight: 20 },
      placements: [
        {
          instanceId: 'frag#1',
          itemId: 'frag',
          instanceIndex: 1,
          name: 'Fragile',
          x: 0,
          y: 0,
          z: 0,
          dx: 20,
          dy: 10,
          dz: 20,
          weight: 12,
          fragile: true,
          keepUpright: true,
          heavyBase: false,
          allowRotation: true,
          layer: 'base',
          stepOrder: 1,
          color: '#fff',
        },
        {
          instanceId: 'heavy#1',
          itemId: 'heavy',
          instanceIndex: 1,
          name: 'On fragile + overlapping',
          x: 0,
          y: 10,
          z: 0,
          dx: 20,
          dy: 10,
          dz: 20,
          weight: 15,
          fragile: false,
          keepUpright: true,
          heavyBase: true,
          allowRotation: true,
          layer: 'top',
          stepOrder: 2,
          color: '#000',
        },
        {
          instanceId: 'float#1',
          itemId: 'float',
          instanceIndex: 1,
          name: 'Floating & out of bounds',
          x: 40,
          y: 25,
          z: 0,
          dx: 20,
          dy: 10,
          dz: 10,
          weight: 2,
          fragile: false,
          keepUpright: true,
          heavyBase: false,
          allowRotation: true,
          layer: 'top',
          stepOrder: 3,
          color: '#aaa',
        },
      ],
      usedVolume: 0,
      totalVolume: 125000,
      unusedVolume: 125000,
      volumeUtilisationPct: 0,
      totalWeight: 29,
      centerOfGravity: { x: 0, y: 0, z: 0, normalizedY: 0 },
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

    const report = validateContainerPlan(brokenPlan);
    expect(report.valid).toBe(false);
    expect(report.fragileViolationCount).toBe(1);
    expect(report.floatingCount).toBe(1);
    expect(report.outOfBoundsCount).toBe(1);
    expect(report.weightExceeded).toBe(true);
  });
});
