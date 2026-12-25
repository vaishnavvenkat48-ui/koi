import { Suspense } from "react";
import { AccountLinks, Rail, TopBar } from "@/components/TopBar";

// The signed-in app: icon rail, top bar and footer around every screen.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* usePathname() is runtime data in Next 16; the shell streams in after the static frame. */}
      <Suspense fallback={null}>
        <Rail />
      </Suspense>
      <div className="flex min-h-screen flex-col pb-14 md:pb-0 md:pl-[55px]">
        <Suspense fallback={<div className="h-12 border-b border-ink-700" />}>
          <TopBar />
        </Suspense>
        <main className="w-full max-w-[1376px] flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
        <footer className="px-4 py-5 text-[12px] text-ink-400 md:px-8">
          KOI is a research and decision-support tool, not personalised financial advice. Figures come from Yahoo Finance
          and NSE; verify them against the company&apos;s filings before you invest.
          <AccountLinks className="mt-2 flex md:hidden" />
        </footer>
      </div>
    </>
  );
}
