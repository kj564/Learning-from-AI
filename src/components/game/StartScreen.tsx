"use client";

interface Props { onStart: () => void; }

export function StartScreen({ onStart }: Props) {
  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center text-center px-6"
      style={{ background: "radial-gradient(ellipse at center, rgba(20,10,5,0.6) 0%, rgba(0,0,0,0.92) 70%)" }}
    >
      {/* Glowing ember backdrop */}
      <div className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          backgroundImage: "radial-gradient(circle at 20% 30%, rgba(255,138,60,0.35), transparent 40%), radial-gradient(circle at 80% 70%, rgba(255,87,34,0.3), transparent 45%)",
        }}
      />

      <div className="relative z-10 max-w-3xl">
        <p className="text-amber-300/80 tracking-[0.4em] text-xs sm:text-sm font-semibold mb-3">
          APEX HORIZON
        </p>
        <h1 className="font-black leading-[0.92] mb-3"
          style={{
            fontFamily: "'Georgia', serif",
            fontSize: "clamp(2.6rem, 7vw, 5.5rem)",
            color: "#fff",
            textShadow: "0 0 30px rgba(255,87,34,0.7), 0 4px 0 #6a1a08, 0 8px 24px rgba(0,0,0,0.8)",
            letterSpacing: "0.02em",
          }}
        >
          MURKA NUSA<br />
          <span style={{ color: "#ff8a3c" }}>BANJAR</span>
        </h1>

        <p className="text-stone-300/90 text-sm sm:text-base mb-1 max-w-xl mx-auto leading-relaxed">
          Tahun 2099. Korporasi AI <span className="text-sky-400 font-semibold">HORIZON</span> mencekik Nusa Banjar.
        </p>
        <p className="text-stone-400 text-xs sm:text-sm mb-8 max-w-xl mx-auto leading-relaxed">
          Anda adalah <span className="text-amber-300 font-semibold">Raka Pratama</span> — kembali dengan satu mobil legendaris, <span className="text-orange-400 font-semibold">MANDAU GT</span>.
          Bebaskan lima distrik. rebut senjata purba dari para penjaga wilayah.
        </p>

        <button
          onClick={onStart}
          className="group relative inline-flex items-center gap-3 px-10 py-4 rounded-md overflow-hidden transition-transform hover:scale-[1.03] active:scale-95"
          style={{
            background: "linear-gradient(180deg, #ff8a3c 0%, #e8511c 100%)",
            boxShadow: "0 0 40px rgba(255,87,34,0.5), inset 0 1px 0 rgba(255,255,255,0.4)",
            border: "1px solid rgba(255,200,120,0.5)",
          }}
        >
          <span className="text-black font-black tracking-wider text-lg" style={{ fontFamily: "'Georgia', serif" }}>
            MULAI PEMBALASAN
          </span>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="text-black">
            <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>

        <div className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-stone-400 text-[11px] sm:text-xs">
          <Ctrl k="W A S D" v="Kendara" />
          <Ctrl k="J / Klik" v="Light Attack" />
          <Ctrl k="K / Klik Kanan" v="Heavy Attack" />
          <Ctrl k="Spasi" v="Hydraulic Jump" />
          <Ctrl k="Shift" v="Evade Dash" />
          <Ctrl k="F" v="Chain Grapple" />
          <Ctrl k="Q" v="Magic" />
          <Ctrl k="R" v="Apex Rage" />
          <Ctrl k="E" v="Brutal Finisher" />
          <Ctrl k="1-4" v="Ganti Senjata" />
          <Ctrl k="Esc / Tab" v="Menu" />
          <Ctrl k="Lihat Radar" v="Cari musuh" />
        </div>
        <p className="text-stone-500 text-[10px] sm:text-xs mt-6">
          Demo Vertical Slice — Kota Sungaibaru · Rantai Mandau · Boss Leviathan Barito
        </p>
      </div>
    </div>
  );
}

function Ctrl({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex flex-col items-center px-2 py-1.5 rounded bg-stone-900/60 border border-stone-700/60">
      <span className="text-amber-300 font-mono font-bold tracking-wide">{k}</span>
      <span className="text-stone-400">{v}</span>
    </div>
  );
}
