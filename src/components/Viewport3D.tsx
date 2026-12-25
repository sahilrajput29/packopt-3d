import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  ChevronLeft,
  ChevronRight,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  SkipBack,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { ContainerPlan, Placement } from '../engine/types';
import { createCartonTextureCache, createDimensionSprite } from './boxTextures';

export type CameraPreset = 'iso' | 'front' | 'top' | 'side';
export type ViewMode = 'solid' | 'xray' | 'wire';
export type LayerFilter = 'all' | 'base' | 'middle' | 'top' | 'fragile';

interface Viewport3DProps {
  plan: ContainerPlan | null;
  containers: ContainerPlan[];
  activeContainerIdx: number;
  onSelectContainerIdx: (idx: number) => void;
  visibleStep: number;
  maxStep: number;
  isPlaying: boolean;
  playbackSpeed: number;
  onChangeSpeed: () => void;
  onChangeStep: (step: number) => void;
  onTogglePlay: () => void;
  selectedInstanceId: string | null;
  highlightedItemId: string | null;
  onSelectPlacement: (placement: Placement | null) => void;
  theme: 'dark' | 'light';
  explodeFactor: number;
  onChangeExplode: (v: number) => void;
  cameraCommand: { preset: CameraPreset; nonce: number } | null;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  plan,
  containers,
  activeContainerIdx,
  onSelectContainerIdx,
  visibleStep,
  maxStep,
  isPlaying,
  playbackSpeed,
  onChangeSpeed,
  onChangeStep,
  onTogglePlay,
  selectedInstanceId,
  highlightedItemId,
  onSelectPlacement,
  theme,
  explodeFactor,
  onChangeExplode,
  cameraCommand,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const lightsRef = useRef<{
    ambient: THREE.AmbientLight;
    key: THREE.DirectionalLight;
    fill: THREE.DirectionalLight;
  } | null>(null);
  const meshMapRef = useRef<Map<THREE.Object3D, Placement>>(new Map());
  const texCacheRef = useRef<ReturnType<typeof createCartonTextureCache> | null>(null);

  // Smooth camera transition target
  const transitionRef = useRef<{
    active: boolean;
    camEnd: THREE.Vector3;
    targetEnd: THREE.Vector3;
  }>({
    active: false,
    camEnd: new THREE.Vector3(135, 105, 140),
    targetEnd: new THREE.Vector3(0, 28, 0),
  });

  const [hovered, setHovered] = useState<Placement | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('solid');
  const [layerFilter, setLayerFilter] = useState<LayerFilter>('all');
  const [showDimensions, setShowDimensions] = useState(true);
  const [activePreset, setActivePreset] = useState<CameraPreset>('iso');

  const isDark = theme === 'dark';

  const flyToPreset = useCallback(
    (preset: CameraPreset, instant = false) => {
      if (!cameraRef.current || !controlsRef.current || !plan) return;
      const { length: L, width: W, height: H } = plan.container;
      const maxDim = Math.max(L, W, H, 60);
      const aspect = cameraRef.current.aspect || 1.2;
      const distScale = aspect < 1.15 ? 1.22 / Math.max(0.68, aspect) : 1;
      const targetEnd = new THREE.Vector3(0, H * 0.42, 0);
      let camEnd: THREE.Vector3;

      if (preset === 'iso') {
        camEnd = new THREE.Vector3(
          maxDim * 1.24 * distScale,
          maxDim * 0.96 * distScale,
          maxDim * 1.3 * distScale
        );
      } else if (preset === 'front') {
        camEnd = new THREE.Vector3(0, H * 0.5, maxDim * 1.72 * distScale);
      } else if (preset === 'top') {
        camEnd = new THREE.Vector3(0.01, maxDim * 1.92 * distScale, 0.01);
      } else {
        camEnd = new THREE.Vector3(maxDim * 1.72 * distScale, H * 0.5, 0);
      }

      setActivePreset(preset);
      if (instant) {
        cameraRef.current.position.copy(camEnd);
        controlsRef.current.target.copy(targetEnd);
        controlsRef.current.update();
        transitionRef.current.active = false;
      } else {
        transitionRef.current = { active: true, camEnd, targetEnd };
      }
    },
    [plan]
  );

