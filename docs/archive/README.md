# Arsip — bukan bagian dari produk aktif

Folder ini menampung materi yang **tidak lagi dipakai produk Learning-from-AI**,
tapi disimpan sebagai bukti/riwayat. Jangan import atau serve file dari sini.

| Folder | Isi | Alasan diarsipkan |
|---|---|---|
| `pelajarin-recon-capture/` | 217 file bukti capture pelajarin.ai (HTML/JSON/JS/screenshot, 19 MB) | Bahan riset, bukan kode produk. Dipindah dari `docs/pelajarin-recon/capture/` supaya repo utama ringan. |
| `capture-scripts/` | `pjr-*.sh` + `rea-full.sh` — script capture riset pelajarin | Berguna sebagai bukti metode, berbahaya kalau dijalankan ulang tanpa sadar. |
| `voxelcraft/` | `MODLOG.md`, `PATCHES.md`, `ACCEPTANCE.md`, `README.md.new` | Dokumentasi porting game Minecraft/VoxelCraft — proyek lama yang dulu menempati repo ini. |

Keputusan lanjutan (belum dilakukan di branch ini):

- `public/pelajarin-assets/` (aset frontend pelajarin.ai hasil capture) **masih ter-track**
  karena dipakai `layout.tsx`, `globals.css`, `BimoApp.tsx`, `OnboardingModal.tsx`.
  Jangan di-deploy; ganti dengan aset sendiri (font via Google Fonts, ikon lucide,
  CSS Tailwind) lalu hapus folder itu dari tracking.
- `.env` dan `db/custom.db` sudah dihapus dari tracking di branch ini, tapi **masih ada
  di histori git**. Hapus dari histori dengan `git filter-repo`/BFG hanya setelah
  koordinasi (remote punya 221 commit) — jangan rewrite history sendirian.
