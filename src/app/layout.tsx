import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";

const ambidexter = localFont({
  src: "../../fonts/Ambidexter_Regular.otf",
  variable: "--font-ambidexter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Photoadvent",
  description: "Daily Advent country-guessing photo quiz leaderboard.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FFFDF9",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={ambidexter.variable}>
      <body className="min-h-screen bg-[#FFFDF9] text-slate-900 selection:bg-amber-200/70">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
