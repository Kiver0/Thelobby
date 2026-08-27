import { useEffect, useRef } from "react";

const W = 480;
const H = 270;

/** Animated VHS static used behind the menu, loading and pause screens. */
export default function VhsBackground() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = W;
    canvas.height = H;
    const image = ctx.createImageData(W, H);
    let raf = 0;
    let alive = true;

    const frame = (t: number) => {
      if (!alive) return;
      raf = requestAnimationFrame(frame);

      const data = image.data;
      for (let y = 0; y < H; y++) {
        let base = 10 + Math.random() * 35;
        if (y % 2 === 0) base *= 0.72;
        for (let x = 0; x < W; x++) {
          const idx = (y * W + x) * 4;
          const v = base + Math.random() * 22;
          data[idx] = v * 0.32;
          data[idx + 1] = v * 0.55;
          data[idx + 2] = Math.min(255, v * 1.15 + 22);
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(image, 0, 0);

      const grad = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * 0.72);
      grad.addColorStop(0, "rgba(10,20,55,0)");
      grad.addColorStop(1, "rgba(0,2,12,0.78)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      if (Math.random() < 0.07) {
        const barY = Math.random() * (H - 20);
        const barH = 4 + Math.random() * 14;
        const shift = (Math.random() - 0.5) * 46;
        try {
          const strip = ctx.getImageData(0, barY, W, barH);
          ctx.putImageData(strip, shift, barY);
        } catch {
          /* ignore */
        }
        ctx.fillStyle = "rgba(255,255,255,0.06)";
        ctx.fillRect(0, barY, W, barH);
      }

      if (Math.random() < 0.02) {
        ctx.fillStyle = "rgba(180,210,255,0.14)";
        ctx.fillRect(0, 0, W, H);
      }

      const sweepY = (t / 18) % H;
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fillRect(0, sweepY, W, 2);
    };

    raf = requestAnimationFrame(frame);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, []);

  return <canvas id="vhs-bg-canvas" ref={ref} />;
}
