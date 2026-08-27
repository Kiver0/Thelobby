import * as THREE from "three";

/** Procedural, self-contained Backrooms surfaces (no network dependency). */

function makeCanvas(size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return { c, ctx: c.getContext("2d")! };
}

export function createWallpaperTexture() {
  const { c, ctx } = makeCanvas(512);

  ctx.fillStyle = "#c9b45e";
  ctx.fillRect(0, 0, 512, 512);

  // vertical wallpaper stripes
  for (let x = 0; x < 512; x += 16) {
    ctx.fillStyle = (x / 16) % 2 === 0 ? "rgba(180,158,72,0.35)" : "rgba(226,207,124,0.30)";
    ctx.fillRect(x, 0, 16, 512);
  }

  // grime / water stains
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 12 + Math.random() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.02 + Math.random() * 0.07;
    g.addColorStop(0, `rgba(96,74,30,${a})`);
    g.addColorStop(1, "rgba(96,74,30,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // fine noise
  const img = ctx.getImageData(0, 0, 512, 512);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 20;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n * 0.7;
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCarpetTexture() {
  const { c, ctx } = makeCanvas(512);
  ctx.fillStyle = "#8d7c3f";
  ctx.fillRect(0, 0, 512, 512);

  // damp patches
  for (let i = 0; i < 60; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 20 + Math.random() * 90;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(58,48,20,${0.05 + Math.random() * 0.12})`);
    g.addColorStop(1, "rgba(58,48,20,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // carpet fibre noise
  const img = ctx.getImageData(0, 0, 512, 512);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 46;
    d[i] += n;
    d[i + 1] += n * 0.95;
    d[i + 2] += n * 0.6;
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCeilingTexture() {
  const { c, ctx } = makeCanvas(256);
  ctx.fillStyle = "#b9b09a";
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "rgba(60,55,45,0.55)";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 252);

  // acoustic tile speckle
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(70,66,55,${0.05 + Math.random() * 0.18})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * The "FsionZgmr Was Here" wall scrawl.
 * Drawn with the Finger Paint font so it reads as a lost person's handwriting.
 */
export function createWallMessageTexture(text: string[], onReady?: () => void) {
  const { c, ctx } = makeCanvas(1024);
  c.height = 512;

  let tex: THREE.CanvasTexture | null = null;

  const draw = () => {
    ctx.clearRect(0, 0, 1024, 512);
    ctx.font = '132px "Finger Paint", "Comic Sans MS", cursive';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    text.forEach((line, i) => {
      const y = 175 + i * 170;
      // smudged double pass for a marker-on-wallpaper feel
      ctx.fillStyle = "rgba(18,12,8,0.32)";
      ctx.fillText(line, 512 + 4, y + 5);
      ctx.fillStyle = "rgba(26,18,12,0.92)";
      ctx.fillText(line, 512, y);
    });
    if (tex) tex.needsUpdate = true;
    onReady?.();
  };

  draw();

  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  if (typeof document !== "undefined" && "fonts" in document) {
    document.fonts
      .load('132px "Finger Paint"')
      .then(() => document.fonts.ready)
      .then(() => draw())
      .catch(() => undefined);
  }

  return { texture: tex, redraw: draw };
}
