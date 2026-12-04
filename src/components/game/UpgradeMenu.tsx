"use client";

import { useState } from "react";
import { SaveData, HudState, WeaponId, WEAPONS } from "@/game/types";

interface Props {
  save: SaveData;
  hud: HudState;
  onUpgrade: (id: WeaponId) => boolean;
  onUnlock: (id: WeaponId) => boolean;
  onUnlockAll: () => void;
  onClose: () => void;
}

export function UpgradeMenu({ save, hud, onUpgrade, onUnlock, onUnlockAll, onClose }: Props) {
  const [tab, setTab] = useState<"weapons" | "artifacts" | "map">("weapons");
  const [tick, setTick] = useState(0); // force re-render after upgrade
  const allWeapons: WeaponId[] = ["mandau","gada","cambuk","pedang"];
  const redOrbs = hud.redOrbs;

  return (
    <div className="absolute inset-0 z-40 flex flex-col" style={{ background: "rgba(0,0,0,0.85)", backdropFilter: "blur(6px)" }}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-amber-700/40" style={{ background: "linear-gradient(180deg,#1a0c08,transparent)" }}>
        <div className="flex items-center gap-4">
          <h2 className="text-xl font-black text-amber-200 tracking-widest" style={{ fontFamily: "'Georgia',serif" }}>BENGKEL MIRA</h2>
          <div className="flex items-center gap-1.5 px-3 py-1 rounded bg-stone-900/70 border border-red-700/40">
            <span className="w-3 h-3 rounded-sm" style={{ background: "linear-gradient(135deg,#ff3320,#aa1100)" }} />
            <span className="font-mono font-bold text-amber-100 text-sm">{redOrbs.toLocaleString()}</span>
            <span className="text-[10px] text-stone-400">RED ORBS</span>
          </div>
        </div>
        <button onClick={onClose}
          className="px-4 py-1.5 rounded-md text-sm font-bold text-black"
          style={{ background: "linear-gradient(180deg,#ff8a3c,#e8511c)", border: "1px solid rgba(255,200,120,0.5)" }}
        >Tutup (Esc)</button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 px-4 pt-3">
        <Tab active={tab === "weapons"} onClick={() => setTab("weapons")}>Senjata & Sasis</Tab>
        <Tab active={tab === "artifacts"} onClick={() => setTab("artifacts")}>Artefak & Koleksi</Tab>
        <Tab active={tab === "map"} onClick={() => setTab("map")}>Peta Nusa Banjar</Tab>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6" style={{ scrollbarWidth: "thin" }}>
        {tab === "weapons" && (
          <div className="grid gap-3 sm:grid-cols-2 max-w-4xl mx-auto">
            {allWeapons.map((id) => {
              const w = WEAPONS[id];
              const unlocked = save.unlockedWeapons.includes(id);
              const lvl = save.weaponLevels[id];
              const nextCost = unlocked ? (lvl < w.maxLevel ? w.upgradeCosts[lvl] : null) : w.unlockCost;
              const canAfford = nextCost != null && redOrbs >= nextCost;
              return (
                <div key={id} className="rounded-lg p-4 flex flex-col gap-2"
                  style={{ background: "rgba(20,12,8,0.8)", border: `1.5px solid ${unlocked ? w.trailColor + "66" : "#333"}` }}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-md flex items-center justify-center flex-shrink-0"
                      style={{ background: `radial-gradient(circle,${w.trailColor}33,#000)`, border: `1px solid ${w.trailColor}`, opacity: unlocked ? 1 : 0.5 }}
                    >
                      <WeaponGlyph id={id} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <h3 className="font-black text-amber-100 text-base" style={{ fontFamily: "'Georgia',serif" }}>{w.name}</h3>
                        <span className="text-[10px] text-stone-400 italic">{w.subtitle}</span>
                      </div>
                      <div className="text-[10px] text-stone-400">Bab {w.chapter} · Tombol {w.key}</div>
                    </div>
                  </div>

                  {/* Level pips */}
                  <div className="flex gap-1">
                    {Array.from({ length: w.maxLevel }).map((_, i) => (
                      <div key={i} className="h-2 flex-1 rounded-sm"
                        style={{ background: i < lvl ? w.trailColor : "#2a2a2a", boxShadow: i < lvl ? `0 0 6px ${w.trailColor}` : "none" }}
                      />
                    ))}
                  </div>
                  <div className="text-[11px] text-stone-300">Level {lvl}/{w.maxLevel}</div>

                  {/* Magic description */}
                  <div className="rounded p-2" style={{ background: "rgba(0,0,0,0.4)" }}>
                    <div className="text-[10px] font-bold tracking-wider" style={{ color: w.trailColor }}>MAGIC [Q]: {w.magicName}</div>
                    <div className="text-[11px] text-stone-400 leading-snug">{w.magicDesc}</div>
                  </div>

                  {/* Action button */}
                  {!unlocked ? (
                    <button disabled={!canAfford} onClick={() => { if (onUnlock(id)) setTick(t => t + 1); }}
                      className="mt-1 w-full py-2 rounded font-bold text-sm transition-all active:scale-95 disabled:opacity-40"
                      style={{ background: canAfford ? `linear-gradient(180deg,${w.trailColor},#aa3300)` : "#333", color: canAfford ? "#000" : "#888" }}
                    >
                      Buka Senjata — {w.unlockCost.toLocaleString()} Red Orbs
                    </button>
                  ) : lvl < w.maxLevel ? (
                    <button disabled={!canAfford} onClick={() => { if (onUpgrade(id)) setTick(t => t + 1); }}
                      className="mt-1 w-full py-2 rounded font-bold text-sm transition-all active:scale-95 disabled:opacity-40"
                      style={{ background: canAfford ? `linear-gradient(180deg,${w.trailColor},#aa3300)` : "#333", color: canAfford ? "#000" : "#888" }}
                    >
                      Upgrade ke Lv {lvl + 1} — {nextCost?.toLocaleString()} Red Orbs
                    </button>
                  ) : (
                    <div className="mt-1 w-full py-2 rounded text-center font-bold text-sm" style={{ background: "rgba(255,213,74,0.2)", color: "#ffd54a", border: "1px solid #ffd54a66" }}>
                      MAKSIMAL — Penuh Murka!
                    </div>
                  )}
                </div>
              );
            })}
            <div className="sm:col-span-2 mt-2">
              <button onClick={onUnlockAll}
                className="w-full py-2.5 rounded-md text-sm font-bold text-amber-200"
                style={{ background: "rgba(40,20,10,0.6)", border: "1px dashed rgba(255,138,60,0.5)" }}
              >
                [DEMO] Buka semua 4 senjata sekaligus
              </button>
            </div>
          </div>
        )}

        {tab === "artifacts" && (
          <div className="max-w-2xl mx-auto space-y-3">
            <Artifact name="Mata Meratus" sub="Eyes of Meratus" cur={save.artifacts.eyes} max={3} color="#39d353" desc="+40 Max HP per mata (maks +120)" />
            <Artifact name="Bulu Enggang" sub="Feathers of Hornbill" cur={save.artifacts.feathers} max={3} color="#5dc8ff" desc="+40 Max Magic per bulu (maks +120)" />
            <Artifact name="Intan Raja" sub="Royal Diamonds" cur={save.artifacts.diamonds} max={3} color="#ffd54a" desc="+Durasi Apex Rage per intan (maks +12s)" />
            <div className="rounded-lg p-4 mt-4" style={{ background: "rgba(20,12,8,0.7)", border: "1px solid rgba(255,138,60,0.3)" }}>
              <div className="text-xs text-stone-400 mb-2">Status Maksimum</div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <Stat label="MAX HP" value={MAX_HP(save)} color="#39d353" />
                <Stat label="MAX MAGIC" value={MAX_MP(save)} color="#5dc8ff" />
                <Stat label="MAX RAGE" value={MAX_RG(save)} color="#ffd54a" />
              </div>
              <div className="text-[10px] text-stone-500 mt-2 text-center">
                Artefak ditemukan dengan mekanik backtracking (dinding kristal, panel listrik, segel energi).
              </div>
            </div>
          </div>
        )}

        {tab === "map" && (
          <div className="max-w-3xl mx-auto">
            <div className="grid sm:grid-cols-2 gap-3">
              {DISTRICTS.map((d, i) => {
                const current = i === 0; // demo only has distrik 1
                return (
                  <div key={d.name} className="rounded-lg p-3 relative"
                    style={{ background: "rgba(20,12,8,0.7)", border: `1px solid ${current ? "#ff8a3c" : "#333"}` }}
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-amber-100" style={{ fontFamily: "'Georgia',serif" }}>{d.name}</h4>
                      <span className="text-[10px] px-2 py-0.5 rounded" style={{ background: current ? "#ff8a3c" : "#333", color: current ? "#000" : "#888" }}>
                        {current ? "AKTIF" : `Bab ${i + 1}`}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-400 mt-1">{d.desc}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {d.gates.map((g, gi) => (
                        <span key={gi} className="text-[9px] px-1.5 py-0.5 rounded" style={{ background: "rgba(0,0,0,0.5)", color: g.color }}>
                          {g.label}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const DISTRICTS = [
  { name: "Kota Sungaibaru", desc: "Jaringan sungai, jembatan baja, rumah panggung, Pasar Terapung. Safe Hub Bengkel Mira.", gates: [
    { label: "Rantai Mandau — Titik Kait", color: "#ff8a3c" },
    { label: "Gada Intan — Dinding Kristal", color: "#ffd54a" },
    { label: "Cambuk Petir — Panel", color: "#4fc3ff" },
    { label: "Pedang Cahaya — Segel", color: "#9fd8ff" },
  ] },
  { name: "Martapura Permata", desc: "Tambang intan terbuka, kawah merah-emas, terowongan bawah tanah.", gates: [] },
  { name: "Loksado Hijau", desc: "Hutan hujan tropis, jalan berlumpur (drift bonus), jembatan gantung kayu.", gates: [] },
  { name: "Punggung Meratus", desc: "Pegunungan berkabut, tebing curam, tikungan hairpin, balai adat kuno.", gates: [] },
  { name: "Pesisir Takisung", desc: "Pantai berpasir keras, dermaga kargo, langit sunset merah menyala.", gates: [] },
];

function MAX_HP(s: SaveData) { return 100 + s.maxHpBonus; }
function MAX_MP(s: SaveData) { return 100 + s.maxMagicBonus; }
function MAX_RG(s: SaveData) { return 100 + s.maxRageBonus; }

function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick}
      className="px-4 py-2 rounded-t-md text-sm font-bold transition-colors"
      style={active ? { background: "rgba(40,20,10,0.9)", color: "#ff8a3c", borderBottom: "2px solid #ff8a3c" } : { background: "transparent", color: "#888" }}
    >
      {children}
    </button>
  );
}

function Artifact({ name, sub, cur, max, color, desc }: { name: string; sub: string; cur: number; max: number; color: string; desc: string }) {
  return (
    <div className="rounded-lg p-3 flex items-center gap-4" style={{ background: "rgba(20,12,8,0.7)", border: `1px solid ${color}44` }}>
      <div className="w-14 h-14 rounded-full flex items-center justify-center flex-shrink-0"
        style={{ background: `radial-gradient(circle,${color}44,#000)`, border: `2px solid ${color}` }}
      >
        <div className="text-center">
          <div className="text-lg font-black" style={{ color }}>{cur}</div>
          <div className="text-[9px] text-stone-400">/ {max}</div>
        </div>
      </div>
      <div className="flex-1">
        <div className="font-bold text-amber-100">{name}</div>
        <div className="text-[10px] italic text-stone-400">{sub}</div>
        <div className="text-[11px] text-stone-300 mt-1">{desc}</div>
      </div>
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="rounded p-2" style={{ background: "rgba(0,0,0,0.4)" }}>
      <div className="text-[10px] text-stone-400">{label}</div>
      <div className="font-mono font-black text-lg" style={{ color }}>{value}</div>
    </div>
  );
}

function WeaponGlyph({ id }: { id: WeaponId }) {
  const s = 26;
  const c = WEAPONS[id].trailColor;
  const stroke = { stroke: c, strokeWidth: 2, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (id === "mandau") return (<svg width={s} height={s} viewBox="0 0 24 24"><path d="M4 4 L20 20 M20 4 L4 20" {...stroke} /><circle cx="12" cy="12" r="2.5" fill={c} /></svg>);
  if (id === "gada") return (<svg width={s} height={s} viewBox="0 0 24 24"><rect x="4" y="9" width="16" height="6" rx="1" {...stroke} /><path d="M12 15 V21" {...stroke} /></svg>);
  if (id === "cambuk") return (<svg width={s} height={s} viewBox="0 0 24 24"><path d="M4 12 L9 8 L11 12 L15 8 L18 13" {...stroke} /><path d="M9 4 L7 7 M15 4 L17 7" {...stroke} /></svg>);
  return (<svg width={s} height={s} viewBox="0 0 24 24"><path d="M12 2 L13 16 L12 20 L11 16 Z" {...stroke} /><path d="M8 6 H16" {...stroke} /></svg>);
}
