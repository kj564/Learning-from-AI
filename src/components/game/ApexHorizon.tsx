"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Game } from "@/game/engine";
import { HudState, WeaponId, WEAPONS, SaveData } from "@/game/types";
import { StartScreen } from "./StartScreen";
import { Hud } from "./Hud";
import { PauseMenu } from "./PauseMenu";
import { UpgradeMenu } from "./UpgradeMenu";
import { GameOverScreen } from "./GameOverScreen";

export default function ApexHorizon() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<Game | null>(null);
  const [started, setStarted] = useState(false);
  const [hud, setHud] = useState<HudState | null>(null);
  const [save, setSave] = useState<SaveData | null>(null);
  const [menu, setMenu] = useState<"none" | "pause" | "upgrade">("none");
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (!canvasRef.current || gameRef.current) return;
    const g = new Game();
    gameRef.current = g;
    g.onHud(setHud);
    g.onSave(setSave);
    g.mount(canvasRef.current);
    g.setPaused(true);
    return () => { g.dispose(); gameRef.current = null; };
  }, []);

  useEffect(() => {
    const g = gameRef.current;
    if (!g) return;
    g.setPaused(menu !== "none" || !started);
  }, [menu, started]);

  const handleStart = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    setStarted(true);
    setMenu("none");
    g.setPaused(false);
    // unlock audio on user gesture
    import("@/game/audio").then(({ audio }) => { audio.init(); audio.resume(); audio.startMusic(); audio.setLayer(1); });
  }, []);

  const handleResume = useCallback(() => setMenu("none"), []);
  const handleOpenUpgrade = useCallback(() => setMenu("upgrade"), []);
  const handleOpenPause = useCallback(() => setMenu("pause"), []);
  const handleRestart = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    g.restart(); setMenu("none"); setStarted(true); g.setPaused(false);
  }, []);

  const toggleMute = useCallback(() => {
    const m = !muted; setMuted(m);
    import("@/game/audio").then(({ audio }) => audio.setMuted(m));
  }, [muted]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Tab") {
        e.preventDefault();
        if (!started) return;
        setMenu((m) => (m === "none" ? "pause" : "none"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [started]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black select-none">
      <canvas ref={canvasRef} className="block w-full h-full" />

      {started && hud && (
        <Hud
          hud={hud}
          onOpenPause={handleOpenPause}
          onOpenUpgrade={handleOpenUpgrade}
          muted={muted}
          onToggleMute={toggleMute}
        />
      )}

      {!started && <StartScreen onStart={handleStart} />}

      {started && menu === "pause" && (
        <PauseMenu
          onResume={handleResume}
          onUpgrade={handleOpenUpgrade}
          onRestart={handleRestart}
          muted={muted}
          onToggleMute={toggleMute}
        />
      )}

      {started && menu === "upgrade" && save && hud && (
        <UpgradeMenu
          save={save}
          hud={hud}
          onUpgrade={(id) => gameRef.current?.upgradeWeapon(id)}
          onUnlock={(id) => gameRef.current?.unlockWeapon(id)}
          onUnlockAll={() => gameRef.current?.unlockAllWeapons()}
          onClose={() => setMenu("none")}
        />
      )}

      {hud?.gameOver && (
        <GameOverScreen victory={false} onRestart={handleRestart} />
      )}
      {hud?.victory && (
        <GameOverScreen victory onRestart={handleRestart} />
      )}
    </div>
  );
}

export { WEAPONS };
export type { WeaponId };
