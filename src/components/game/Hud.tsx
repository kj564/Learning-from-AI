"use client";

import { HudState, WEAPONS, WeaponId } from "@/game/types";

interface Props {
  hud: HudState;
  onOpenPause: () => void;
  onOpenUpgrade: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export function Hud({ hud, onOpenPause, onOpenUpgrade, muted, onToggleMute }: Props) {
  const hpPct = (hud.hp / hud.maxHp) * 100;
  const mpPct = (hud.magic / hud.maxMagic) * 100;
  const ragePct = (hud.rage / hud.maxRage) * 100;
  const weapon = WEAPONS[hud.weaponId];
  const speedKmh = Math.round(Math.abs(hud.speed) * 7.2);

  return (
    <div className="absolute inset-0 z-20 pointer-events-none font-sans text-white">
      {/* ===== TOP-LEFT: GoW-style arc HUD (HP/Magic + Rage) ===== */}
      <div className="absolute top-4 left-4 pointer-events-none">
        <div className="relative" style={{ width: 220, height: 200 }}>
          {/* Outer glow ring */}
          <svg width="220" height="200" viewBox="0 0 220 200" className="absolute inset-0">
            <defs>
              <linearGradient id="hpGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#7CFC8A" />
                <stop offset="100%" stopColor="#2a9d3f" />
              </linearGradient>
              <linearGradient id="mpGrad" x1="1" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#5dc8ff" />
                <stop offset="100%" stopColor="#1a5a9c" />
              </linearGradient>
              <linearGradient id="rageGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#ffd54a" />
                <stop offset="100%" stopColor="#ff7a18" />
              </linearGradient>
              <filter id="glow"><feGaussianBlur stdDeviation="3" /></filter>
            </defs>

            {/* HP arc (left half) */}
            <ArcBar pct={hpPct} side="left" grad="hpGrad" track="#1f2a1f" />
            {/* Magic arc (right half) */}
            <ArcBar pct={mpPct} side="right" grad="mpGrad" track="#16242f" />

            {/* Rage bar (bottom, full width) */}
            <rect x="35" y="150" width="150" height="9" rx="4" fill="#2a1f0a" stroke="#5a3a10" strokeWidth="1" />
            <rect x="36" y="151" width={Math.max(0, (148 * ragePct) / 100)} height="7" rx="3.5" fill="url(#rageGrad)"
              style={{ filter: hud.rageActive ? "drop-shadow(0 0 8px #ffaa1c)" : (ragePct >= 100 ? "drop-shadow(0 0 6px #ffaa1c)" : "none") }}
            />
            {hud.rageActive && (
              <rect x="36" y="151" width="148" height="7" rx="3.5" fill="#fff" opacity="0.3">
                <animate attributeName="opacity" values="0.1;0.4;0.1" dur="0.5s" repeatCount="indefinite" />
              </rect>
            )}
          </svg>

          {/* Center weapon emblem */}
          <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ paddingTop: 28 }}>
            <div className="w-16 h-16 rounded-full flex items-center justify-center relative"
              style={{
                background: `radial-gradient(circle, ${weapon.trailColor}33 0%, #000000aa 70%)`,
                border: `2px solid ${weapon.trailColor}`,
                boxShadow: `0 0 16px ${weapon.trailColor}66, inset 0 0 12px #000`,
              }}
            >
              <WeaponIcon id={hud.weaponId} />
            </div>
            <div className="mt-1 text-[10px] font-bold tracking-widest text-amber-200/90 uppercase" style={{ fontFamily: "'Georgia', serif" }}>
              {weapon.name}
            </div>
            <div className="text-[9px] text-stone-300/70">Lv {hud.weaponLevel}/5</div>
            {/* magic ready dot */}
            {hud.magic >= 35 && (
              <div className="mt-0.5 text-[8px] text-sky-300 font-bold tracking-wider animate-pulse">[Q] {weapon.magicName}</div>
            )}
          </div>

