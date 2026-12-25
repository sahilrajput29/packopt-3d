import { ContainerSpec, ItemSpec } from './types';

export interface OrderPreset {
  id: string;
  name: string;
  description: string;
  containers: ContainerSpec[];
  items: ItemSpec[];
}

export const DEFAULT_CONTAINERS: ContainerSpec[] = [
  {
    id: 'small-parcel',
    name: 'Small Parcel (40×30×30)',
    length: 40,
    width: 30,
    height: 30,
    maxWeight: 15,
  },
  {
    id: 'medium-carton',
    name: 'Medium Carton (60×40×40)',
    length: 60,
    width: 40,
    height: 40,
    maxWeight: 35,
  },
  {
    id: 'standard-crate',
    name: 'Standard Crate (100×60×60)',
    length: 100,
    width: 60,
    height: 60,
    maxWeight: 120,
  },
  {
    id: 'euro-pallet',
    name: 'Euro Pallet (120×80×100)',
    length: 120,
    width: 80,
    height: 100,
    maxWeight: 450,
  },
];

export const ORDER_PRESETS: OrderPreset[] = [
  {
    id: 'worked-example',
    name: 'Project.txt Worked Example',
    description: '100×60×60 cm crate with heavy tool kits, upright electronics & fragile glassware',
    containers: DEFAULT_CONTAINERS,
    items: [
      {
        id: 'tool-kit',
        name: 'Heavy tool kit',
        length: 45,
        width: 30,
        height: 25,
        weight: 22,
        quantity: 2,
        fragile: false,
        keepUpright: true,
        heavyBase: true,
        allowRotation: true,
        color: '#2563eb',
      },
      {
        id: 'electronics',
        name: 'Electronics carton',
        length: 40,
        width: 30,
        height: 20,
        weight: 9,
        quantity: 2,
        fragile: false,
        keepUpright: true,
        heavyBase: false,
        allowRotation: true,
        color: '#10b981',
      },
      {
        id: 'glassware',
        name: 'Glassware box',
        length: 35,
        width: 25,
        height: 20,
        weight: 4.5,
        quantity: 1,
        fragile: true,
        keepUpright: true,
        heavyBase: false,
        allowRotation: true,
        color: '#f59e0b',
      },
    ],
  },
  {
    id: 'ecommerce-mixed',
    name: 'E-Commerce Mixed Dispatch',
    description: '14 mixed SKUs testing smallest carton selection and multi-layer stacking',
    containers: DEFAULT_CONTAINERS,
    items: [
      {
        id: 'kettle',
        name: 'Appliance box',
        length: 32,
        width: 24,
        height: 26,
        weight: 4.2,
        quantity: 3,
        fragile: false,
        keepUpright: true,
        heavyBase: true,
        allowRotation: true,
        color: '#3b82f6',
      },
      {
        id: 'books',
        name: 'Book bundle',
        length: 28,
        width: 20,
        height: 14,
        weight: 5.5,
        quantity: 4,
        fragile: false,
        keepUpright: false,
        heavyBase: true,
        allowRotation: true,
        color: '#6366f1',
      },
      {
        id: 'ceramics',
        name: 'Ceramic mug set',
        length: 22,
        width: 18,
        height: 15,
        weight: 2.1,
        quantity: 3,
        fragile: true,
        keepUpright: true,
        heavyBase: false,
        allowRotation: true,
        color: '#f59e0b',
      },
      {
        id: 'apparel',
        name: 'Apparel polybox',
        length: 30,
        width: 22,
        height: 10,
        weight: 1.2,
        quantity: 4,
        fragile: false,
        keepUpright: false,
        heavyBase: false,
        allowRotation: true,
        color: '#14b8a6',
      },
    ],
  },
  {
    id: 'edge-cases',
    name: 'Constraint Stress Test',
    description: 'Includes oversized item, tight rotation lock, and fragile stacking barriers',
    containers: DEFAULT_CONTAINERS,
    items: [
      {
        id: 'locked-panel',
        name: 'Locked orientation frame',
        length: 55,
        width: 35,
        height: 22,
        weight: 11,
        quantity: 2,
        fragile: false,
        keepUpright: true,
        heavyBase: true,
        allowRotation: false,
        color: '#8b5cf6',
      },
      {
        id: 'fragile-lamp',
        name: 'Fragile lamp shade',
        length: 35,
        width: 35,
        height: 25,
        weight: 2.5,
        quantity: 2,
        fragile: true,
        keepUpright: true,
        heavyBase: false,
        allowRotation: true,
        color: '#ef4444',
      },
      {
        id: 'oversized-beam',
        name: 'Oversized rail (unfit)',
        length: 150,
        width: 20,
        height: 20,
        weight: 15,
        quantity: 1,
        fragile: false,
        keepUpright: true,
        heavyBase: false,
        allowRotation: true,
        color: '#ec4899',
      },
    ],
  },
];

export function parseItemsCSV(csvText: string): ItemSpec[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const startIdx = lines[0].toLowerCase().includes('name') ? 1 : 0;
  const parsed: ItemSpec[] = [];

  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (cols.length < 6) continue;
    const [name, l, w, h, weight, qty, fragile, keepUpright, heavyBase, allowRotation] = cols;
    const length = Number(l);
    const width = Number(w);
    const height = Number(h);
    const weightNum = Number(weight);
    const quantity = Number(qty);
    if (!name || [length, width, height, weightNum, quantity].some((n) => !Number.isFinite(n) || n <= 0)) {
      continue;
    }
    const asBool = (val: string | undefined, fallback: boolean) =>
      val === undefined ? fallback : ['true', '1', 'yes', 'y'].includes(val.toLowerCase());

    parsed.push({
      id: `csv-${i}-${Date.now()}`,
      name,
      length,
      width,
      height,
      weight: weightNum,
      quantity: Math.round(quantity),
      fragile: asBool(fragile, false),
      keepUpright: asBool(keepUpright, true),
      heavyBase: asBool(heavyBase, false),
      allowRotation: asBool(allowRotation, true),
    });
  }
  return parsed;
}

export function itemsToCSV(items: ItemSpec[]): string {
  const header = 'name,length,width,height,weight,quantity,fragile,keepUpright,heavyBase,allowRotation';
  const rows = items.map((i) =>
    [
      i.name.replace(/,/g, ' '),
      i.length,
      i.width,
      i.height,
      i.weight,
      i.quantity,
      i.fragile,
      i.keepUpright,
      i.heavyBase,
      i.allowRotation,
    ].join(',')
  );
  return [header, ...rows].join('\n');
}
