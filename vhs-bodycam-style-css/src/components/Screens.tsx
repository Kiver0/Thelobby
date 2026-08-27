import { useEffect, useState } from "react";

/* ===================== MAIN MENU ===================== */
export function MenuLayer({
  fading,
  onPlay,
  onQuit,
  onSettings,
}: {
  fading: boolean;
  onPlay: () => void;
  onQuit: () => void;
  onSettings: () => void;
}) {
  const opacity = fading ? 0 : 1;
  return (
    <div id="menu-layer">
      <div className="menu-content" style={{ opacity }}>
        <div className="vhs-mega-title">The Lobby</div>
        <div className="menu-subtitle">
          ▮ NO SIGNAL &nbsp;/&nbsp; TAPE INSERTED &nbsp;/&nbsp; PLAY TO BEGIN ▮
        </div>
      </div>
      <div className="vhs-menu-list" style={{ opacity }}>
        <button className="vhs-menu-item" onClick={onPlay}>
          Play
        </button>
        <button className="vhs-menu-item disabled-item" onClick={onSettings}>
          Settings
          <div className="coming-soon-popup">[COMING SOON]</div>
        </button>
        <button className="vhs-menu-item" onClick={onQuit}>
          Quit
        </button>
      </div>
    </div>
  );
}

/* ===================== LOADING ===================== */
export function LoadingLayer({ duration, visible }: { duration: number; visible: boolean }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const id = window.setInterval(() => {
      setElapsed(Math.min((performance.now() - start) / 1000, duration / 1000));
    }, 50);
    return () => clearInterval(id);
  }, [duration]);

  const m = Math.floor(elapsed / 60);
  const s = Math.floor(elapsed % 60);
  const ms = Math.floor((elapsed % 1) * 10);
  const label = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${ms}`;

  return (
    <div id="loading-layer" style={{ opacity: visible ? 1 : 0 }}>
      <div className="loading-topleft">
        <div className="loading-stop">STOP</div>
        <div className="loading-sp">SP</div>
        <div className="loading-three">3</div>
      </div>
      <div className="loading-bottomleft">
        <div className="loading-label">● REC</div>
        <div className="loading-timer">{label}</div>
      </div>
      <div className="loading-center-text">
        LOADING TAPE...
        <br />
        DO NOT EJECT
      </div>
    </div>
  );
}

/* ===================== PAUSE ===================== */
export function PauseLayer({
  visible,
  onResume,
  onQuit,
  onReplaceBattery,
  battery,
  flashlightOn,
}: {
  visible: boolean;
  onResume: () => void;
  onQuit: () => void;
  onReplaceBattery: () => void;
  battery: number;
  flashlightOn: boolean;
}) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const id = window.setInterval(() => setElapsed((performance.now() - start) / 1000), 200);
    return () => clearInterval(id);
  }, []);

  const m = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const s = String(Math.floor(elapsed % 60)).padStart(2, "0");

  return (
    <div id="pause-layer" style={{ opacity: visible ? 1 : 0 }}>
      <div id="pause-center-title">
        <div className="vhs-mega-title">Paused</div>
      </div>

      <div className="pause-corner pause-tl">
        <div className="pause-label">Tape A</div>
        <button className="pause-action" onClick={onResume}>
          Resume
        </button>
        <div className="pause-hint">
          WASD MOVE · SHIFT RUN
          <br />
          F FLASHLIGHT · R SWAP CELL
          <br />
          GAMEPAD X/Y TOGGLES LIGHT
        </div>
      </div>

      <div className="pause-corner pause-tr">
        <div className="pause-label">Tape B</div>
        <button className="pause-action" onClick={onQuit}>
          Quit
        </button>
        <div className="pause-timer">PAUSED {m}:{s}</div>
      </div>

      <div className="pause-corner pause-bl">
        <div className="pause-label">Torch</div>
        <button className="pause-action" onClick={onReplaceBattery}>
          New Cell
        </button>
        <div className="pause-placeholder">
          {flashlightOn ? "LIGHT ON" : "LIGHT OFF"} · {Math.round(battery)}%
        </div>
      </div>

      <div className="pause-corner pause-br">
        <div className="pause-placeholder">SLP 4</div>
        <div className="pause-placeholder">DEST</div>
      </div>
    </div>
  );
}

/* ===================== DEATH ===================== */
export function DeathLayer({ onReconnect }: { onReconnect: () => void }) {
  useEffect(() => {
    const canvas = document.getElementById("static-canvas") as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let alive = true;

    const render = () => {
      if (!alive) return;
      raf = requestAnimationFrame(render);
      const w = (canvas.width = Math.floor(window.innerWidth / 2));
      const h = (canvas.height = Math.floor(window.innerHeight / 2));
      const img = ctx.createImageData(w, h);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const n = Math.floor(Math.random() * 255);
        d[i] = d[i + 1] = d[i + 2] = n;
        d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    };
    raf = requestAnimationFrame(render);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div id="death-layer">
      <canvas id="static-canvas" />
      <div className="death-title">CONNECTION LOST</div>
      <div style={{ zIndex: 510 }}>
        <button className="pause-action" onClick={onReconnect}>
          Reconnect
        </button>
      </div>
    </div>
  );
}

/* ===================== QUIT ===================== */
export function QuitLayer() {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "radial-gradient(circle,#0a1020 0%,#000 100%)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 10000,
      }}
    >
      <h1 style={{ color: "#d6c27a", fontSize: 58, marginBottom: 20, letterSpacing: 6 }}>
        THANKS FOR PLAYING
      </h1>
      <p style={{ color: "#888", fontSize: 18, marginBottom: 40 }}>
        You may close this tab/window to exit.
      </p>
      <button
        onClick={() => location.reload()}
        style={{
          background: "#d6c27a",
          border: "none",
          color: "#000",
          padding: "15px 30px",
          fontSize: 18,
          fontWeight: "bold",
          cursor: "pointer",
          borderRadius: 8,
          fontFamily: "inherit",
        }}
      >
        PLAY AGAIN
      </button>
    </div>
  );
}
