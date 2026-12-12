import * as THREE from 'three';

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createSandBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Subtle wind-swept desert ripples
  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin((y / size) * Math.PI * 12) * 18;
    const shade = Math.round(128 + wave);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, size, 2);
  }

  // Fine sand grain speckle
  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    const v = 105 + ((i * 29) % 48);
    ctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createMetalDeckTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, size, size);

  // Panel grid seams
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4;
  for (let i = 0; i <= size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Subtle corner rivets
  ctx.fillStyle = '#64748b';
  for (let gx = 0; gx < size; gx += 64) {
    for (let gy = 0; gy < size; gy += 64) {
      ctx.fillRect(gx + 8, gy + 8, 4, 4);
      ctx.fillRect(gx + 52, gy + 8, 4, 4);
      ctx.fillRect(gx + 8, gy + 52, 4, 4);
      ctx.fillRect(gx + 52, gy + 52, 4, 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createGasGiantTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#5b21b6');
  grad.addColorStop(0.22, '#9333ea');
  grad.addColorStop(0.38, '#c084fc');
  grad.addColorStop(0.52, '#7e22ce');
  grad.addColorStop(0.68, '#a855f7');
  grad.addColorStop(0.84, '#6d28d9');
  grad.addColorStop(1, '#3b0764');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Atmospheric swirl bands
  for (let i = 0; i < 16; i++) {
    const y = (i / 16) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(243, 232, 255, 0.14)' : 'rgba(46, 16, 101, 0.18)';
    ctx.fillRect(0, y, size, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createTerraPlanetTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  // Ocean base
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(0, 0, size, size);

  // Stylized alien continents
  ctx.fillStyle = '#22c55e';
  const blobs: Array<[number, number, number, number]> = [
    [55, 90, 48, 34],
    [130, 75, 58, 38],
    [195, 130, 44, 42],
    [95, 168, 52, 30],
    [32, 185, 36, 24],
  ];
  for (const [cx, cy, rx, ry] of blobs) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft swirling clouds
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  for (let i = 0; i < 18; i++) {
    const x = (i * 43) % size;
    const y = 24 + ((i * 31) % (size - 48));
    ctx.beginPath();
    ctx.ellipse(x, y, 28, 7, -0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = createCanvas(size);

  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.65)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.28)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSpiralGalaxyTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Galactic core glow
  const core = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 0.45);
  core.addColorStop(0, 'rgba(255, 245, 230, 0.95)');
  core.addColorStop(0.18, 'rgba(192, 132, 252, 0.65)');
  core.addColorStop(0.5, 'rgba(56, 189, 248, 0.24)');
  core.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // Spiral arms
  for (let arm = 0; arm < 2; arm++) {
    const baseAngle = arm * Math.PI;
    for (let i = 0; i < 160; i++) {
      const t = i / 160;
      const angle = baseAngle + t * Math.PI * 2.6;
      const r = 8 + t * (size * 0.42);
      const jitter = ((i * 37) % 13) - 6;
      const x = cx + Math.cos(angle) * r + jitter;
      const y = cy + Math.sin(angle) * r * 0.72 + jitter * 0.6;
      const alpha = (1 - t) * 0.45;
      ctx.fillStyle = i % 3 === 0
        ? `rgba(125, 211, 252, ${alpha})`
        : `rgba(216, 180, 254, ${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, 2.2 + (1 - t) * 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNebulaTexture(primaryHex: string, secondaryHex: string): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  ctx.clearRect(0, 0, size, size);
  const blobs = [
    [128, 128, 110, primaryHex, 0.42],
    [90, 108, 78, secondaryHex, 0.36],
    [166, 144, 82, primaryHex, 0.32],
    [128, 150, 65, '#f8fafc', 0.14],
  ] as const;

  for (const [bx, by, br, col, alpha] of blobs) {
    const g = ctx.createRadialGradient(bx, by, 4, bx, by, br);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBiomePlanetTexture(
  biome: import('./types').PlanetBiome,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  seed: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  let s = seed >>> 0 || 1;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Base planet gradient
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, secondaryHex);
  grad.addColorStop(0.5, primaryHex);
  grad.addColorStop(1, secondaryHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  if (biome === 'Desert') {
    ctx.fillStyle = secondaryHex;
    ctx.globalAlpha = 0.35;
    for (let y = 0; y < size; y += 14) {
      ctx.beginPath();
      ctx.ellipse(size * 0.5, y + Math.sin(y * 0.1 + rand()) * 6, size * 0.65, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = i % 2 === 0 ? accentHex : secondaryHex;
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, 3 + rand() * 8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome === 'Jungle') {
    for (let i = 0; i < 34; i++) {
      ctx.fillStyle = i % 3 === 0 ? accentHex : secondaryHex;
      ctx.globalAlpha = 0.48;
      ctx.beginPath();
      ctx.ellipse(rand() * size, rand() * size, 12 + rand() * 24, 9 + rand() * 18, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.globalAlpha = 1;
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.ellipse(rand() * size, 28 + rand() * (size - 56), 24 + rand() * 22, 6, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome === 'Ice') {
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.48;
    for (let i = 0; i < 26; i++) {
      ctx.lineWidth = 1 + rand() * 2.5;
      const x0 = rand() * size;
      const y0 = rand() * size;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + (rand() - 0.5) * 70, y0 + (rand() - 0.5) * 45);
      ctx.stroke();
    }
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.25;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, 8 + rand() * 18, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome === 'Lava') {
    // Glowing magma fissures over dark basalt crust
    ctx.strokeStyle = accentHex;
    for (let i = 0; i < 28; i++) {
      ctx.lineWidth = 1.5 + rand() * 3.5;
      ctx.globalAlpha = 0.72 + rand() * 0.25;
      let x = rand() * size;
      let y = rand() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let seg = 0; seg < 4; seg++) {
        x += (rand() - 0.5) * 44;
        y += (rand() - 0.5) * 44;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (biome === 'Ocean') {
    // Archipelago islands + cloud bands
    ctx.fillStyle = secondaryHex;
    ctx.globalAlpha = 0.85;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.ellipse(rand() * size, 30 + rand() * (size - 60), 10 + rand() * 22, 8 + rand() * 14, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.globalAlpha = 1;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.ellipse(rand() * size, 20 + rand() * (size - 40), 26 + rand() * 20, 5, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome === 'Crystal') {
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = i % 2 === 0 ? accentHex : secondaryHex;
      ctx.globalAlpha = 0.38;
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 8 + rand() * 20;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r * 0.8, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r * 0.8, cy);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // Alien swirling bioluminescent bands & spore craters
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = i % 2 === 0 ? accentHex : secondaryHex;
      ctx.globalAlpha = 0.36;
      ctx.beginPath();
      ctx.ellipse(rand() * size, rand() * size, 16 + rand() * 34, 6 + rand() * 14, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}


