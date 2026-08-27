import { useCallback, useEffect, useRef, useState } from "react";
import VhsBackground from "./components/VhsBackground";
import Hud from "./components/Hud";
import { DeathLayer, LoadingLayer, MenuLayer, PauseLayer, QuitLayer } from "./components/Screens";
import { LobbyGame, type GameHud } from "./game/engine";
import { CONFIG, FLASHLIGHT_CONFIG } from "./game/config";
import { audio } from "./game/audio";

type AppState = "menu" | "loading" | "playing" | "paused" | "dead" | "quit";

const INITIAL_HUD: GameHud = {
  flashlight: { on: true, battery: FLASHLIGHT_CONFIG.BATTERY_MAX, batteryMax: FLASHLIGHT_CONFIG.BATTERY_MAX, dead: false },
  running: false,
};

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<LobbyGame | null>(null);
  const toastTimer = useRef<number | null>(null);

  const [appState, setAppState] = useState<AppState>("menu");
  const [menuFading, setMenuFading] = useState(false);
  const [loadingVisible, setLoadingVisible] = useState(false);
  const [pauseVisible, setPauseVisible] = useState(false);
  const [hud, setHud] = useState<GameHud>(INITIAL_HUD);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1400);
  }, []);

  /* ---------------- engine bootstrap (once) ---------------- */
  useEffect(() => {
    if (!containerRef.current || gameRef.current) return;
    const game = new LobbyGame(containerRef.current, {
      onPauseRequest: () => {
        game.pause();
        setPauseVisible(false);
        setAppState("paused");
        requestAnimationFrame(() => setPauseVisible(true));
      },
      onDeath: () => setAppState("dead"),
      onHud: (next) => setHud(next),
      onToast: showToast,
    });
    gameRef.current = game;

    return () => {
      game.dispose();
      gameRef.current = null;
    };
  }, [showToast]);

  /* ---------------- menu -> loading -> play ---------------- */
  useEffect(() => {
    if (appState !== "loading") return;
    const hide = window.setTimeout(() => setLoadingVisible(false), CONFIG.LOADING_DURATION);
    const go = window.setTimeout(() => {
      setAppState("playing");
      gameRef.current?.beginPlay();
    }, CONFIG.LOADING_DURATION + 700);
    return () => {
      clearTimeout(hide);
      clearTimeout(go);
    };
  }, [appState]);

  const handlePlay = () => {
    audio.uiClick();
    setMenuFading(true);
    window.setTimeout(() => {
      setLoadingVisible(true);
      setAppState("loading");
    }, 700);
  };

  const handleResume = () => {
    audio.uiClick();
    setPauseVisible(false);
    window.setTimeout(() => {
      setAppState("playing");
      gameRef.current?.resume();
    }, 400);
  };

  const handleQuitToMenu = () => {
    audio.uiClick();
    setPauseVisible(false);
    window.setTimeout(() => {
      gameRef.current?.toMenu();
      setMenuFading(false);
      setAppState("menu");
    }, 500);
  };

  const handleReconnect = () => {
    audio.uiClick();
    setAppState("playing");
    gameRef.current?.respawn();
  };

  const handleQuitGame = () => {
    audio.uiClick();
    gameRef.current?.toMenu();
    window.setTimeout(() => setAppState("quit"), 250);
  };

  const showVhs = appState === "menu" || appState === "loading" || appState === "paused";

  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      <div ref={containerRef} className="absolute inset-0" />

      {showVhs && <VhsBackground />}

      {appState === "playing" && <Hud hud={hud} toast={toast} />}

      {appState === "menu" && (
        <MenuLayer
          fading={menuFading}
          onPlay={handlePlay}
          onSettings={() => audio.uiClick()}
          onQuit={handleQuitGame}
        />
      )}

      {appState === "loading" && (
        <LoadingLayer duration={CONFIG.LOADING_DURATION} visible={loadingVisible} />
      )}

      {appState === "paused" && (
        <PauseLayer
          visible={pauseVisible}
          onResume={handleResume}
          onQuit={handleQuitToMenu}
          onReplaceBattery={() => {
            audio.uiClick();
            gameRef.current?.replaceBattery();
          }}
          battery={hud.flashlight.battery}
          flashlightOn={hud.flashlight.on}
        />
      )}

      {appState === "dead" && <DeathLayer onReconnect={handleReconnect} />}

      {appState === "quit" && <QuitLayer />}
    </div>
  );
}
