import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "APEX HORIZON: Murka Nusa Banjar",
  description: "3D Vehicular Hack-and-Slash Action-RPG. Bebaskan Nusa Banjar dari korporasi AI HORIZON dengan mobil legendaris MANDAU GT.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#e8511c",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <head>
        <style>{`
          :root {
            --font-sans: ${GeistSans.style.fontFamily}, ui-sans-serif, system-ui, sans-serif;
            --font-mono: ${GeistMono.style.fontFamily}, ui-monospace, "Cascadia Code", monospace;
          }
          html, body { margin: 0; padding: 0; background: #000; overflow: hidden; height: 100%; }
          body { color: #fff; }
          * { box-sizing: border-box; }
        `}</style>
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