  // Respond to external keyboard camera shortcut triggers
  useEffect(() => {
    if (!cameraCommand) return;
    flyToPreset(cameraCommand.preset);
  }, [cameraCommand, flyToPreset]);

  // Initialize Three.js scene once
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const texCache = createCartonTextureCache();
    texCacheRef.current = texCache;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      42,
      host.clientWidth / Math.max(1, host.clientHeight),
      0.5,
      5000
    );
    camera.position.set(125, 96, 130);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 24;
    controls.maxDistance = 1400;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.target.set(0, 26, 0);
    controlsRef.current = controls;

    // Cancel camera fly transition if user starts dragging/zooming
    const cancelTransition = () => {
      transitionRef.current.active = false;
    };
    controls.addEventListener('start', cancelTransition);

    // Balanced studio lighting with soft directional shadows
    const ambient = new THREE.AmbientLight(0xffffff, 0.72);
    scene.add(ambient);

    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(130, 210, 140);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 20;
    key.shadow.camera.far = 700;
    const s = 140;
    key.shadow.camera.left = -s;
    key.shadow.camera.right = s;
    key.shadow.camera.top = s;
    key.shadow.camera.bottom = -s;
    key.shadow.bias = -0.0005;
    scene.add(key);

    const fill = new THREE.DirectionalLight(0x93c5fd, 0.45);
    fill.position.set(-140, 80, -110);
    scene.add(fill);

    lightsRef.current = { ambient, key, fill };

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    dynamicGroupRef.current = dynamicGroup;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const pick = (clientX: number, clientY: number): Placement | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(Array.from(meshMapRef.current.keys()), false);
      return hits.length > 0 ? meshMapRef.current.get(hits[0].object) ?? null : null;
    };

    const onMove = (e: PointerEvent) => {
      const hit = pick(e.clientX, e.clientY);
      setHovered(hit);
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    };

    const onDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 5) {
        onSelectPlacement(pick(e.clientX, e.clientY));
      }
    };

    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    const ro = new ResizeObserver(() => {
      if (!host) return;
      const w = host.clientWidth;
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(host);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (transitionRef.current.active) {
        camera.position.lerp(transitionRef.current.camEnd, 0.14);
        controls.target.lerp(transitionRef.current.targetEnd, 0.14);
        if (
          camera.position.distanceTo(transitionRef.current.camEnd) < 0.4 &&
          controls.target.distanceTo(transitionRef.current.targetEnd) < 0.4
        ) {
          transitionRef.current.active = false;
        }
      }
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener('start', cancelTransition);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      controls.dispose();
      texCache.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [onSelectPlacement]);

  // Adjust lighting mood when theme switches
  useEffect(() => {
    const l = lightsRef.current;
    if (!l) return;
    l.ambient.intensity = isDark ? 0.68 : 0.92;
    l.key.intensity = isDark ? 1.15 : 0.95;
    l.fill.color.set(isDark ? 0x93c5fd : 0xffffff);
    l.fill.intensity = isDark ? 0.45 : 0.35;
  }, [isDark]);

  // Rebuild 3D geometry on state updates
  useEffect(() => {
    const group = dynamicGroupRef.current;
    const texCache = texCacheRef.current;
    if (!group || !texCache) return;

    while (group.children.length > 0) {
      const obj = group.children[0];
      group.remove(obj);
      obj.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else if (mat) {
          // Dispose dynamically generated sprite textures only (not cached carton textures)
          if (child instanceof THREE.Sprite && (mat as THREE.SpriteMaterial).map) {
            (mat as THREE.SpriteMaterial).map!.dispose();
          }
          mat.dispose();
        }
      });
    }
    meshMapRef.current.clear();

    if (!plan) return;

    const { length: L, width: W, height: H } = plan.container;
    const ox = -L / 2;
    const oz = -W / 2;
    const maxDim = Math.max(L, W, H, 60);

    // Subtle studio ground grid
    const grid = new THREE.GridHelper(
      maxDim * 2.4,
      20,
      isDark ? 0x3f3f3f : 0xd4d4d4,
      isDark ? 0x262626 : 0xe9e9e9
    );
    grid.position.y = -0.35;
    group.add(grid);

    // Shadow catcher plane
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(maxDim * 3, maxDim * 3),
      new THREE.ShadowMaterial({ opacity: isDark ? 0.36 : 0.1 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.3;
    shadowPlane.receiveShadow = true;
    group.add(shadowPlane);

    // Container deck pallet slab
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(L + 2, 1.4, W + 2),
      new THREE.MeshStandardMaterial({
        color: isDark ? 0x242424 : 0xf2f2f2,
        roughness: 0.9,
        metalness: 0.02,
      })
    );
    deck.position.set(0, -0.75, 0);
    deck.receiveShadow = true;
    group.add(deck);

    // Container wireframe outline (crisp ink on white canvas)
    const containerWireGeom = new THREE.BoxGeometry(L, H, W);
    const containerWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(containerWireGeom),
      new THREE.LineBasicMaterial({
        color: isDark ? 0xf7f7f7 : 0x222222,
        transparent: true,
        opacity: isDark ? 0.45 : 0.55,
      })
    );
    containerWire.position.set(0, H / 2, 0);
    group.add(containerWire);
    containerWireGeom.dispose();

    // Very subtle glass enclosure tint
    const glassShell = new THREE.Mesh(
      new THREE.BoxGeometry(L, H, W),
      new THREE.MeshBasicMaterial({
        color: isDark ? 0xffffff : 0x222222,
        transparent: true,
        opacity: isDark ? 0.02 : 0.018,
        depthWrite: false,
        side: THREE.BackSide,
      })
    );
    glassShell.position.set(0, H / 2, 0);
    group.add(glassShell);

    // Dimension ruler sprites along L, W, H
    if (showDimensions) {
      const spriteL = createDimensionSprite(`L ${L} cm`, isDark);
      spriteL.position.set(0, -1, W / 2 + 12);
      const scaleFactor = Math.max(0.85, maxDim / 100);
      spriteL.scale.multiplyScalar(scaleFactor);
      group.add(spriteL);

      const spriteW = createDimensionSprite(`W ${W} cm`, isDark);
      spriteW.position.set(L / 2 + 14, -1, 0);
      spriteW.scale.multiplyScalar(scaleFactor);
      group.add(spriteW);

      const spriteH = createDimensionSprite(`H ${H} cm`, isDark);
      spriteH.position.set(-L / 2 - 12, H / 2, -W / 2 - 6);
      spriteH.scale.multiplyScalar(scaleFactor);
      group.add(spriteH);
    }

    // Placed boxes up to visibleStep
    const shown = plan.placements.filter((p) => p.stepOrder <= visibleStep);

    // Explode transform helper
    const explode = explodeFactor;
    const layerOffset = (p: Placement) => {
      const layerRank = p.layer === 'base' ? 0 : p.layer === 'middle' ? 1 : 2;
      const spreadX = (p.x + p.dx / 2 - L / 2) * explode * 0.28;
      const spreadZ = (p.z + p.dz / 2 - W / 2) * explode * 0.28;
      const liftY = layerRank * (H * 0.26) * explode + (p.y / H) * H * 0.22 * explode;
      return { spreadX, spreadZ, liftY };
    };

    const matchesFilter = (p: Placement): boolean => {
      if (layerFilter === 'all') return true;
      if (layerFilter === 'fragile') return p.fragile;
      return p.layer === layerFilter;
    };

    for (const p of shown) {
      const gap = 0.45;
      const bw = Math.max(0.5, p.dx - gap);
      const bh = Math.max(0.5, p.dy - gap);
      const bd = Math.max(0.5, p.dz - gap);

      const isSelected = p.instanceId === selectedInstanceId;
      const isSkuHighlighted = highlightedItemId !== null && p.itemId === highlightedItemId;
      const isActiveStep = visibleStep < maxStep && p.stepOrder === visibleStep;
      const inFilter = matchesFilter(p);

      const geom = new THREE.BoxGeometry(bw, bh, bd);
      const texSet = texCache.get({
        color: p.color,
        fragile: p.fragile,
        keepUpright: p.keepUpright,
        heavyBase: p.heavyBase,
      });

      const baseOpacity =
        viewMode === 'wire'
          ? 0.06
          : viewMode === 'xray'
          ? inFilter
            ? 0.34
            : 0.08
          : inFilter
          ? 0.98
          : 0.14;

      const emissive = isSelected
        ? 0xff385c
        : isSkuHighlighted
        ? 0xff385c
        : isActiveStep
        ? 0xffffff
        : 0x000000;
      const emissiveIntensity = isSelected ? 0.25 : isSkuHighlighted ? 0.18 : isActiveStep ? 0.16 : 0;

      const sideMat = new THREE.MeshStandardMaterial({
        map: viewMode === 'wire' ? null : texSet.side,
        color: viewMode === 'wire' ? new THREE.Color(p.color) : 0xffffff,
        transparent: baseOpacity < 0.99,
        opacity: baseOpacity,
        roughness: 0.52,
        metalness: 0.06,
        emissive,
        emissiveIntensity,
        depthWrite: baseOpacity > 0.5,
      });

      const topMat = new THREE.MeshStandardMaterial({
        map: viewMode === 'wire' ? null : texSet.top,
        color: viewMode === 'wire' ? new THREE.Color(p.color) : 0xffffff,
        transparent: baseOpacity < 0.99,
        opacity: baseOpacity,
        roughness: 0.48,
        metalness: 0.06,
        emissive,
        emissiveIntensity,
        depthWrite: baseOpacity > 0.5,
      });

      const mesh = new THREE.Mesh(geom, [sideMat, sideMat, topMat, topMat, sideMat, sideMat]);
      const { spreadX, spreadZ, liftY } = layerOffset(p);
      mesh.position.set(
        ox + p.x + p.dx / 2 + spreadX,
        p.y + p.dy / 2 + liftY,
        oz + p.z + p.dz / 2 + spreadZ
      );
      mesh.castShadow = inFilter && viewMode === 'solid';
      mesh.receiveShadow = viewMode === 'solid';
      group.add(mesh);
      meshMapRef.current.set(mesh, p);

      const edgeColor = isSelected
        ? 0xff385c
        : isSkuHighlighted
        ? 0xff385c
        : p.fragile
        ? 0xff385c
        : isActiveStep
        ? 0x222222
        : isDark
        ? 0x111111
        : 0x222222;

      const line = new THREE.LineSegments(
        new THREE.EdgesGeometry(geom),
        new THREE.LineBasicMaterial({
          color: edgeColor,
          transparent: true,
          opacity: isSelected || isSkuHighlighted || isActiveStep ? 1 : inFilter ? 0.55 : 0.14,
        })
      );
      line.position.copy(mesh.position);
      group.add(line);
    }

    // Center of Gravity marker + plumb drop line to floor
    if (plan.placements.length > 0 && visibleStep > 0 && explodeFactor < 0.05) {
      const cx = ox + plan.centerOfGravity.x;
      const cy = plan.centerOfGravity.y;
      const cz = oz + plan.centerOfGravity.z;
      const radius = Math.max(1.6, Math.min(L, W, H) * 0.03);

      const cogSphere = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 20, 20),
        new THREE.MeshBasicMaterial({ color: 0xff385c, depthTest: false })
      );
      cogSphere.position.set(cx, cy, cz);
      cogSphere.renderOrder = 10;
      group.add(cogSphere);

      const plumbGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(cx, 0.2, cz),
        new THREE.Vector3(cx, cy, cz),
      ]);
      const plumb = new THREE.Line(
        plumbGeom,
        new THREE.LineDashedMaterial({
          color: 0xff385c,
          dashSize: 2.5,
          gapSize: 2,
          transparent: true,
          opacity: 0.78,
        })
      );
      plumb.computeLineDistances();
      group.add(plumb);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.9, radius * 1.4, 24),
        new THREE.MeshBasicMaterial({
          color: 0xff385c,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.65,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(cx, 0.15, cz);
      group.add(ring);
    }
  }, [
    plan,
    visibleStep,
    maxStep,
    selectedInstanceId,
    highlightedItemId,
    viewMode,
    layerFilter,
    showDimensions,
    isDark,
    explodeFactor,
  ]);

  // Frame camera on container switch
  useEffect(() => {
    if (plan) {
      flyToPreset('iso', true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.container.id, plan?.containerIndex]);

  const activeLayerOptions: { id: LayerFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'base', label: 'Base' },
    { id: 'middle', label: 'Mid' },
    { id: 'top', label: 'Top' },
    { id: 'fragile', label: 'Fragile' },
  ];

  return (
    <div className="viewport-root">
      <div className="viewport-canvas" ref={hostRef} />

      {/* Non-overlapping Flex-Wrap Top HUD Bar */}
      <div className="hud-top-bar">
        <div className="hud-pill" role="group" aria-label="Camera views">
          {(['iso', 'front', 'top', 'side'] as CameraPreset[]).map((preset) => (
            <button
              key={preset}
              type="button"
              className={`hud-btn ${activePreset === preset ? 'active' : ''}`}
              onClick={() => flyToPreset(preset)}
            >
              {preset.charAt(0).toUpperCase() + preset.slice(1)}
            </button>
          ))}
        </div>

        <div className="hud-pill" role="group" aria-label="Shading mode">
          {(['solid', 'xray', 'wire'] as ViewMode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={`hud-btn ${viewMode === m ? 'active' : ''}`}
              onClick={() => setViewMode(m)}
            >
              {m === 'xray' ? 'X-Ray' : m === 'wire' ? 'Wire' : 'Solid'}
            </button>
          ))}
        </div>

        <div className="hud-pill" role="group" aria-label="Layer filter">
          {activeLayerOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`hud-btn ${layerFilter === opt.id ? 'active' : ''}`}
              onClick={() => setLayerFilter(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="hud-pill">
          <div className="hud-explode-wrap" title="Explode layers to inspect inner boxes">
            <Layers size={13} />
            <span>Explode</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={explodeFactor}
              onChange={(e) => onChangeExplode(Number(e.target.value))}
              aria-label="Explode view"
            />
          </div>
          <button
            type="button"
            className={`hud-btn ${showDimensions ? 'active' : ''}`}
            onClick={() => setShowDimensions((v) => !v)}
            title="Toggle dimension labels"
            aria-label="Toggle dimension labels"
          >
            <Ruler size={13} />
          </button>
        </div>
      </div>

      {/* Multi-container floating switcher */}
      {containers.length > 1 && (
        <div className="hud-containers">
          <div className="hud-pill" style={{ gap: 4 }}>
            {containers.map((c, idx) => (
              <button
                key={`${c.container.id}-${idx}`}
                type="button"
                className={`hud-btn ${idx === activeContainerIdx ? 'active' : ''}`}
                onClick={() => onSelectContainerIdx(idx)}
              >
                <span className="mono">#{c.containerIndex}</span>
                <span>{c.volumeUtilisationPct.toFixed(0)}%</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Hover Tooltip */}
      {hovered && (
        <div className="hud-hover-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}>
            <span
              className="sku-swatch"
              style={{ background: hovered.color, marginTop: 0 }}
            />
            <span style={{ fontSize: 12.5, fontWeight: 600 }}>{hovered.name}</span>
            <span className="chip mono" style={{ marginLeft: 'auto' }}>
              #{hovered.stepOrder}
            </span>
          </div>
          <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            {hovered.dx}×{hovered.dz}×{hovered.dy} cm @ ({hovered.x}, {hovered.y}, {hovered.z})
          </div>
          <div style={{ display: 'flex', gap: 5, marginTop: 6, flexWrap: 'wrap' }}>
            <span className="chip">{hovered.weight} kg</span>
            <span className="chip chip-accent">{hovered.layer}</span>
            {hovered.fragile && <span className="chip chip-warning">Fragile</span>}
            {hovered.heavyBase && <span className="chip chip-accent">Heavy Base</span>}
            {hovered.keepUpright && <span className="chip chip-success">Upright</span>}
          </div>
        </div>
      )}

      {/* Compact Legend */}
      <div className="hud-legend">
        <span className="legend-item">
          <span className="legend-dot" style={{ background: '#ff385c' }} />
          CoG / Fragile
        </span>
        <span className="legend-item">
          <Sparkles size={11} />
          Drag · Scroll · Click
        </span>
      </div>

      {/* Empty State */}
      {!plan && (
        <div className="stage-empty">
          <div className="stage-empty-card">
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>
              No packed container to display
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Add items that fit within your container catalogue dimensions and weight limits, or
              choose a preset from the header.
            </div>
          </div>
        </div>
      )}

      {/* Floating Bottom Playback Dock */}
      {plan && (
        <div className="playback-dock" role="region" aria-label="Loading sequence playback">
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={onTogglePlay}
            disabled={maxStep === 0}
            aria-label={isPlaying ? 'Pause loading animation' : 'Play loading animation'}
          >
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>

          <button
            type="button"
            className="btn btn-sm btn-icon btn-ghost"
            onClick={() => onChangeStep(0)}
            disabled={visibleStep <= 0}
            aria-label="Reset to empty"
            title="Empty container"
          >
            <SkipBack size={13} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-icon btn-ghost"
            onClick={() => onChangeStep(Math.max(0, visibleStep - 1))}
            disabled={visibleStep <= 0}
            aria-label="Previous step"
            title="Previous step (←)"
          >
            <ChevronLeft size={14} />
          </button>

          <input
            type="range"
            className="playback-slider"
            min={0}
            max={maxStep}
            value={visibleStep}
            onChange={(e) => onChangeStep(Number(e.target.value))}
            aria-label="Loading step scrubber"
          />

          <button
            type="button"
            className="btn btn-sm btn-icon btn-ghost"
            onClick={() => onChangeStep(Math.min(maxStep, visibleStep + 1))}
            disabled={visibleStep >= maxStep}
            aria-label="Next step"
            title="Next step (→)"
          >
            <ChevronRight size={14} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-icon btn-ghost"
            onClick={() => onChangeStep(maxStep)}
            disabled={visibleStep >= maxStep}
            aria-label="Show all boxes"
            title="Show all"
          >
            <SkipForward size={13} />
          </button>

          <button
            type="button"
            className="hud-btn mono"
            onClick={onChangeSpeed}
            title="Change animation speed"
          >
            {playbackSpeed}x
          </button>

          <span className="playback-step">
            {visibleStep}/{maxStep}
          </span>

          {explodeFactor > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-icon btn-ghost"
              onClick={() => onChangeExplode(0)}
              title="Reset explode"
              aria-label="Reset explode"
            >
              <RotateCcw size={12} />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
