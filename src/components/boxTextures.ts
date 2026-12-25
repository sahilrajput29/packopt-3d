import * as THREE from 'three';

export interface CartonTextureKey {
  color: string;
  fragile: boolean;
  keepUpright: boolean;
  heavyBase: boolean;
}

export interface CartonMaterialSet {
  side: THREE.CanvasTexture;
  top: THREE.CanvasTexture;
}

function shadeHex(hex: string, amount: number): string {
  const normalized = hex.replace('#', '');
  const num = parseInt(
    normalized.length === 3
      ? normalized
          .split('')
          .map((c) => c + c)
          .join('')
      : normalized,
    16
  );
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount));
  const b = Math.min(255, Math.max(0, (num & 255) + amount));
  return `rgb(${r}, ${g}, ${b})`;
}

function makeSideTexture(key: CartonTextureKey): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base tinted matte surface with subtle vertical gradient
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, shadeHex(key.color, 18));
  grad.addColorStop(1, shadeHex(key.color, -18));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle corrugated texture lines
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  for (let y = 12; y < size; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  // Crisp inner bevel frame
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, size - 16, size - 16);
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, size - 24, size - 24);

  // Center white shipping label strip
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(28, 30, 84, 30);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(36, 39, 44, 4);
  ctx.fillRect(36, 47, 64, 4);

  // Handling rule stamps
  if (key.fragile) {
    ctx.fillStyle = 'rgba(251, 191, 36, 0.95)';
    ctx.fillRect(22, size - 64, size - 44, 38);
    ctx.fillStyle = '#1f1600';
    ctx.font = 'bold 21px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FRAGILE', size / 2, size - 44);
  } else if (key.heavyBase) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.5)';
    ctx.fillRect(22, size - 56, size - 44, 32);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = 'bold 17px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HEAVY · BASE', size / 2, size - 39);
  }

  // Keep-upright double arrow glyph in top-right corner
  if (key.keepUpright) {
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = 4;
    for (const ax of [size - 56, size - 36]) {
      ctx.beginPath();
      ctx.moveTo(ax, 60);
      ctx.lineTo(ax, 34);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ax - 7, 42);
      ctx.lineTo(ax, 30);
      ctx.lineTo(ax + 7, 42);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillRect(size - 66, 64, 40, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeTopTexture(key: CartonTextureKey): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = shadeHex(key.color, 26);
  ctx.fillRect(0, 0, size, size);

  // Subtle flap seam line
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  // Translucent packing tape strip across top seam
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(0, size / 2 - 20, size, 40);

  // Border highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.26)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, size - 16, size - 16);

  if (key.fragile) {
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, size - 28, size - 28);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createCartonTextureCache() {
  const map = new Map<string, CartonMaterialSet>();

  return {
    get(key: CartonTextureKey): CartonMaterialSet {
      const id = `${key.color}|${key.fragile}|${key.keepUpright}|${key.heavyBase}`;
      const existing = map.get(id);
      if (existing) return existing;
      const created = {
        side: makeSideTexture(key),
        top: makeTopTexture(key),
      };
      map.set(id, created);
      return created;
    },
    dispose() {
      for (const set of map.values()) {
        set.side.dispose();
        set.top.dispose();
      }
      map.clear();
    },
  };
}

export function createDimensionSprite(text: string, isDark: boolean): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isDark ? 'rgba(26, 26, 26, 0.92)' : '#ffffff';
  ctx.strokeStyle = isDark ? '#525252' : '#dddddd';
  ctx.lineWidth = 3;

  // Rounded pill
  const r = 20;
  const x = 18;
  const y = 10;
  const w = 220;
  const h = 44;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isDark ? '#f7f7f7' : '#222222';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(22, 5.5, 1);
  return sprite;
}
