import { describe, expect, it } from 'vitest';
import {
  boxesOverlap3D,
  evaluateSupport,
  findDropYAt,
  getValidOrientations,
  isInsideContainer,
  overlapAreaXZ,
} from '../src/engine/geometry';
import { ContainerSpec, ItemInstance, Placement } from '../src/engine/types';

function makeItem(overrides: Partial<ItemInstance> = {}): ItemInstance {
  return {
    instanceId: 'i#1',
    itemId: 'i',
    instanceIndex: 1,
    name: 'Test',
    length: 30,
    width: 20,
    height: 10,
    weight: 5,
    fragile: false,
    keepUpright: false,
    heavyBase: false,
    allowRotation: true,
    color: '#3b82f6',
    ...overrides,
  };
}

function makePlacement(overrides: Partial<Placement>): Placement {
  return {
    instanceId: 'p#1',
    itemId: 'p',
    instanceIndex: 1,
    name: 'Box',
    x: 0,
    y: 0,
    z: 0,
    dx: 20,
    dy: 10,
    dz: 20,
    weight: 5,
    fragile: false,
    keepUpright: true,
    heavyBase: false,
    allowRotation: true,
    layer: 'base',
    stepOrder: 1,
    color: '#3b82f6',
    ...overrides,
  };
}

describe('Geometry primitives', () => {
  it('returns 1 orientation when allowRotation is false', () => {
    const res = getValidOrientations(makeItem({ allowRotation: false, keepUpright: false }));
    expect(res).toEqual([{ dx: 30, dy: 10, dz: 20 }]);
  });

  it('returns 2 yaw-only orientations when keepUpright is true', () => {
    const res = getValidOrientations(makeItem({ allowRotation: true, keepUpright: true }));
    expect(res).toHaveLength(2);
    expect(res.every((o) => o.dy === 10)).toBe(true);
    expect(res).toContainEqual({ dx: 30, dy: 10, dz: 20 });
    expect(res).toContainEqual({ dx: 20, dy: 10, dz: 30 });
  });

  it('returns 6 unique orientations for distinct unrestricted dimensions', () => {
    const res = getValidOrientations(makeItem({ allowRotation: true, keepUpright: false }));
    expect(res).toHaveLength(6);
  });

  it('deduplicates orientations for cubes and square prisms', () => {
    expect(getValidOrientations(makeItem({ length: 20, width: 20, height: 20 }))).toHaveLength(1);
    expect(
      getValidOrientations(
        makeItem({ length: 20, width: 20, height: 10, keepUpright: true })
      )
    ).toHaveLength(1);
  });

  it('detects 3D AABB overlaps accurately and treats touching faces as non-overlapping', () => {
    const a = { x: 0, y: 0, z: 0, dx: 20, dy: 20, dz: 20 };
    expect(boxesOverlap3D(a, { x: 20, y: 0, z: 0, dx: 10, dy: 10, dz: 10 })).toBe(false);
    expect(boxesOverlap3D(a, { x: 0, y: 20, z: 0, dx: 10, dy: 10, dz: 10 })).toBe(false);
    expect(boxesOverlap3D(a, { x: 0, y: 0, z: 20, dx: 10, dy: 10, dz: 10 })).toBe(false);
    expect(boxesOverlap3D(a, { x: 19.9, y: 0, z: 0, dx: 10, dy: 10, dz: 10 })).toBe(true);
    expect(boxesOverlap3D(a, { x: 5, y: 5, z: 5, dx: 5, dy: 5, dz: 5 })).toBe(true);
  });

  it('enforces container bounds precisely', () => {
    const c: ContainerSpec = { id: 'c', name: 'C', length: 100, width: 60, height: 60, maxWeight: 50 };
    expect(isInsideContainer({ x: 0, y: 0, z: 0, dx: 100, dy: 60, dz: 60 }, c)).toBe(true);
    expect(isInsideContainer({ x: -0.1, y: 0, z: 0, dx: 10, dy: 10, dz: 10 }, c)).toBe(false);
    expect(isInsideContainer({ x: 91, y: 0, z: 0, dx: 10, dy: 10, dz: 10 }, c)).toBe(false);
    expect(isInsideContainer({ x: 0, y: 51, z: 0, dx: 10, dy: 10, dz: 10 }, c)).toBe(false);
    expect(isInsideContainer({ x: 0, y: 0, z: 51, dx: 10, dy: 10, dz: 10 }, c)).toBe(false);
  });

  it('computes XZ overlap area and 75% support threshold including multi-box bridges', () => {
    expect(overlapAreaXZ(0, 0, 10, 10, 5, 5, 10, 10)).toBe(25);
    expect(overlapAreaXZ(0, 0, 10, 10, 10, 0, 10, 10)).toBe(0);

    // Floor support
    expect(evaluateSupport({ x: 0, y: 0, z: 0, dx: 20, dy: 10, dz: 20 }, []).supported).toBe(true);

    // Single support: 74% fails, 75% passes
    const base = makePlacement({ x: 0, y: 0, z: 0, dx: 20, dy: 10, dz: 20 });
    expect(evaluateSupport({ x: 0, y: 10, z: 0, dx: 20, dy: 10, dz: 20 }, [base]).supported).toBe(true);
    expect(evaluateSupport({ x: 5, y: 10, z: 0, dx: 20, dy: 10, dz: 20 }, [base]).supported).toBe(true); // 15/20 = 75%
    expect(evaluateSupport({ x: 5.2, y: 10, z: 0, dx: 20, dy: 10, dz: 20 }, [base]).supported).toBe(false); // 14.8/20 = 74%

    // Multi-box bridge support (2 supports each giving 50%)
    const left = makePlacement({ instanceId: 'l', x: 0, y: 0, z: 0, dx: 10, dy: 10, dz: 20 });
    const right = makePlacement({ instanceId: 'r', x: 10, y: 0, z: 0, dx: 10, dy: 10, dz: 20 });
    const bridge = evaluateSupport({ x: 0, y: 10, z: 0, dx: 20, dy: 10, dz: 20 }, [left, right]);
    expect(bridge.supported).toBe(true);
    expect(bridge.supportRatio).toBeCloseTo(1, 5);
    expect(bridge.supportingBoxes).toHaveLength(2);
  });

  it('finds drop Y beneath a point across stacked boxes', () => {
    const boxes = [
      makePlacement({ instanceId: 'a', x: 0, y: 0, z: 0, dx: 20, dy: 15, dz: 20 }),
      makePlacement({ instanceId: 'b', x: 0, y: 15, z: 0, dx: 10, dy: 12, dz: 10 }),
    ];
    expect(findDropYAt(5, 5, boxes)).toBe(27);
    expect(findDropYAt(15, 15, boxes)).toBe(15);
    expect(findDropYAt(25, 5, boxes)).toBe(0);
  });
});
