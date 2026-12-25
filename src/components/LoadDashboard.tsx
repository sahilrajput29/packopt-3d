import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Download,
  Printer,
  Scale,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { evaluateSupport } from '../engine/geometry';
import { ContainerPlan, PackingResult, Placement } from '../engine/types';

interface LoadDashboardProps {
  mode: 'overview' | 'sequence';
  result: PackingResult;
  activeContainerIdx: number;
  visibleStep: number;
  onChangeStep: (step: number) => void;
  selectedInstanceId: string | null;
  onSelectPlacement: (p: Placement | null) => void;
  onNotify: (msg: string) => void;
}

export const LoadDashboard: React.FC<LoadDashboardProps> = ({
  mode,
  result,
  activeContainerIdx,
  visibleStep,
  onChangeStep,
  selectedInstanceId,
  onSelectPlacement,
  onNotify,
}) => {
  const plan: ContainerPlan | null = result.containers[activeContainerIdx] ?? null;

  const selectedBox = plan?.placements.find((p) => p.instanceId === selectedInstanceId) ?? null;

  const supportInfo =
    plan && selectedBox ? evaluateSupport(selectedBox, plan.placements) : null;

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(result, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `packing-plan-${result.algorithm.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Exported packing plan JSON');
  };

  if (mode === 'sequence') {
    if (!plan) {
      return (
        <div className="stat-card" style={{ textAlign: 'center', padding: 20 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            No placements to sequence yet.
          </div>
        </div>
      );
    }

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-bar">
          <span className="section-heading">
            Bottom-Up Load Order · {plan.placements.length} steps
          </span>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => onChangeStep(plan.placements.length)}
          >
            Show all
          </button>
        </div>

        <div className="seq-list">
          {plan.placements.map((p) => {
            const isSel = p.instanceId === selectedInstanceId;
            const isFuture = p.stepOrder > visibleStep;
            return (
              <button
                key={p.instanceId}
                type="button"
                className={`seq-item ${isSel ? 'selected' : ''} ${isFuture ? 'future' : ''}`}
                onClick={() => {
                  onSelectPlacement(isSel ? null : p);
                  if (p.stepOrder > visibleStep) {
                    onChangeStep(p.stepOrder);
                  }
                }}
              >
                <span className="seq-num">{p.stepOrder}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="sku-name" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      className="sku-swatch"
                      style={{ background: p.color, width: 9, height: 9, marginTop: 0 }}
                    />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {p.name}
                    </span>
                  </div>
                  <div className="sku-dims">
                    {p.dx}×{p.dz}×{p.dy} · ({p.x},{p.y},{p.z})
                  </div>
                </div>
                <span
                  className={`chip ${
                    p.layer === 'base'
                      ? 'chip-accent'
                      : p.layer === 'top'
                      ? 'chip-warning'
                      : 'chip-success'
                  }`}
                >
                  {p.layer}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Overview mode
  const weightPct = plan
    ? Math.min(100, (plan.totalWeight / Math.max(1, plan.container.maxWeight)) * 100)
    : 0;
  const cogPct = plan ? Math.min(100, plan.centerOfGravity.normalizedY * 100) : 0;
  const cogLabel = cogPct <= 40 ? 'Low · Stable' : cogPct <= 60 ? 'Balanced' : 'High';

  const checkRows = plan
    ? [
        { label: 'Container bounds', ok: plan.validation.outOfBoundsCount === 0 },
        { label: 'Zero box overlaps', ok: plan.validation.overlapCount === 0 },
        { label: 'Support ≥ 75% (no float)', ok: plan.validation.floatingCount === 0 },
        { label: 'Fragile top protection', ok: plan.validation.fragileViolationCount === 0 },
        { label: 'Within max weight limit', ok: !plan.validation.weightExceeded },
      ]
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
      {/* Unplaced items warning */}
      {result.unplacedItems.length > 0 && (
        <div className="alert-danger">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: 'var(--danger)' }}>
            <AlertTriangle size={14} />
            {result.unplacedItems.length} unplaced item
            {result.unplacedItems.length > 1 ? 's' : ''}
          </div>
          {result.unplacedItems.slice(0, 4).map((u) => (
            <div key={u.instanceId} style={{ color: 'var(--text-secondary)', fontSize: 11 }}>
              <strong style={{ color: 'var(--text)' }}>{u.name}</strong> ({u.dimensions}) —{' '}
              {u.reason}
            </div>
          ))}
        </div>
      )}

      {plan && (
        <>
          {/* Rating-Display inspired Hero Utilisation Card */}
          <div className="hero-rating-card">
            <span className="chip-pill-float">
              {plan.validation.valid ? '★ Verified safe load' : '⚠ Check issues below'}
            </span>
            <div className="hero-rating-value">
              {plan.volumeUtilisationPct.toFixed(1)}
              <span className="hero-rating-unit">%</span>
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              {plan.container.name.replace(/\s*\(.*\)$/, '')} ·{' '}
              <span className="mono">
                {plan.container.length}×{plan.container.width}×{plan.container.height} cm
              </span>
            </div>
            <div className="progress-track" style={{ height: 5 }}>
              <div
                className="progress-fill"
                style={{
                  width: `${Math.min(100, plan.volumeUtilisationPct)}%`,
                  background: 'var(--primary)',
                }}
              />
            </div>
            <div className="hero-rating-meta">
              <div>
                <div className="hero-stat-num">
                  {result.totalItemsPlaced}/{result.totalItemsRequested}
                </div>
                <div className="hero-stat-lbl">Placed</div>
              </div>
              <div>
                <div className="hero-stat-num">
                  {(plan.unusedVolume / 1000).toFixed(1)} L
                </div>
                <div className="hero-stat-lbl">Free Space</div>
              </div>
              <div>
                <div className="hero-stat-num">
                  {result.executionTimeMs.toFixed(1)} ms
                </div>
                <div className="hero-stat-lbl">Solve Time</div>
              </div>
            </div>
          </div>

          {/* Selected Box Inspector */}
          {selectedBox && (
            <div className="inspector-box-card">
              <div className="section-bar">
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                  <span
                    className="sku-swatch"
                    style={{ background: selectedBox.color, marginTop: 0 }}
                  />
                  <span style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {selectedBox.name}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-icon btn-ghost"
                  onClick={() => onSelectPlacement(null)}
                  aria-label="Clear selection"
                >
                  <X size={13} />
                </button>
              </div>
              <div className="inspector-kv">
                <div className="kv-cell">
                  <div className="kv-k">Step / Layer</div>
                  <div className="kv-v">
                    #{selectedBox.stepOrder} · {selectedBox.layer}
                  </div>
                </div>
                <div className="kv-cell">
                  <div className="kv-k">Weight</div>
                  <div className="kv-v">{selectedBox.weight} kg</div>
                </div>
                <div className="kv-cell">
                  <div className="kv-k">Oriented (L×W×H)</div>
                  <div className="kv-v">
                    {selectedBox.dx}×{selectedBox.dz}×{selectedBox.dy} cm
                  </div>
                </div>
                <div className="kv-cell">
                  <div className="kv-k">Origin (X, Y, Z)</div>
                  <div className="kv-v">
                    ({selectedBox.x}, {selectedBox.y}, {selectedBox.z})
                  </div>
                </div>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                Support:{' '}
                <strong className="mono">
                  {selectedBox.y === 0
                    ? '100% (Container floor)'
                    : `${Math.round((supportInfo?.supportRatio ?? 0) * 100)}% (${
                        supportInfo?.supportingBoxes.map((b) => b.name).join(', ') || 'None'
                      })`}
                </strong>
              </div>
            </div>
          )}

          {/* Weight & CoG Gauges */}
          <div className="stat-card">
            <div className="stat-row">
              <span className="stat-label">
                <Scale size={13} /> Weight Load
              </span>
              <span className="stat-val">
                {plan.totalWeight.toFixed(1)} / {plan.container.maxWeight} kg
              </span>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{
                  width: `${weightPct}%`,
                  background: weightPct > 90 ? 'var(--error)' : 'var(--text)',
                }}
              />
            </div>

            <div className="stat-row" style={{ marginTop: 6 }}>
              <span className="stat-label">
                <Compass size={13} /> Center of Gravity (Y)
              </span>
              <span className="chip chip-success">{cogLabel}</span>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{
                  width: `${cogPct}%`,
                  background: cogPct <= 60 ? 'var(--text)' : 'var(--primary)',
                }}
              />
            </div>
            <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
              CoG ({plan.centerOfGravity.x.toFixed(1)}, {plan.centerOfGravity.y.toFixed(1)},{' '}
              {plan.centerOfGravity.z.toFixed(1)}) cm · {cogPct.toFixed(0)}% height
            </div>
          </div>

          {/* Validator Checklist */}
          <div className="stat-card">
            <div className="section-bar" style={{ marginBottom: 2 }}>
              <span className="stat-label" style={{ fontWeight: 600, color: 'var(--text)' }}>
                <ShieldCheck size={14} /> Independent Validator
              </span>
              <span className={`chip ${plan.validation.valid ? 'chip-success' : 'chip-danger'}`}>
                {plan.validation.valid ? 'ALL PASS' : `${plan.validation.issues.length} ISSUES`}
              </span>
            </div>
            <div className="check-list">
              {checkRows.map((row) => (
                <div key={row.label} className="check-item">
                  <span className="check-item-left">
                    {row.ok ? (
                      <CheckCircle2 size={13} style={{ color: 'var(--success)' }} />
                    ) : (
                      <XCircle size={13} style={{ color: 'var(--danger)' }} />
                    )}
                    {row.label}
                  </span>
                  <span
                    className="mono"
                    style={{
                      fontSize: 10.5,
                      fontWeight: 600,
                      color: row.ok ? 'var(--success)' : 'var(--danger)',
                    }}
                  >
                    {row.ok ? 'OK' : 'FAIL'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Export Actions */}
          <div className="grid-2">
            <button type="button" className="btn" onClick={() => window.print()}>
              <Printer size={13} /> Print Sheet
            </button>
            <button type="button" className="btn" onClick={handleExportJSON}>
              <Download size={13} /> Export JSON
            </button>
          </div>
        </>
      )}

      {/* Keyboard shortcuts reference */}
      <div className="shortcut-bar">
        <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
          <kbd className="kbd">Space</kbd> Play
        </span>
        <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
          <kbd className="kbd">←</kbd> <kbd className="kbd">→</kbd> Step
        </span>
        <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
          <kbd className="kbd">1-4</kbd> Views
        </span>
        <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
          <kbd className="kbd">E</kbd> Explode
        </span>
      </div>
    </div>
  );
};
