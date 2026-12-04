"use client";

interface Props {
  onResume: () => void;
  onUpgrade: () => void;
  onRestart: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export function PauseMenu({ onResume, onUpgrade, onRestart, muted, onToggleMute }: Props) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.78)", backdropFilter: "blur(6px)" }}
    >
      <div className="w-full max-w-md mx-4 rounded-lg overflow-hidden"
        style={{ background: "linear-gradient(180deg,#1a0c08,#0a0606)", border: "1px solid rgba(255,138,60,0.4)", boxShadow: "0 0 40px rgba(255,87,34,0.2)" }}
      >
        <div className="px-6 py-4 border-b border-amber-700/40">
          <h2 className="text-2xl font-black text-amber-200 tracking-widest" style={{ fontFamily: "'Georgia',serif" }}>JEDA</h2>
          <p className="text-xs text-stone-400">Murka Nusa Banjar</p>
        </div>
        <div className="p-4 flex flex-col gap-2">
          <MenuBtn onClick={onResume} label="Lanjutkan" hint="Esc" primary />
          <MenuBtn onClick={onUpgrade} label="Upgrade Senjata & Sasis" hint="Tab" />
          <MenuBtn onClick={onToggleMute} label={muted ? "Bunyikan Audio" : "Bisukan Audio"} hint="🔊" />
          <MenuBtn onClick={onRestart} label="Mulai Ulang Bab" hint="↻" />
        </div>
        <div className="px-6 py-3 border-t border-amber-700/30 text-[10px] text-stone-500 text-center">
          Progres tersimpan otomatis ke localStorage.
        </div>
      </div>
    </div>
  );
}

function MenuBtn({ onClick, label, hint, primary }: { onClick: () => void; label: string; hint?: string; primary?: boolean }) {
  return (
    <button onClick={onClick}
      className="group flex items-center justify-between w-full px-4 py-3 rounded-md transition-all hover:scale-[1.02] active:scale-95"
      style={primary
        ? { background: "linear-gradient(180deg,#ff8a3c,#e8511c)", color: "#000", border: "1px solid rgba(255,200,120,0.5)" }
        : { background: "rgba(40,20,10,0.7)", color: "#ffe9c4", border: "1px solid rgba(255,138,60,0.3)" }
      }
    >
      <span className="font-bold tracking-wide text-sm">{label}</span>
      {hint && <span className="font-mono text-xs opacity-70">{hint}</span>}
    </button>
  );
}
