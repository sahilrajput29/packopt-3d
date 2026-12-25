import React, { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { runPackingBenchmark } from '../engine/benchmark';
import { BenchmarkRow, ContainerSpec } from '../engine/types';

interface BenchmarkPanelProps {
  containers: ContainerSpec[];
}

export const BenchmarkPanel: React.FC<BenchmarkPanelProps> = ({ containers }) => {
  const [seedTick, setSeedTick] = useState(0);

  const rows: BenchmarkRow[] = useMemo(() => {
    void seedTick;
    return runPackingBenchmark([10, 50, 200], containers);
  }, [containers, seedTick]);

  const sizes = [10, 50, 200];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="section-bar">
        <span className="section-heading">FFD vs LAFF Benchmarks</span>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setSeedTick((t) => t + 1)}
        >
          <RefreshCw size={12} /> Re-run
        </button>
      </div>

      {sizes.map((size) => {
        const pair = rows.filter((r) => r.itemCount === size);
        const ffd = pair.find((r) => r.algorithm === 'FFD');
        const laff = pair.find((r) => r.algorithm === 'LAFF');
        if (!ffd || !laff) return null;

        const maxMs = Math.max(ffd.executionTimeMs, laff.executionTimeMs, 0.1);
        const winner =
          ffd.volumeUtilisationPct > laff.volumeUtilisationPct
            ? 'FFD'
            : laff.volumeUtilisationPct > ffd.volumeUtilisationPct
            ? 'LAFF'
            : 'TIE';

        return (
          <div key={size} className="bench-group">
            <div className="section-bar">
              <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                {size}-Item Order
              </span>
              <span className="chip chip-success">
                {winner === 'TIE' ? 'Tie' : `${winner} denser`}
              </span>
            </div>

            {[ffd, laff].map((r) => {
              const color = r.algorithm === 'FFD' ? 'var(--primary)' : 'var(--text)';
              return (
                <div key={r.algorithm} className="bench-bar-row">
                  <div className="bench-bar-meta">
                    <span style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                      {r.algorithm}
                      <span className={`chip ${r.allValid ? 'chip-success' : 'chip-danger'}`}>
                        {r.allValid ? 'PASS' : 'FAIL'}
                      </span>
                    </span>
                    <span className="mono" style={{ fontSize: 11 }}>
                      {r.volumeUtilisationPct.toFixed(1)}% · {r.containersUsed} bin
                      {r.containersUsed > 1 ? 's' : ''} · {r.executionTimeMs.toFixed(1)} ms
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${r.volumeUtilisationPct}%`, background: color }}
                    />
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }} className="mono">
                    Runtime rel: {Math.round((r.executionTimeMs / maxMs) * 100)}%
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};
