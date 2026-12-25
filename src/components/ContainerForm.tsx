import React, { useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { ContainerSpec } from '../engine/types';

interface ContainerFormProps {
  containers: ContainerSpec[];
  activeContainerId: string | null;
  autoSelectSmallest: boolean;
  selectedContainerId: string;
  onChangeContainers: (containers: ContainerSpec[]) => void;
  onChangeSelectionMode: (autoSmallest: boolean, selectedId: string) => void;
  onNotify: (msg: string) => void;
}

export const ContainerForm: React.FC<ContainerFormProps> = ({
  containers,
  activeContainerId,
  autoSelectSmallest,
  selectedContainerId,
  onChangeContainers,
  onChangeSelectionMode,
  onNotify,
}) => {
  const [editorOpen, setEditorOpen] = useState(false);
  const [label, setLabel] = useState('Custom Crate');
  const [length, setLength] = useState(80);
  const [width, setWidth] = useState(50);
  const [height, setHeight] = useState(50);
  const [maxWeight, setMaxWeight] = useState(60);

  const maxVol = Math.max(
    1,
    ...containers.map((c) => c.length * c.width * c.height)
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || length <= 0 || width <= 0 || height <= 0 || maxWeight <= 0) return;
    const next: ContainerSpec = {
      id: `ctn-${Date.now()}`,
      name: `${label.trim()} (${length}×${width}×${height})`,
      length: Number(length),
      width: Number(width),
      height: Number(height),
      maxWeight: Number(maxWeight),
    };
    onChangeContainers([...containers, next]);
    setEditorOpen(false);
    onNotify(`Added container "${label.trim()}"`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="mode-toggle-card">
        <div>
          <div style={{ fontSize: 12, fontWeight: 600 }}>Auto-select smallest fit</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>
            Picks the tightest carton for single-box orders
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={autoSelectSmallest}
          className={`toggle-switch ${autoSelectSmallest ? 'on' : ''}`}
          onClick={() => onChangeSelectionMode(!autoSelectSmallest, selectedContainerId)}
        >
          <span className="toggle-knob" />
        </button>
      </div>

      <div className="section-bar">
        <span className="section-heading">{containers.length} Container Sizes</span>
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => setEditorOpen((v) => !v)}
        >
          <Plus size={13} /> Add Size
        </button>
      </div>

      {editorOpen && (
        <form className="editor-card" onSubmit={handleAdd}>
          <div className="section-bar">
            <span style={{ fontSize: 12, fontWeight: 600 }}>New Container Size</span>
            <button
              type="button"
              className="btn btn-sm btn-icon btn-ghost"
              onClick={() => setEditorOpen(false)}
              aria-label="Close container form"
            >
              <X size={13} />
            </button>
          </div>
          <div className="field">
            <label>Label</label>
            <input
              className="input"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
          <div className="grid-4">
            <div className="field">
              <label>L</label>
              <input
                className="input mono"
                type="number"
                min={1}
                value={length}
                onChange={(e) => setLength(Number(e.target.value))}
              />
            </div>
            <div className="field">
              <label>W</label>
              <input
                className="input mono"
                type="number"
                min={1}
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
              />
            </div>
            <div className="field">
              <label>H</label>
              <input
                className="input mono"
                type="number"
                min={1}
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
              />
            </div>
            <div className="field">
              <label>Max kg</label>
              <input
                className="input mono"
                type="number"
                min={1}
                value={maxWeight}
                onChange={(e) => setMaxWeight(Number(e.target.value))}
              />
            </div>
          </div>
          <button type="submit" className="btn btn-primary">
            Add Container
          </button>
        </form>
      )}

      <div className="sku-list">
        {containers.map((c) => {
          const vol = c.length * c.width * c.height;
          const pct = (vol / maxVol) * 100;
          const isChosen = c.id === activeContainerId;
          const isManualSelected = !autoSelectSmallest && c.id === selectedContainerId;

          return (
            <div
              key={c.id}
              className={`container-card ${isChosen || isManualSelected ? 'active' : ''}`}
              onClick={() => onChangeSelectionMode(false, c.id)}
              title="Click to force-pack into this container"
            >
              <div className="sku-top">
                <div style={{ minWidth: 0 }}>
                  <div className="sku-name" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>{c.name.replace(/\s*\(.*\)$/, '')}</span>
                    {isChosen && (
                      <span className="chip chip-accent">
                        <Check size={10} /> In Use
                      </span>
                    )}
                  </div>
                  <div className="sku-dims">
                    {c.length}×{c.width}×{c.height} cm · Max {c.maxWeight} kg
                  </div>
                </div>
                {containers.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-sm btn-icon btn-danger-ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      onChangeContainers(containers.filter((x) => x.id !== c.id));
                      onNotify(`Removed "${c.name}"`);
                    }}
                    aria-label={`Remove ${c.name}`}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
              <div className="vol-track">
                <div className="vol-fill" style={{ width: `${Math.max(8, pct)}%` }} />
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }} className="mono">
                {(vol / 1000).toFixed(0)} L capacity
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
