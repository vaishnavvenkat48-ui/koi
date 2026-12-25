import type { Metadata } from "next";
import { IBM_Plex_Mono, Public_Sans } from "next/font/google";
import { ModeProvider } from "@/lib/mode";
import "./globals.css";

const publicSans = Public_Sans({ variable: "--font-public-sans", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "KOI — research Indian companies",
  description: "Evidence-backed research on NSE-listed companies: fundamentals, valuation, peers, risks and scenarios.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${publicSans.variable} ${plexMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <ModeProvider>{children}</ModeProvider>
      </body>
    </html>
  );
}
