"use client";

interface Props { victory: boolean; onRestart: () => void; }

export function GameOverScreen({ victory, onRestart }: Props) {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center"
      style={{
        background: victory
          ? "radial-gradient(ellipse at center, rgba(255,138,60,0.25) 0%, rgba(0,0,0,0.92) 70%)"
          : "radial-gradient(ellipse at center, rgba(80,0,0,0.35) 0%, rgba(0,0,0,0.94) 70%)",
      }}
    >
      <div className="text-center max-w-lg px-6">
        <h1 className="font-black mb-3"
          style={{
            fontFamily: "'Georgia', serif",
            fontSize: "clamp(2.5rem, 6vw, 4.5rem)",
            color: victory ? "#ffd54a" : "#ff3b30",
            textShadow: victory ? "0 0 40px rgba(255,213,74,0.7), 0 4px 0 #6a4a08" : "0 0 30px rgba(255,0,0,0.7), 0 4px 0 #4a0c00",
          }}
        >
          {victory ? "KEMENANGAN" : "MANDAU GT JATUH"}
        </h1>
        <p className="text-stone-300 mb-2 text-sm sm:text-base">
          {victory
            ? "LEVIATHAN BARITO dihancurkan. Jembatan Sungaibaru bebas dari cengkeraman HORIZON."
            : "Raka tumbang di jalanan Nusa Banjar. Tapi Murka belum padam."}
        </p>
        <p className="text-stone-500 text-xs mb-8">
          {victory
            ? "Bab berikutnya: Martapura Permata — rebut Gada Intan dari Warden Kalimantan."
            : "Bangkit kembali, perbaiki sasis, dan luncurkan Murka sekali lagi."}
        </p>
        <button onClick={onRestart}
          className="px-8 py-3 rounded-md font-black tracking-widest text-black text-lg"
          style={{
            background: victory ? "linear-gradient(180deg,#ffd54a,#e8a01c)" : "linear-gradient(180deg,#ff8a3c,#e8511c)",
            border: "1px solid rgba(255,200,120,0.5)",
            boxShadow: "0 0 30px rgba(255,138,60,0.4)",
          }}
        >
          {victory ? "LANJUT BAB BERIKUT" : "COBA LAGI"}
        </button>
      </div>
    </div>
  );
}
