# Smart Packaging & Container Optimisation

A 3D bin-packing and container load optimisation system.

**Author:** Sahil Kumar

## Problem Statement

E-commerce sellers, warehouses, and logistics teams pack parcels and shipping containers every day, often relying on visual guesswork or trial and error. Placing different box sizes together without a systematic plan leaves empty gaps inside cartons, wastes packaging material, and increases shipping trips. When fragile or heavy items are stacked poorly, products can also be damaged in transit.

## Proposed Solution

Develop an application that records item dimensions, weights, quantities, and handling rules alongside available box or container sizes. It computes compact 3D placements, selects the smallest suitable carton, and presents a clear bottom-up loading sequence so packers can arrange every order efficiently without manual guesswork.

1. **Register items & boxes:** Enter item length, width, height, weight, quantity, and handling flags such as fragile or keep-upright. Define available carton or container dimensions and weight limits.
2. **Compute packing plan:** Sort items by volume or base area and run 3D bin-packing heuristics to find non-overlapping placements while maximising space utilisation and respecting weight limits.
3. **Validate & review load:** Verify that no boxes overlap, float, or exceed container weight limits. Display volume utilisation, unused space, and a bottom-up loading order for each container.

## Worked Example (100 × 60 × 60 cm Crate)

| Item & Rule | Qty | Dimensions (cm) | Placement Layer |
| :--- | :---: | :---: | :--- |
| Heavy tool kit (max load) | 2 | 45 × 30 × 25 | Base layer (floor) |
| Electronics carton (upright) | 2 | 40 × 30 × 20 | Middle layer (supported) |
| Glassware box (fragile) | 1 | 35 × 25 × 20 | Top layer only |

Heavy items are placed on the floor to keep the centre of gravity low, upright cartons rest securely on flat support, and fragile glassware is reserved for the top layer.

## Target Users & Expected Impact

Small e-commerce sellers, campus storage teams, warehouses, and freight planners can use the application to choose better carton sizes and plan loads before dispatch — reducing wasted shipping volume, excess cardboard, void-fill packaging, and transport emissions.

## Feasibility & Development Roadmap

The initial version needs only manually entered item and container dimensions and runs on an ordinary laptop without paid APIs, cloud servers, or hardware sensors.

| Stage | Focus | Planned Work |
| :--- | :--- | :--- |
| Semester 3 | C++ & STL | Console packer with item structs/vectors, volume/base-area sorting, and FFD heuristic with overlap/boundary checks. |
| Semester 4 | JavaFX, JDBC, MySQL | Desktop interface with forms, constraint toggles, dashboard, and MySQL persistence. |
| Semester 5 | Algorithm analysis | Compare greedy heuristics (FFD, LAFF) against benchmarks such as `skjolber/3d-bin-container-packing`. |

## Evaluation Plan

Test on sample orders covering exact-fit boxes, oversized items that cannot fit, mixed rotation locks, fragile stacking constraints, and tight weight limits. Verify independently that no two placed boxes intersect, float unsupported, or extend beyond container bounds. Benchmark 10, 50, and 200-item orders on volume utilisation %, container count, and execution time.

## Future Scope

- Interactive Three.js 3D viewer *(implemented in this repository)*
- CSV order uploads *(implemented in this repository)*
- Printable load sheets *(implemented in this repository)*
- Multi-stop delivery extraction order (LIFO) so earlier stops are never blocked