          {/* Red Orb counter */}
          <div className="absolute -bottom-1 left-1 flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm" style={{ background: "linear-gradient(135deg,#ff3320,#aa1100)", boxShadow: "0 0 6px #ff3320" }} />
            <span className="font-mono font-bold text-sm text-amber-100" style={{ textShadow: "0 0 6px #000" }}>
              {hud.redOrbs.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* ===== TOP-RIGHT: Combo Meter + Radar ===== */}
      <div className="absolute top-4 right-4 flex flex-col items-end gap-2">
        {/* Combo meter */}
        <div className="relative h-16 flex items-center justify-end" style={{ minWidth: 180 }}>
          {hud.combo > 1 && (
            <div className="flex flex-col items-end">
              <div
                className="font-black leading-none"
                style={{
                  fontFamily: "'Georgia', serif",
                  fontSize: Math.min(72, 24 + hud.combo * 0.6),
                  color: hud.combo >= 100 ? "#ffd54a" : hud.combo >= 50 ? "#ff8a3c" : hud.combo >= 25 ? "#ff5722" : "#ffffff",
                  textShadow: "0 0 14px rgba(255,87,34,0.8), 0 3px 0 #4a0c00, 0 4px 10px #000",
                  transform: `scale(${1 + Math.min(0.3, hud.combo * 0.002)}) skewX(-6deg)`,
                  transition: "all 0.1s",
                }}
              >
                {hud.combo}
                <span className="text-2xl ml-1 align-top">HITS</span>
              </div>
              {hud.comboLabel && (
                <div className="text-xs font-black tracking-widest text-amber-300 -mt-1"
                  style={{ fontFamily: "'Georgia', serif", textShadow: "0 0 10px #ff5722, 0 2px 0 #000" }}
                >
                  {hud.comboLabel} ×{hud.comboMultiplier.toFixed(2)}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Mini radar */}
        <Radar hud={hud} />
      </div>

      {/* ===== BOTTOM-RIGHT: Speedometer + Weapon slots ===== */}
      <div className="absolute bottom-4 right-4 flex items-end gap-3">
        {/* Weapon slots 1-4 */}
        <div className="flex gap-1.5 mb-1">
          {(["mandau","gada","cambuk","pedang"] as WeaponId[]).map((id, i) => {
            const unlocked = hud.unlockedWeapons.includes(id);
            const active = hud.weaponId === id;
            const w = WEAPONS[id];
            return (
              <div key={id}
                className="relative w-12 h-12 rounded-md flex flex-col items-center justify-center"
                style={{
                  background: unlocked ? (active ? `linear-gradient(180deg, ${w.trailColor}55, #1a1a1a)` : "linear-gradient(180deg,#2a2a2a,#111)") : "rgba(10,10,10,0.6)",
                  border: `2px solid ${active ? w.trailColor : unlocked ? "#555" : "#333"}`,
                  boxShadow: active ? `0 0 14px ${w.trailColor}aa` : "none",
                  opacity: unlocked ? 1 : 0.4,
                }}
              >
                <span className="absolute top-0.5 left-1 text-[9px] font-mono text-amber-300/80">{i + 1}</span>
                {unlocked ? <WeaponIcon id={id} small /> : <LockIcon chapter={w.chapter} />}
                <span className="text-[8px] text-stone-300 mt-0.5 leading-none text-center px-0.5">
                  {unlocked ? `Lv${hud.weaponId === id ? hud.weaponLevel : "?"}` : `Bab ${w.chapter}`}
                </span>
              </div>
            );
          })}
        </div>

        {/* Speedometer */}
        <div className="relative w-24 h-24 flex flex-col items-center justify-center rounded-full"
          style={{
            background: "radial-gradient(circle at center, #1a1a1a 0%, #050505 100%)",
            border: "2px solid #ff8a3c",
            boxShadow: "0 0 14px rgba(255,138,60,0.4), inset 0 0 10px #000",
          }}
        >
          <div className="font-mono font-black text-2xl text-amber-300 leading-none" style={{ textShadow: "0 0 8px #ff8a3c" }}>
            {speedKmh}
          </div>
          <div className="text-[9px] text-stone-400 tracking-widest">KM/H</div>
          <div className="absolute bottom-2 text-[9px] text-sky-400 font-mono">
            {speedKmh === 0 ? "N" : speedKmh < 60 ? "D" : speedKmh < 130 ? "S" : "B"}{hud.speed < 0 ? "R" : ""}
          </div>
        </div>
      </div>

      {/* ===== TOP-CENTER: Boss bar + objective ===== */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 w-full max-w-2xl px-4">
        {hud.bossActive && (
          <div className="w-full max-w-lg">
            <div className="text-center text-xs font-black tracking-[0.3em] text-red-400 mb-1"
              style={{ fontFamily: "'Georgia', serif", textShadow: "0 0 10px #ff0000, 0 2px 0 #000" }}
            >
              {hud.bossName}
              <span className="ml-2 text-stone-400 tracking-normal text-[10px] font-normal">
                Fase {hud.bossPhase + 1}
              </span>
            </div>
            <div className="relative h-4 w-full rounded-sm overflow-hidden"
              style={{ background: "#1a0808", border: "1px solid #6a1a08", boxShadow: "0 0 14px rgba(255,0,0,0.4)" }}
            >
              <div className="absolute inset-0 transition-all duration-200"
                style={{
                  width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%`,
                  background: "linear-gradient(90deg,#ff1a08 0%,#ff5722 50%,#ff8a3c 100%)",
                  boxShadow: "0 0 10px #ff5722 inset",
                }}
              />
              <div className="absolute inset-0 flex items-center justify-center text-[10px] font-mono text-white/90">
                {Math.max(0, Math.ceil(hud.bossHp))} / {Math.ceil(hud.bossMaxHp)}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ===== BOTTOM-LEFT: Objective + chapter ===== */}
      <div className="absolute bottom-4 left-4 max-w-xs">
        <div className="text-[10px] tracking-widest text-amber-300/70 font-bold">BAB {hud.chapter} · {hud.district.toUpperCase()}</div>
        <div className="text-xs sm:text-sm text-stone-100/90 leading-snug" style={{ textShadow: "0 1px 4px #000" }}>
          {hud.objective}
        </div>
        {hud.enemiesRemaining > 0 && (
          <div className="text-[10px] text-red-300/80 mt-0.5">Musuh: {hud.enemiesRemaining} · Kill: {hud.enemiesKilled}</div>
        )}
      </div>

      {/* ===== Center: QTE / Finisher prompt ===== */}
      {hud.finisherReady && !hud.victory && (
        <div className="absolute left-1/2 top-[58%] -translate-x-1/2 pointer-events-none">
          <div className="px-6 py-2 rounded-md text-center"
            style={{ background: "rgba(0,0,0,0.7)", border: "2px solid #ffd54a", boxShadow: "0 0 20px #ffd54a88" }}
          >
            <div className="text-[10px] text-amber-300 tracking-widest font-bold animate-pulse">BRUTAL FINISHER</div>
            <div className="text-3xl font-black text-amber-200" style={{ fontFamily: "'Georgia'", textShadow: "0 0 12px #ffd54a" }}>
              TEKAN [E]
            </div>
          </div>
        </div>
      )}

      {/* ===== Notice toast (transient) ===== */}
      {hud.notice && (
        <div key={hud.noticeKey} className="absolute left-1/2 top-[42%] -translate-x-1/2 pointer-events-none">
          <div className="px-5 py-2 rounded text-center text-sm sm:text-base text-amber-100 font-bold"
            style={{
              background: "rgba(20,10,4,0.78)",
              border: "1px solid rgba(255,138,60,0.5)",
              boxShadow: "0 4px 20px rgba(0,0,0,0.6)",
              textShadow: "0 1px 4px #000",
              animation: "noticePop 0.4s ease-out",
            }}
          >
            {hud.notice}
          </div>
        </div>
      )}

      {/* ===== Top-right tiny control buttons ===== */}
      <div className="absolute top-2 right-2 flex gap-1.5 pointer-events-auto z-30">
        <IconBtn onClick={onOpenUpgrade} title="Upgrade (Tab/Esc)">$</IconBtn>
        <IconBtn onClick={onOpenPause} title="Pause (Esc)">❚❚</IconBtn>
        <IconBtn onClick={onToggleMute} title="Mute">{muted ? "🔇" : "🔊"}</IconBtn>
      </div>

      {/* Rage overlay vignette */}
      {hud.rageActive && (
        <div className="absolute inset-0 pointer-events-none"
          style={{ boxShadow: "inset 0 0 200px rgba(255,138,60,0.4)", background: "radial-gradient(ellipse at center, transparent 40%, rgba(255,87,34,0.18) 100%)" }}
        />
      )}

      {/* Damage vignette when low HP */}
      {hpPct <= 25 && hud.hp > 0 && (
        <div className="absolute inset-0 pointer-events-none"
          style={{ boxShadow: "inset 0 0 180px rgba(255,0,0,0.5)", animation: "pulse 1.2s infinite" }}
        />
      )}

      <style jsx global>{`
        @keyframes noticePop { 0% { transform: scale(0.85); opacity: 0 } 50% { transform: scale(1.05) } 100% { transform: scale(1); opacity: 1 } }
        @keyframes pulse { 0%,100% { opacity: 0.6 } 50% { opacity: 1 } }
      `}</style>
    </div>
  );
}

// ---- Arc bar helper ----
function ArcBar({ pct, side, grad, track }: { pct: number; side: "left" | "right"; grad: string; track: string }) {
  // half circle arc from top (90deg) spanning 180 degrees
  const cx = 110, cy = 110, r = 78, rw = 9;
  const startA = side === "left" ? Math.PI * 0.95 : Math.PI * 0.05;
  const endA = side === "left" ? Math.PI * 1.95 : Math.PI * 0.95;
  // we draw using stroke-dasharray on a path
  const p = arcPath(cx, cy, r, startA, endA);
  const trackPath = arcPath(cx, cy, r, startA, endA);
  const len = approxArcLen(r, startA, endA);
  const fillLen = (len * Math.max(0, Math.min(100, pct))) / 100;
  return (
    <>
      <path d={trackPath} stroke={track} strokeWidth={rw + 2} fill="none" strokeLinecap="round" />
      <path d={p} stroke={`url(#${grad})`} strokeWidth={rw} fill="none" strokeLinecap="round"
        strokeDasharray={`${fillLen} ${len}`}
        style={{ filter: "drop-shadow(0 0 4px rgba(255,255,255,0.3))" }}
      />
    </>
  );
}
function arcPath(cx: number, cy: number, r: number, a1: number, a2: number) {
  const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
  const x2 = cx + r * Math.cos(a2), y2 = cy + r * Math.sin(a2);
  const large = Math.abs(a2 - a1) > Math.PI ? 1 : 0;
  const sweep = a2 > a1 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} ${sweep} ${x2} ${y2}`;
}
function approxArcLen(r: number, a1: number, a2: number) {
  return r * Math.abs(a2 - a1);
}

// ---- Radar ----
function Radar({ hud }: { hud: HudState }) {
  // we render a static radar with the player as center; enemies are not in hud state individually,
  // so we approximate by showing count + chapter marker. We add a faux sweep for life.
  const size = 84;
  return (
    <div className="relative rounded-full overflow-hidden"
      style={{
        width: size, height: size,
        background: "radial-gradient(circle at center, rgba(20,30,20,0.7) 0%, rgba(0,0,0,0.85) 100%)",
        border: "1.5px solid rgba(120,200,120,0.5)",
        boxShadow: "0 0 10px rgba(80,200,120,0.3)",
      }}
    >
      {/* range rings */}
      <div className="absolute inset-2 rounded-full border border-green-500/30" />
      <div className="absolute inset-4 rounded-full border border-green-500/20" />
      {/* cross */}
      <div className="absolute left-1/2 top-0 bottom-0 w-px bg-green-500/20" />
      <div className="absolute top-1/2 left-0 right-0 h-px bg-green-500/20" />
      {/* player dot */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-amber-300"
        style={{ boxShadow: "0 0 6px #ffd54a" }} />
      {/* sweep */}
      <div className="absolute inset-0 origin-center" style={{ animation: "radarSweep 3s linear infinite" }}>
        <div className="absolute left-1/2 top-1/2 w-px h-1/2 bg-gradient-to-t from-green-400/70 to-transparent origin-bottom" />
      </div>
      {/* enemies as red dots (we use count to scatter) */}
      {Array.from({ length: Math.min(hud.enemiesRemaining, 6) }).map((_, i) => {
        const ang = (i / 6) * Math.PI * 2 + 0.3;
        const rr = 18 + (i % 3) * 8;
        return (
          <div key={i} className="absolute w-1.5 h-1.5 rounded-full bg-red-500"
            style={{
              left: `calc(50% + ${Math.cos(ang) * rr}px)`,
              top: `calc(50% + ${Math.sin(ang) * rr}px)`,
              transform: "translate(-50%,-50%)",
              boxShadow: "0 0 4px #ff0000",
            }}
          />
        );
      })}
      {/* boss marker */}
      {hud.bossActive && (
        <div className="absolute w-2.5 h-2.5 -translate-x-1/2 -translate-y-1/2"
          style={{ left: "50%", top: "20%", background: "#ff1a08", clipPath: "polygon(50% 0,100% 50%,50% 100%,0 50%)", boxShadow: "0 0 8px #ff1a08" }}
        />
      )}
      <style jsx>{`@keyframes radarSweep { from { transform: rotate(0) } to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}

// ---- Icons ----
function WeaponIcon({ id, small }: { id: WeaponId; small?: boolean }) {
  const s = small ? 20 : 28;
  const c = WEAPONS[id].trailColor;
  const stroke = { stroke: c, strokeWidth: 2, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (id === "mandau") {
    // crossed blades with chain
    return (
      <svg width={s} height={s} viewBox="0 0 24 24">
        <path d="M4 4 L20 20 M20 4 L4 20" {...stroke} />
        <circle cx="12" cy="12" r="2.5" fill={c} />
      </svg>
    );
  }
  if (id === "gada") {
    // hammer / mace
    return (
      <svg width={s} height={s} viewBox="0 0 24 24">
        <rect x="4" y="9" width="16" height="6" rx="1" {...stroke} />
        <path d="M12 15 V21" {...stroke} />
      </svg>
    );
  }
  if (id === "cambuk") {
    // lightning whip
    return (
      <svg width={s} height={s} viewBox="0 0 24 24">
        <path d="M4 12 L9 8 L11 12 L15 8 L18 13" {...stroke} />
        <path d="M9 4 L7 7 M15 4 L17 7" {...stroke} />
      </svg>
    );
  }
  // pedang — light blade
  return (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <path d="M12 2 L13 16 L12 20 L11 16 Z" {...stroke} />
      <path d="M8 6 H16" {...stroke} />
    </svg>
  );
}

function LockIcon({ chapter }: { chapter: number }) {
  return (
    <div className="flex flex-col items-center justify-center">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2">
        <rect x="5" y="10" width="14" height="10" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </svg>
    </div>
  );
}

function IconBtn({ onClick, children, title }: { onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button onClick={onClick} title={title}
      className="w-8 h-8 rounded-md flex items-center justify-center text-xs font-bold text-amber-200 bg-stone-900/70 border border-amber-700/50 hover:bg-stone-800 hover:border-amber-500 transition-colors"
    >
      {children}
    </button>
  );
}
