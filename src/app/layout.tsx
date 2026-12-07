import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Poppins, Quicksand } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import Rehydrate from "@/components/Rehydrate";
import "./globals.css";

// Body font (Poppins) + heading font (Quicksand) via Google Fonts.
// Same families/weights the app used before, now loaded from Google
// Fonts instead of locally captured font files.
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

const quicksand = Quicksand({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-quicksand",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Bimo — Teman belajar AI untuk siswa Indonesia",
  description: "Upload materi, dapatkan rangkuman, flashcard, kuis, mindmap, podcast, dan chat AI — semua dalam satu tempat. Gratis selamanya, Pro mulai Rp 20 ribu.",
  icons: {
    icon: [
      { url: "/bimo-favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable} ${poppins.variable} ${quicksand.variable}`}>
      <body>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
          <Rehydrate />
          {children}
          <Toaster richColors position="top-center" />
        </ThemeProvider>
      </body>
    </html>
  );
}
