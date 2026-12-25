import { packOrder } from './packers';
import { DEFAULT_CONTAINERS } from './presets';
import { BenchmarkRow, ContainerSpec, ItemSpec, PackingAlgorithm } from './types';

function mulberry32(seed: number) {
  let a = seed;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateSyntheticOrder(itemCount: number, seed = 42): ItemSpec[] {
  const rand = mulberry32(seed + itemCount);
  const items: ItemSpec[] = [];

  for (let i = 0; i < itemCount; i++) {
    const roll = rand();
    const isHeavy = roll < 0.25;
    const isFragile = !isHeavy && roll > 0.8;

    const length = Math.round(15 + rand() * 35); // 15..50 cm
    const width = Math.round(12 + rand() * 28); // 12..40 cm
    const height = Math.round(10 + rand() * 22); // 10..32 cm
    const weight = Number(
      (isHeavy ? 10 + rand() * 14 : isFragile ? 1 + rand() * 4 : 2 + rand() * 7).toFixed(1)
    );

    items.push({
      id: `sim-${itemCount}-${i + 1}`,
      name: isHeavy
        ? `Heavy SKU ${i + 1}`
        : isFragile
        ? `Fragile SKU ${i + 1}`
        : `Parcel SKU ${i + 1}`,
      length,
      width,
      height,
      weight,
      quantity: 1,
      fragile: isFragile,
      keepUpright: isHeavy || isFragile || rand() > 0.4,
      heavyBase: isHeavy,
      allowRotation: true,
    });
  }

  return items;
}

export function runPackingBenchmark(
  sizes: number[] = [10, 50, 200],
  containers: ContainerSpec[] = DEFAULT_CONTAINERS
): BenchmarkRow[] {
  const algorithms: PackingAlgorithm[] = ['FFD', 'LAFF'];
  const rows: BenchmarkRow[] = [];

  for (const count of sizes) {
    const order = generateSyntheticOrder(count);
    for (const algorithm of algorithms) {
      const result = packOrder(order, containers, {
        algorithm,
        autoSelectSmallest: true,
      });

      rows.push({
        itemCount: count,
        algorithm,
        volumeUtilisationPct: Number(result.overallUtilisationPct.toFixed(1)),
        containersUsed: result.containers.length,
        itemsPlaced: result.totalItemsPlaced,
        unplacedCount: result.unplacedItems.length,
        executionTimeMs: Number(result.executionTimeMs.toFixed(2)),
        allValid: result.containers.every((c) => c.validation.valid),
      });
    }
  }

  return rows;
}
