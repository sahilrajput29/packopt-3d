import {
  boxesOverlap3D,
  EPS,
  evaluateSupport,
  isInsideContainer,
} from './geometry';
import { ContainerPlan, ValidationIssue, ValidationReport } from './types';

/**
 * Independently verifies a ContainerPlan against all geometric, stability,
 * fragile-load, and weight-limit invariants.
 */
export function validateContainerPlan(plan: ContainerPlan): ValidationReport {
  const { placements, container } = plan;
  const issues: ValidationIssue[] = [];

  let overlapCount = 0;
  let outOfBoundsCount = 0;
  let floatingCount = 0;
  let fragileViolationCount = 0;

  // 1. Container boundaries
  for (const p of placements) {
    if (!isInsideContainer(p, container)) {
      outOfBoundsCount++;
      issues.push({
        code: 'OUT_OF_BOUNDS',
        message: `${p.name} (${p.instanceId}) extends outside container bounds`,
        affectedIds: [p.instanceId],
      });
    }
  }

  // 2. Pairwise non-overlapping AABB checks
  for (let i = 0; i < placements.length; i++) {
    for (let j = i + 1; j < placements.length; j++) {
      if (boxesOverlap3D(placements[i], placements[j])) {
        overlapCount++;
        issues.push({
          code: 'OVERLAP',
          message: `${placements[i].instanceId} overlaps with ${placements[j].instanceId}`,
          affectedIds: [placements[i].instanceId, placements[j].instanceId],
        });
      }
    }
  }

  // 3. Support & fragile checks
  for (const p of placements) {
    if (p.y <= EPS) continue;
    const support = evaluateSupport(p, placements);
    if (!support.supported) {
      floatingCount++;
      issues.push({
        code: 'FLOATING',
        message: `${p.name} (${p.instanceId}) has insufficient support (${Math.round(
          support.supportRatio * 100
        )}%)`,
        affectedIds: [p.instanceId],
      });
    }
    for (const sup of support.supportingBoxes) {
      if (sup.fragile) {
        fragileViolationCount++;
        issues.push({
          code: 'FRAGILE_LOAD',
          message: `${p.instanceId} is stacked on fragile item ${sup.instanceId}`,
          affectedIds: [p.instanceId, sup.instanceId],
        });
      }
    }
  }

  // 4. Weight limit
  const totalWeight = placements.reduce((sum, p) => sum + p.weight, 0);
  const weightExceeded = totalWeight > container.maxWeight + EPS;
  if (weightExceeded) {
    issues.push({
      code: 'WEIGHT_EXCEEDED',
      message: `Total weight ${totalWeight.toFixed(1)} kg exceeds limit ${container.maxWeight} kg`,
      affectedIds: placements.map((p) => p.instanceId),
    });
  }

  return {
    valid:
      overlapCount === 0 &&
      outOfBoundsCount === 0 &&
      floatingCount === 0 &&
      fragileViolationCount === 0 &&
      !weightExceeded,
    overlapCount,
    outOfBoundsCount,
    floatingCount,
    fragileViolationCount,
    weightExceeded,
    issues,
  };
}
