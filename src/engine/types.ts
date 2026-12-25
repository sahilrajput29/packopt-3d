export interface ItemSpec {
  id: string;
  name: string;
  length: number; // cm (X axis when upright)
  width: number; // cm (Z axis when upright)
  height: number; // cm (Y axis when upright)
  weight: number; // kg per unit
  quantity: number;
  fragile: boolean;
  keepUpright: boolean;
  heavyBase: boolean;
  allowRotation: boolean;
  color?: string;
}

export interface ItemInstance {
  instanceId: string;
  itemId: string;
  instanceIndex: number;
  name: string;
  length: number;
  width: number;
  height: number;
  weight: number;
  fragile: boolean;
  keepUpright: boolean;
  heavyBase: boolean;
  allowRotation: boolean;
  color: string;
}

export interface ContainerSpec {
  id: string;
  name: string;
  length: number; // cm (X)
  width: number; // cm (Z)
  height: number; // cm (Y)
  maxWeight: number; // kg
}

export type PackingAlgorithm = 'FFD' | 'LAFF';

export type PlacementLayer = 'base' | 'middle' | 'top';

export interface Placement {
  instanceId: string;
  itemId: string;
  instanceIndex: number;
  name: string;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  weight: number;
  fragile: boolean;
  keepUpright: boolean;
  heavyBase: boolean;
  allowRotation: boolean;
  layer: PlacementLayer;
  stepOrder: number;
  color: string;
}

export interface UnplacedItem {
  instanceId: string;
  itemId: string;
  name: string;
  dimensions: string;
  weight: number;
  reason: string;
}

export interface ValidationIssue {
  code:
    | 'OVERLAP'
    | 'OUT_OF_BOUNDS'
    | 'FLOATING'
    | 'FRAGILE_LOAD'
    | 'WEIGHT_EXCEEDED';
  message: string;
  affectedIds: string[];
}

export interface ValidationReport {
  valid: boolean;
  overlapCount: number;
  outOfBoundsCount: number;
  floatingCount: number;
  fragileViolationCount: number;
  weightExceeded: boolean;
  issues: ValidationIssue[];
}

export interface CenterOfGravity {
  x: number;
  y: number;
  z: number;
  normalizedY: number; // 0..1 relative to container height
}

export interface ContainerPlan {
  containerIndex: number;
  container: ContainerSpec;
  placements: Placement[];
  usedVolume: number;
  totalVolume: number;
  unusedVolume: number;
  volumeUtilisationPct: number;
  totalWeight: number;
  centerOfGravity: CenterOfGravity;
  validation: ValidationReport;
}

export interface PackingResult {
  algorithm: PackingAlgorithm;
  selectionMode: 'auto-smallest' | 'selected-container';
  containers: ContainerPlan[];
  unplacedItems: UnplacedItem[];
  totalItemsRequested: number;
  totalItemsPlaced: number;
  overallUtilisationPct: number;
  executionTimeMs: number;
}

export interface BenchmarkRow {
  itemCount: number;
  algorithm: PackingAlgorithm;
  volumeUtilisationPct: number;
  containersUsed: number;
  itemsPlaced: number;
  unplacedCount: number;
  executionTimeMs: number;
  allValid: boolean;
}
