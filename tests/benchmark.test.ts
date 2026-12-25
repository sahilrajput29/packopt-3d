import { describe, expect, it } from 'vitest';
import { runPackingBenchmark } from '../src/engine/benchmark';

describe('Heuristic Benchmarks (10 / 50 / 200 items)', () => {
  it('runs FFD and LAFF across 10, 50, and 200-item simulated orders with 100% valid containers', () => {
    const rows = runPackingBenchmark([10, 50, 200]);
    expect(rows).toHaveLength(6);

    for (const row of rows) {
      expect(row.itemsPlaced).toBe(row.itemCount);
      expect(row.unplacedCount).toBe(0);
      expect(row.allValid).toBe(true);
      expect(row.volumeUtilisationPct).toBeGreaterThan(20);
      expect(row.executionTimeMs).toBeGreaterThanOrEqual(0);
    }
  });
});
