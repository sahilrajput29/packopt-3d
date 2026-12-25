# Smart Packaging & Container Optimisation — Implementation Plan

## Goal
Build a full interactive web application (TypeScript + Vite + React + Three.js) implementing the 3D bin-packing, container selection, constraint validation, heuristic benchmarking, and step-by-step 3D loading visualisation described in `Project.txt`.

## Architecture & Directory Structure

```text
/Users/sahilkumar/Documents/Packaging/
├── package.json
├── tsconfig.json
├── vite.config.ts
├── index.html
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── index.css
│   ├── engine/
│   │   ├── types.ts          # Item, Container, Placement, ContainerPlan, ValidationReport
│   │   ├── geometry.ts       # Orientations, AABB overlap, bounds, support area math
│   │   ├── constraints.ts    # Fragile, keep-upright, heavy-base, weight-limit & support rules
│   │   ├── packers.ts        # FFD (First-Fit Decreasing), LAFF (Largest Area Fit First), auto container selection
│   │   ├── validator.ts      # Independent post-pack validator (overlap, float, bounds, weight, fragile)
│   │   ├── benchmark.ts      # 10 / 50 / 200-item order generator & FFD vs LAFF comparator
│   │   └── presets.ts        # Worked example (100x60x60 crate) + edge-case test orders + CSV parser
│   └── components/
│       ├── Viewport3D.tsx    # Three.js scene, OrbitControls, wireframe carton, step-by-step box rendering
│       ├── ItemForm.tsx      # Add/edit/remove items, dimensions, weight, qty & handling flags
│       ├── ContainerForm.tsx # Container catalogue editor & smallest-carton auto-selector
│       ├── LoadDashboard.tsx # Utilisation %, unused volume, CoG, validation status, step scrubber & print sheet
│       └── BenchmarkPanel.tsx# 10/50/200-item comparison table (FFD vs LAFF utilisation, cartons, runtime)
└── tests/
    ├── packer.test.ts        # Exact-fit, oversized, rotation locks, fragile, weight limits, validator checks
    └── benchmark.test.ts     # 10, 50, 200-item performance and validation assertions
```

## Core Modules & Behaviour

1. **Data Model & Presets (`src/engine/types.ts`, `presets.ts`)**
   - `ItemSpec`: `id`, `name`, `length`, `width`, `height`, `weight`, `quantity`, `fragile`, `keepUpright`, `heavyBase`, `allowRotation`.
   - `ContainerSpec`: `id`, `name`, `length`, `width`, `height`, `maxWeight`.
   - Default presets include the `Project.txt` worked example (`100 × 60 × 60 cm` crate: 2× Heavy tool kit `45×30×25`, 2× Electronics carton `40×30×20` upright, 1× Glassware box `35×25×20` fragile) plus exact-fit, oversized, and weight-constrained orders.
   - CSV import/export for bulk orders.

2. **3D Packing Engine (`src/engine/geometry.ts`, `constraints.ts`, `packers.ts`)**
   - **Valid orientations**: 1 orientation if `allowRotation` is false, 2 yaw-only `(L,W,H)` / `(W,L,H)` if `keepUpright` is true, all 6 permutations otherwise.
   - **Physical & handling constraints**:
     - Container bounds and max weight enforcement.
     - Vertical support check (`y === 0` or sufficient underlying support area across placed boxes so nothing floats).
     - Fragile rule: non-fragile items cannot be stacked on top of a `fragile` item; `fragile` items are deferred to top/final layer.
     - Heavy-base priority: heavy/base-flagged items are placed first on floor/lower layers to keep center of gravity low.
   - **Algorithms**:
     - **FFD (First-Fit Decreasing)**: sorts items by handling tier (heavy/base -> standard -> fragile) then volume/base area, placing into candidate extreme points (bottom-left-back first).
     - **LAFF (Largest Area Fit First)**: builds horizontal layers prioritizing largest supported footprint and best height fit.
     - **Container selector**: picks the smallest valid container for single-carton fits, or packs across multiple containers when needed, reporting unplaceable items with reasons (oversized or overweight).
   - **Loading sequence**: orders placements bottom-up (`y` ascending, then back-to-front) as step `1..N`.

3. **Independent Load Validator (`src/engine/validator.ts`)**
   - Independently audits every `ContainerPlan` after packing:
     - Pairwise AABB intersection check (zero overlaps).
     - Boundary containment check (`0 <= coord` and `coord + dim <= containerDim`).
     - Support check (every box with `y > 0` rests on underlying boxes with sufficient contact area).
     - Fragile load check (no item rests above any `fragile` item).
     - Weight check (`sum(weight) <= container.maxWeight`).

4. **Interactive Three.js 3D Viewer & UI (`src/components/`)**
   - **Three.js 3D Viewport**: OrbitControls (rotate/pan/zoom), camera view presets (Iso, Top, Front, Side), translucent container wireframe, grid floor, color-coded boxes by handling rule/item with crisp edges and hover/click inspection.
   - **Loading Sequence Scrubber**: step slider + Play/Pause/Prev/Next buttons to animate bottom-up packing order step by step.
   - **Dashboard & Export**: volume utilisation %, unused volume, total weight vs limit, center-of-gravity readout, validation pass/fail indicators, multi-container tabs, and printable load sheet view.
   - **Benchmark Panel**: run 10, 50, and 200-item simulated orders comparing FFD vs LAFF on volume utilisation %, containers used, and execution time (ms).

## Verification Plan
- **Unit & Integration Tests (`vitest`)**:
  - Test exact-fit cartons, oversized items rejected cleanly, `keepUpright` rotation lock, `fragile` top-only placement, heavy-base floor placement, and tight weight limits.
  - Test independent validator against both valid packs and deliberately broken placements (overlap, floating, out-of-bounds, fragile violation, overweight).
  - Test 10 / 50 / 200-item benchmarks pass validation with zero overlaps/floats.
- **Build & UI Verification**:
  - Run `npm test` and `npm run build` cleanly.
  - Start dev server and inspect the live Three.js 3D viewer, worked example packing, step scrubber, and benchmark panel in Chrome.
