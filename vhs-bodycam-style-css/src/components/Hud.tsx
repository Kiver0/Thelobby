import { useEffect, useState } from "react";
import type { GameHud } from "../game/engine";

const STATUSES = ["TRACKING OK", "SIGNAL LOW", "TRACKING...", "REC STABLE", "AUTO FOCUS"];

function batteryBar(pct: number) {
  const filled = Math.round((pct / 100) * 16);
  return "█".repeat(Math.max(0, filled)) + "░".repeat(Math.max(0, 16 - filled));
}

export default function Hud({ hud, toast }: { hud: GameHud; toast: string | null }) {
  const [clock, setClock] = useState("");
  const [status, setStatus] = useState(STATUSES[0]);
  const [glitch, setGlitch] = useState(false);

  useEffect(() => {
    const tick = () => {
      const n = new Date();
      const p = (v: number) => String(v).padStart(2, "0");
      setClock(`${p(n.getHours())}:${p(n.getMinutes())}:${p(n.getSeconds())}`);
    };
    tick();
    const clockId = window.setInterval(tick, 1000);
    const statusId = window.setInterval(
      () => setStatus(STATUSES[Math.floor(Math.random() * STATUSES.length)]),
      3500,
    );
    let glitchId = 0;
    const scheduleGlitch = () => {
      glitchId = window.setTimeout(() => {
        setGlitch(true);
        window.setTimeout(() => setGlitch(false), 150);
        scheduleGlitch();
      }, 3000 + Math.random() * 6000);
    };
    scheduleGlitch();
    return () => {
      clearInterval(clockId);
      clearInterval(statusId);
      clearTimeout(glitchId);
    };
  }, []);

  const battery = Math.round(hud.flashlight.battery);
  const battClass = battery <= 10 ? "fl-batt-crit" : battery <= 25 ? "fl-batt-warn" : "fl-batt-ok";

  return (
    <div id="ui-layer" className={glitch ? "glitch-flash" : undefined}>
      <div className="scanlines" />
      <div className="lens-vignette" />
      <div className="corner-bracket tl" />
      <div className="corner-bracket tr" />
      <div className="corner-bracket bl" />
      <div className="corner-bracket br" />

      <div className="vhs-text rec-group">
        <span className="rec-dot">●</span>
        <span>REC </span>
        <span>{clock}</span>
      </div>

      <div className="hud-timestamp">
        <div>CAM 02 - LOBBY</div>
        <div>{status}</div>
      </div>

      <div className="hud-readout-left">
        <div>MODE: SP</div>
        <div>{hud.running ? "GAIT: RUN" : "GAIT: WALK"}</div>

        <div className="flashlight-hud">
          <div className="fl-state-line">
            <span>🔦</span>
            <span className={hud.flashlight.on ? "fl-state-on" : "fl-state-off"}>
              {hud.flashlight.on ? "ON" : "OFF"}
            </span>
          </div>
          <div className="fl-batt-line">
            <span>BATTERY</span>
            <span className={`fl-batt-bar ${battClass}`}>{batteryBar(battery)}</span>
            <span className={battClass}>{battery}%</span>
          </div>
        </div>
      </div>

      <div className="hud-readout-right">
        <div>ISO 3200</div>
        <div>F/1.8 AUTO</div>
        <div style={{ marginTop: 8, opacity: 0.75 }}>[F] LIGHT · [R] CELL</div>
      </div>

      <div className={`fl-toast${toast ? " visible" : ""}`}>{toast ?? ""}</div>
    </div>
  );
}
