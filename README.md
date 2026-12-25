# PackOpt 3D — Smart Packaging & Container Optimisation

An interactive **3D bin-packing and container load optimisation** web app built with **React, TypeScript, Vite, and Three.js**. Enter items with dimensions, weights, quantities, and handling constraints — PackOpt 3D selects a suitable carton, computes non-overlapping 3D placements, validates physical stability, and renders an animated bottom-up loading guide right in the browser.

**Live Demo:** https://packopt-3d.pages.dev/

## Demo

![PackOpt 3D Interactive Demo](assets/demo.gif)

> Full HD walkthrough: [assets/demo.mp4](assets/demo.mp4) (1280×720, H.264, ~550 KB) — shows the bottom-up loading animation, camera presets, `FFD` vs `LAFF` switching, Explode & X-Ray modes, the 14-unit mixed dispatch preset, step inspector, benchmark charts, and light/dark studio toggle.

---

## Features

- **Interactive 3D Viewer (Three.js + OrbitControls)**
  - Textured cartons with corrugated shading, top packing-tape seams, and printed **FRAGILE**, **HEAVY · BASE**, and **keep-upright `↑↑`** markers.
  - Bright studio stage with soft shadows, 3D dimension ruler pills (`L / W / H cm`), and a **Center of Gravity** plumb line to the floor.
  - Camera view presets (`Iso`, `Front`, `Top`, `Side`), shading modes (`Solid`, `X-Ray`, `Wire`), layer filters (`All`, `Base`, `Mid`, `Top`, `Fragile`), and an **Explode** slider to inspect inner cartons.
  - Click or hover any box in 3D to inspect oriented dimensions, coordinates, layer, handling rules, and supporting box contact %.
- **3D Bin-Packing Engine (`src/engine/`)**
  - **FFD (First-Fit Decreasing):** extreme-point placement sorted by priority tier (heavy base → standard → fragile) and volume, preferring lowest `Y` for sturdy items and lowest supported elevated surface (`y > 0`) for fragile items.
  - **LAFF (Largest Area Fit First):** iterative layer-building prioritizing largest base footprints while filling lower open bays.
  - **Two-phase multi-container packing:** fills non-fragile base/middle layers first across open bins, then tops existing open bins with fragile items before opening additional cartons.
  - **Auto-select smallest suitable container**, manual container override, and clear unplaced diagnostics (oversized / overweight / rotation-locked).
- **Independent Load Validator**
  - Audits every generated container plan for:
    1. Container boundary containment
    2. Zero pairwise AABB overlaps
    3. Vertical support ≥ 75% (no floating boxes)
    4. Fragile top protection (nothing resting on fragile items, and fragile items blocked from sliding under overhangs)
    5. Container max weight limit
- **Workflow & Benchmarking**
  - Order CRUD with **inline editing**, `- / +` quantity steppers, color swatches, rule toggle pills, and **CSV import / export**.
  - Built-in presets including the worked example (`100 × 60 × 60 cm` crate).
  - Live **10 / 50 / 200-item FFD vs LAFF benchmark** panel comparing volume utilisation, container count, runtime, and validator pass rate.
  - Clean **printable warehouse loading sheet** and **JSON export**.
  - Full-viewport studio layout with collapsible sidebars and optional Dark/Light theme toggle.

---

## Project Structure

```text
packopt-3d/
├── .github/workflows/ci.yml   # Typecheck, test, and build CI
├── assets/
│   ├── demo.gif               # Auto-playing README walkthrough
│   └── demo.mp4               # 1280×720 H.264 walkthrough video
├── docs/
│   ├── plan.md                # Implementation plan
│   └── proposal.md            # Project proposal (redacted)
├── src/
│   ├── engine/
│   │   ├── types.ts           # Core data models
│   │   ├── geometry.ts        # Orientations, AABB overlap, bounds, support math
│   │   ├── constraints.ts     # Handling rules, support & layer/step assignment
│   │   ├── packers.ts         # FFD, LAFF & 2-phase multi-container packer
│   │   ├── validator.ts       # Independent post-pack invariant validator
│   │   ├── presets.ts         # Sample orders & CSV parser/exporter
│   │   └── benchmark.ts       # 10 / 50 / 200-item synthetic benchmark runner
│   ├── components/
│   │   ├── Viewport3D.tsx     # Three.js interactive scene & playback HUD
│   │   ├── boxTextures.ts     # Procedural carton CanvasTextures & dimension sprites
│   │   ├── ItemForm.tsx       # Order SKU editor, rule pills & CSV import/export
│   │   ├── ContainerForm.tsx  # Container catalogue & auto-select toggle
│   │   ├── LoadDashboard.tsx  # Utilisation card, validator checklist & step order
│   │   └── BenchmarkPanel.tsx # FFD vs LAFF visual benchmark cards
│   ├── App.tsx                # 3-pane studio shell, keyboard shortcuts & print sheet
│   ├── index.css              # Design tokens & studio styles (DESIGN.md)
│   └── main.tsx
├── tests/
│   ├── geometry.test.ts       # Orientation, AABB, bounds & support tests
│   ├── packer.test.ts         # Worked example, locks, weight caps & validator tests
│   ├── presets.test.ts        # CSV round-trip & malformed-row tests
│   ├── properties.test.ts     # Edge cases & 30-seed randomized fuzz invariants
│   └── benchmark.test.ts      # 10 / 50 / 200-item validation assertions
├── DESIGN.md                  # Visual design token specification
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:5173/`.

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite local development server |
| `npm run build` | Type-check (`tsc -b`) and build production bundle to `dist/` |
| `npm run preview` | Preview the built `dist/` bundle locally |
| `npm test` | Run all Vitest unit, property, CSV & benchmark tests |
| `npm run deploy` | Build and deploy `dist/` to Cloudflare Pages |

---

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `Space` | Play / Pause bottom-up loading animation |
| `←` / `→` | Step backward / forward in loading sequence |
| `1` – `4` | Switch camera (`Iso`, `Front`, `Top`, `Side`) |
| `E` | Toggle exploded layer view |
| `Esc` | Clear selected box |

---

## CSV Import Format

```csv
name,length,width,height,weight,quantity,fragile,keepUpright,heavyBase,allowRotation
Heavy tool kit,45,30,25,22,2,false,true,true,true
Electronics carton,40,30,20,9,2,false,true,false,true
Glassware box,35,25,20,4.5,1,true,true,false,true
```

Boolean columns accept `true`/`false`, `yes`/`no`, `y`/`n`, or `1`/`0`.

---

## License

Released under the [MIT License](LICENSE).
