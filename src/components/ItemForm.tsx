import React, { useRef, useState } from 'react';
import {
  Download,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { itemsToCSV, parseItemsCSV } from '../engine/presets';
import { ItemSpec } from '../engine/types';

interface ItemFormProps {
  items: ItemSpec[];
  onChange: (items: ItemSpec[]) => void;
  highlightedItemId: string | null;
  onHighlightItem: (id: string | null) => void;
  onNotify: (msg: string) => void;
}

const SWATCHES = [
  '#2563eb',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#f97316',
  '#ef4444',
];

const EMPTY_DRAFT = {
  name: '',
  length: 30,
  width: 25,
  height: 20,
  weight: 5,
  quantity: 1,
  fragile: false,
  keepUpright: true,
  heavyBase: false,
  allowRotation: true,
  color: SWATCHES[0],
};

export const ItemForm: React.FC<ItemFormProps> = ({
  items,
  onChange,
  highlightedItemId,
  onHighlightItem,
  onNotify,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState(EMPTY_DRAFT);

  const openAdd = () => {
    setEditingId(null);
    setDraft({
      ...EMPTY_DRAFT,
      name: `Box SKU ${items.length + 1}`,
      color: SWATCHES[items.length % SWATCHES.length],
    });
    setEditorOpen(true);
  };

  const openEdit = (item: ItemSpec) => {
    setEditingId(item.id);
    setDraft({
      name: item.name,
      length: item.length,
      width: item.width,
      height: item.height,
      weight: item.weight,
      quantity: item.quantity,
      fragile: item.fragile,
      keepUpright: item.keepUpright,
      heavyBase: item.heavyBase,
      allowRotation: item.allowRotation,
      color: item.color || SWATCHES[0],
    });
    setEditorOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !draft.name.trim() ||
      draft.length <= 0 ||
      draft.width <= 0 ||
      draft.height <= 0 ||
      draft.weight <= 0 ||
      draft.quantity < 1
    ) {
      return;
    }

    if (editingId) {
      onChange(
        items.map((it) =>
          it.id === editingId
            ? {
                ...it,
                ...draft,
                name: draft.name.trim(),
                quantity: Math.floor(Number(draft.quantity)),
              }
            : it
        )
      );
      onNotify(`Updated "${draft.name.trim()}"`);
    } else {
      const next: ItemSpec = {
        id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...draft,
        name: draft.name.trim(),
        quantity: Math.floor(Number(draft.quantity)),
      };
      onChange([next, ...items]);
      onNotify(`Added "${next.name}"`);
    }

    setEditorOpen(false);
    setEditingId(null);
  };

  const handleQtyDelta = (id: string, delta: number) => {
    onChange(
      items
        .map((i) => (i.id === id ? { ...i, quantity: Math.max(0, i.quantity + delta) } : i))
        .filter((i) => i.quantity > 0)
    );
  };

  const handleDelete = (item: ItemSpec) => {
    onChange(items.filter((i) => i.id !== item.id));
    if (highlightedItemId === item.id) {
      onHighlightItem(null);
    }
    if (editingId === item.id) {
      setEditorOpen(false);
      setEditingId(null);
    }
    onNotify(`Removed "${item.name}"`);
  };

  const handleCSVUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseItemsCSV(text);
    if (parsed.length > 0) {
      onChange(parsed);
      onNotify(`Imported ${parsed.length} SKUs from CSV`);
    } else {
      onNotify('No valid rows found in CSV');
    }
    e.target.value = '';
  };

  const handleCSVDownload = () => {
    const blob = new Blob([itemsToCSV(items)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'packaging-order.csv';
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Exported packaging-order.csv');
  };

  const totalUnits = items.reduce((s, i) => s + i.quantity, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="section-bar">
        <span className="section-heading">
          {items.length} SKUs · {totalUnits} units
        </span>
        <div style={{ display: 'flex', gap: 5 }}>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            style={{ display: 'none' }}
            onChange={handleCSVUpload}
          />
          <button
            type="button"
            className="btn btn-sm btn-icon"
            onClick={() => fileRef.current?.click()}
            title="Import CSV"
            aria-label="Import items CSV"
          >
            <Upload size={13} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-icon"
            onClick={handleCSVDownload}
            title="Export CSV"
            aria-label="Export items CSV"
            disabled={items.length === 0}
          >
            <Download size={13} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={editorOpen && !editingId ? () => setEditorOpen(false) : openAdd}
          >
            <Plus size={13} /> Add Item
          </button>
        </div>
      </div>

      {/* Collapsible Add / Edit Card */}
      {editorOpen && (
        <form className="editor-card" onSubmit={handleSubmit}>
          <div className="section-bar">
            <span style={{ fontSize: 12, fontWeight: 600 }}>
              {editingId ? 'Edit Item' : 'New Order Item'}
            </span>
            <button
              type="button"
              className="btn btn-sm btn-icon btn-ghost"
              onClick={() => setEditorOpen(false)}
              aria-label="Close item form"
            >
              <X size={13} />
            </button>
          </div>

          <div className="grid-2">
            <div className="field">
              <label>Name</label>
              <input
                className="input"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="e.g. Tool kit"
                autoFocus
              />
            </div>
            <div className="field">
              <label>Quantity</label>
              <input
                className="input mono"
                type="number"
                min={1}
                value={draft.quantity}
                onChange={(e) => setDraft({ ...draft, quantity: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="grid-4">
            <div className="field">
              <label>L (cm)</label>
              <input
                className="input mono"
                type="number"
                min={1}
                step="0.5"
                value={draft.length}
                onChange={(e) => setDraft({ ...draft, length: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>W (cm)</label>
              <input
                className="input mono"
                type="number"
                min={1}
                step="0.5"
                value={draft.width}
                onChange={(e) => setDraft({ ...draft, width: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>H (cm)</label>
              <input
                className="input mono"
                type="number"
                min={1}
                step="0.5"
                value={draft.height}
                onChange={(e) => setDraft({ ...draft, height: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>kg</label>
              <input
                className="input mono"
                type="number"
                min={0.1}
                step="0.1"
                value={draft.weight}
                onChange={(e) => setDraft({ ...draft, weight: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="field">
            <label>Handling Rules</label>
            <div className="rule-pills">
              <button
                type="button"
                className={`rule-pill ${draft.heavyBase ? 'active-blue' : ''}`}
                onClick={() => setDraft({ ...draft, heavyBase: !draft.heavyBase })}
              >
                Heavy Base
              </button>
              <button
                type="button"
                className={`rule-pill ${draft.keepUpright ? 'active-green' : ''}`}
                onClick={() => setDraft({ ...draft, keepUpright: !draft.keepUpright })}
              >
                Keep Upright
              </button>
              <button
                type="button"
                className={`rule-pill ${draft.fragile ? 'active-amber' : ''}`}
                onClick={() => setDraft({ ...draft, fragile: !draft.fragile })}
              >
                Fragile
              </button>
              <button
                type="button"
                className={`rule-pill ${!draft.allowRotation ? 'active-red' : ''}`}
                onClick={() => setDraft({ ...draft, allowRotation: !draft.allowRotation })}
              >
                Lock Rotation
              </button>
            </div>
          </div>

          <div className="field">
            <label>Color</label>
            <div className="swatch-row">
              {SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`swatch ${draft.color === c ? 'active' : ''}`}
                  style={{ background: c }}
                  onClick={() => setDraft({ ...draft, color: c })}
                  aria-label={`Select color ${c}`}
                />
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
            <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
              {editingId ? 'Save Changes' : 'Add to Order'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setEditorOpen(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* SKU List */}
      {items.length === 0 ? (
        <div className="stat-card" style={{ textAlign: 'center', padding: 20 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>Empty order</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 10 }}>
            Add items manually or import a CSV order file.
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={openAdd}>
            <Plus size={12} /> Add First Item
          </button>
        </div>
      ) : (
        <div className="sku-list">
          {items.map((item) => {
            const isHi = highlightedItemId === item.id;
            return (
              <div
                key={item.id}
                className={`sku-card ${isHi ? 'highlighted' : ''}`}
                onMouseEnter={() => onHighlightItem(item.id)}
                onMouseLeave={() => onHighlightItem(null)}
              >
                <div className="sku-top">
                  <div className="sku-identity">
                    <span
                      className="sku-swatch"
                      style={{ background: item.color || '#3b82f6' }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div className="sku-name" title={item.name}>
                        {item.name}
                      </div>
                      <div className="sku-dims">
                        {item.length}×{item.width}×{item.height} cm · {item.weight} kg
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-icon btn-ghost"
                      onClick={() => openEdit(item)}
                      title="Edit item"
                      aria-label={`Edit ${item.name}`}
                    >
                      <Pencil size={12} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-icon btn-danger-ghost"
                      onClick={() => handleDelete(item)}
                      title="Delete item"
                      aria-label={`Delete ${item.name}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                <div className="sku-bottom">
                  <div className="sku-tags">
                    {item.heavyBase && <span className="chip chip-accent">Base</span>}
                    {item.keepUpright && <span className="chip chip-success">Upright</span>}
                    {item.fragile && <span className="chip chip-warning">Fragile</span>}
                    {!item.allowRotation && <span className="chip chip-danger">Locked</span>}
                  </div>
                  <div className="qty-stepper" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() => handleQtyDelta(item.id, -1)}
                      aria-label={`Decrease quantity of ${item.name}`}
                    >
                      −
                    </button>
                    <span className="qty-val">{item.quantity}</span>
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() => handleQtyDelta(item.id, 1)}
                      aria-label={`Increase quantity of ${item.name}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
