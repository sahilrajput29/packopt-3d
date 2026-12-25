import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Boxes,
  CheckCircle2,
  Container,
  ListOrdered,
  Moon,
  Package,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { BenchmarkPanel } from './components/BenchmarkPanel';
import { ContainerForm } from './components/ContainerForm';
import { ItemForm } from './components/ItemForm';
import { LoadDashboard } from './components/LoadDashboard';
import { CameraPreset, Viewport3D } from './components/Viewport3D';
import { packOrder } from './engine/packers';
import { DEFAULT_CONTAINERS, ORDER_PRESETS } from './engine/presets';
import {
  ContainerSpec,
  ItemSpec,
  PackingAlgorithm,
  Placement,
} from './engine/types';

type LeftTab = 'items' | 'containers';
type RightTab = 'overview' | 'sequence' | 'benchmarks';

const SPEEDS = [0.5, 1, 2];

export default function App() {
  const initialPreset = ORDER_PRESETS[0];

  const [theme, setTheme] = useState<'dark' | 'light'>('light');
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftTab, setLeftTab] = useState<LeftTab>('items');
  const [rightTab, setRightTab] = useState<RightTab>('overview');

  const [presetId, setPresetId] = useState<string>(initialPreset.id);
  const [items, setItems] = useState<ItemSpec[]>(initialPreset.items);
  const [containers, setContainers] = useState<ContainerSpec[]>(DEFAULT_CONTAINERS);
  const [algorithm, setAlgorithm] = useState<PackingAlgorithm>('FFD');
  const [autoSelectSmallest, setAutoSelectSmallest] = useState(true);
  const [selectedContainerId, setSelectedContainerId] = useState('standard-crate');

  const [activeContainerIdx, setActiveContainerIdx] = useState(0);
  const [visibleStep, setVisibleStep] = useState(999);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(1);
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);
  const [cameraCommand, setCameraCommand] = useState<{
    preset: CameraPreset;
    nonce: number;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Sync theme attribute on <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const totalUnits = useMemo(
    () => items.reduce((sum, i) => sum + Math.max(0, i.quantity), 0),
    [items]
  );

  // Compute active algorithm & live comparison against alternate algorithm
  const ffdResult = useMemo(() => {
    if (algorithm !== 'FFD' && totalUnits > 120) return null;
    return packOrder(items, containers, {
      algorithm: 'FFD',
      autoSelectSmallest,
      selectedContainerId,
    });
  }, [items, containers, algorithm, autoSelectSmallest, selectedContainerId, totalUnits]);

  const laffResult = useMemo(() => {
    if (algorithm !== 'LAFF' && totalUnits > 120) return null;
    return packOrder(items, containers, {
      algorithm: 'LAFF',
      autoSelectSmallest,
      selectedContainerId,
    });
  }, [items, containers, algorithm, autoSelectSmallest, selectedContainerId, totalUnits]);

  const packingResult = (algorithm === 'FFD' ? ffdResult : laffResult)!;
  const activePlan = packingResult.containers[activeContainerIdx] ?? null;
  const maxStep = activePlan ? activePlan.placements.length : 0;

  useEffect(() => {
    if (activeContainerIdx >= packingResult.containers.length) {
      setActiveContainerIdx(0);
    }
    setIsPlaying(false);
    setSelectedInstanceId(null);
  }, [packingResult, activeContainerIdx]);

  useEffect(() => {
    setVisibleStep(maxStep);
    setIsPlaying(false);
  }, [maxStep, activeContainerIdx, algorithm, presetId]);

  const playbackSpeed = SPEEDS[speedIdx];

  useEffect(() => {
    if (!isPlaying) return;
    const intervalMs = Math.round(680 / playbackSpeed);
    const timer = window.setInterval(() => {
      setVisibleStep((prev) => {
        if (prev >= maxStep) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, maxStep, playbackSpeed]);

  const handleTogglePlay = useCallback(() => {
    if (maxStep === 0) return;
    setIsPlaying((prev) => {
      if (!prev && visibleStep >= maxStep) {
        setVisibleStep(0);
      }
      return !prev;
    });
  }, [maxStep, visibleStep]);

  const handleSelectPlacement = useCallback((p: Placement | null) => {
    setSelectedInstanceId(p ? p.instanceId : null);
    if (p) {
      setRightOpen(true);
    }
  }, []);

  const handleLoadPreset = (id: string) => {
    const found = ORDER_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPresetId(id);
    setItems(found.items);
    setContainers(found.containers);
    setActiveContainerIdx(0);
    setExplodeFactor(0);
    notify(`Loaded preset "${found.name}"`);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft') {
        setVisibleStep((s) => Math.max(0, s - 1));
      } else if (e.key === 'ArrowRight') {
        setVisibleStep((s) => Math.min(maxStep, s + 1));
      } else if (e.key === '1') {
        setCameraCommand({ preset: 'iso', nonce: Date.now() });
      } else if (e.key === '2') {
        setCameraCommand({ preset: 'front', nonce: Date.now() });
      } else if (e.key === '3') {
        setCameraCommand({ preset: 'top', nonce: Date.now() });
      } else if (e.key === '4') {
        setCameraCommand({ preset: 'side', nonce: Date.now() });
      } else if (e.key.toLowerCase() === 'e') {
        setExplodeFactor((v) => (v > 0.1 ? 0 : 0.65));
      } else if (e.key === 'Escape') {
        setSelectedInstanceId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, maxStep]);

  return (
    <>
      <div className="studio-shell">
        {/* Top Navigation — DESIGN.md white header + centered pill + Rausch orb */}
        <header className="studio-header">
          <div className="header-left">
            <button
              type="button"
              className="circle-icon-btn"
              onClick={() => setLeftOpen((v) => !v)}
              title={leftOpen ? 'Collapse left panel' : 'Open left panel'}
              aria-label="Toggle order sidebar"
            >
              <PanelLeft size={16} />
            </button>

            <div className="brand-lockup">
              <div className="brand-mark">
                <Boxes size={18} />
              </div>
              <div>
                <div className="brand-name">packopt</div>
                <div className="brand-sub">3D Container Studio</div>
              </div>
            </div>
          </div>

          <div className="header-center">
            <div className="nav-pill-bar" role="region" aria-label="Order and solver controls">
              <div className="nav-pill-seg">
                <select
                  className="preset-select-pill"
                  value={presetId}
                  onChange={(e) => handleLoadPreset(e.target.value)}
                  aria-label="Order preset"
                >
                  {ORDER_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <span className="nav-pill-divider" />

              <button
                type="button"
                className={`algo-seg ${algorithm === 'FFD' ? 'active' : ''}`}
                onClick={() => setAlgorithm('FFD')}
              >
                <span>FFD</span>
                {ffdResult && (
                  <span className="algo-pct">
                    {ffdResult.overallUtilisationPct.toFixed(1)}%
                  </span>
                )}
              </button>

              <span className="nav-pill-divider" />

              <button
                type="button"
                className={`algo-seg ${algorithm === 'LAFF' ? 'active' : ''}`}
                onClick={() => setAlgorithm('LAFF')}
              >
                <span>LAFF</span>
                {laffResult && (
                  <span className="algo-pct">
                    {laffResult.overallUtilisationPct.toFixed(1)}%
                  </span>
                )}
              </button>

              <button
                type="button"
                className="rausch-orb"
                onClick={handleTogglePlay}
                disabled={maxStep === 0}
                title={isPlaying ? 'Pause loading animation (Space)' : 'Animate loading order (Space)'}
                aria-label={isPlaying ? 'Pause loading animation' : 'Play loading animation'}
              >
                {isPlaying ? <Pause size={16} /> : <Play size={16} style={{ marginLeft: 2 }} />}
              </button>
            </div>
          </div>

          <div className="header-right">
            {activePlan && (
              <span
                className={`chip-pill-float ${activePlan.validation.valid ? '' : 'chip-danger'}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <ShieldCheck size={13} style={{ color: activePlan.validation.valid ? 'var(--text)' : 'var(--error)' }} />
                {activePlan.validation.valid ? 'Valid' : 'Issues'}
              </span>
            )}
            <button
              type="button"
              className="circle-icon-btn"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button
              type="button"
              className="circle-icon-btn"
              onClick={() => setRightOpen((v) => !v)}
              title={rightOpen ? 'Collapse inspector' : 'Open inspector'}
              aria-label="Toggle inspector sidebar"
            >
              <PanelRight size={16} />
            </button>
          </div>
        </header>

        {/* Main 3-Pane Studio Workspace */}
        <div className="studio-body">
          {/* Left Panel: Order Items & Containers */}
          <aside className={`side-panel left ${leftOpen ? '' : 'collapsed'}`}>
            <div className="panel-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={leftTab === 'items'}
                className={`panel-tab ${leftTab === 'items' ? 'active' : ''}`}
                onClick={() => setLeftTab('items')}
              >
                <Package size={13} />
                Order
                <span className="tab-count">{totalUnits}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={leftTab === 'containers'}
                className={`panel-tab ${leftTab === 'containers' ? 'active' : ''}`}
                onClick={() => setLeftTab('containers')}
              >
                <Container size={13} />
                Cartons
                <span className="tab-count">{containers.length}</span>
              </button>
            </div>

            <div className="panel-content">
              {leftTab === 'items' ? (
                <ItemForm
                  items={items}
                  onChange={setItems}
                  highlightedItemId={highlightedItemId}
                  onHighlightItem={setHighlightedItemId}
                  onNotify={notify}
                />
              ) : (
                <ContainerForm
                  containers={containers}
                  activeContainerId={activePlan?.container.id ?? null}
                  autoSelectSmallest={autoSelectSmallest}
                  selectedContainerId={selectedContainerId}
                  onChangeContainers={setContainers}
                  onChangeSelectionMode={(auto, id) => {
                    setAutoSelectSmallest(auto);
                    setSelectedContainerId(id);
                    notify(auto ? 'Auto-selecting smallest fit' : 'Using selected container');
                  }}
                  onNotify={notify}
                />
              )}
            </div>
          </aside>

          {/* Center Hero 3D Viewport */}
          <main className="stage-pane">
            <Viewport3D
              plan={activePlan}
              containers={packingResult.containers}
              activeContainerIdx={activeContainerIdx}
              onSelectContainerIdx={setActiveContainerIdx}
              visibleStep={Math.min(visibleStep, maxStep)}
              maxStep={maxStep}
              isPlaying={isPlaying}
              playbackSpeed={playbackSpeed}
              onChangeSpeed={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
              onChangeStep={setVisibleStep}
              onTogglePlay={handleTogglePlay}
              selectedInstanceId={selectedInstanceId}
              highlightedItemId={highlightedItemId}
              onSelectPlacement={handleSelectPlacement}
              theme={theme}
              explodeFactor={explodeFactor}
              onChangeExplode={setExplodeFactor}
              cameraCommand={cameraCommand}
            />
          </main>

          {/* Right Panel: Inspector, Loading Sequence & Benchmarks */}
          <aside className={`side-panel right ${rightOpen ? '' : 'collapsed'}`}>
            <div className="panel-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'overview'}
                className={`panel-tab ${rightTab === 'overview' ? 'active' : ''}`}
                onClick={() => setRightTab('overview')}
              >
                <ShieldCheck size={13} />
                Overview
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'sequence'}
                className={`panel-tab ${rightTab === 'sequence' ? 'active' : ''}`}
                onClick={() => setRightTab('sequence')}
              >
                <ListOrdered size={13} />
                Steps
                <span className="tab-count">{maxStep}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'benchmarks'}
                className={`panel-tab ${rightTab === 'benchmarks' ? 'active' : ''}`}
                onClick={() => setRightTab('benchmarks')}
              >
                <BarChart3 size={13} />
                Bench
              </button>
            </div>

            <div className="panel-content">
              {rightTab === 'benchmarks' ? (
                <BenchmarkPanel containers={containers} />
              ) : (
                <LoadDashboard
                  mode={rightTab}
                  result={packingResult}
                  activeContainerIdx={activeContainerIdx}
                  visibleStep={Math.min(visibleStep, maxStep)}
                  onChangeStep={setVisibleStep}
                  selectedInstanceId={selectedInstanceId}
                  onSelectPlacement={handleSelectPlacement}
                  onNotify={notify}
                />
              )}
            </div>
          </aside>
        </div>

        {/* Toast feedback */}
        {toast && (
          <div className="toast" role="status" aria-live="polite">
            <CheckCircle2 size={14} style={{ color: 'var(--success)' }} />
            {toast}
          </div>
        )}
      </div>

      {/* Clean Printable Warehouse Load Sheet */}
      {activePlan && (
        <div className="print-sheet">
          <h1 style={{ margin: 0, fontSize: 20 }}>
            PackOpt 3D — Warehouse Loading Sheet
          </h1>
          <p style={{ margin: '4px 0 12px', color: '#475569', fontSize: 13 }}>
            Container: <strong>{activePlan.container.name}</strong> · Heuristic:{' '}
            <strong>{packingResult.algorithm}</strong> · Volume Utilisation:{' '}
            <strong>{activePlan.volumeUtilisationPct.toFixed(1)}%</strong> · Total Weight:{' '}
            <strong>
              {activePlan.totalWeight.toFixed(1)} / {activePlan.container.maxWeight} kg
            </strong>{' '}
            · Validator:{' '}
            <strong>{activePlan.validation.valid ? 'ALL PASS' : 'ISSUES FOUND'}</strong>
          </p>
          <table>
            <thead>
              <tr>
                <th>Step</th>
                <th>Item</th>
                <th>Layer</th>
                <th>Oriented (L×W×H cm)</th>
                <th>Origin (X, Y, Z)</th>
                <th>Weight (kg)</th>
                <th>Rules</th>
              </tr>
            </thead>
            <tbody>
              {activePlan.placements.map((p) => (
                <tr key={p.instanceId}>
                  <td>#{p.stepOrder}</td>
                  <td>{p.name}</td>
                  <td>{p.layer}</td>
                  <td>
                    {p.dx}×{p.dz}×{p.dy}
                  </td>
                  <td>
                    ({p.x}, {p.y}, {p.z})
                  </td>
                  <td>{p.weight}</td>
                  <td>
                    {[
                      p.heavyBase ? 'Heavy Base' : '',
                      p.keepUpright ? 'Upright' : '',
                      p.fragile ? 'Fragile' : '',
                    ]
                      .filter(Boolean)
                      .join(', ') || 'Standard'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
