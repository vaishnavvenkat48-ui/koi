"use client";

import Link from "next/link";
import { useRef } from "react";
import { Logo } from "@/components/TopBar";
import { HOSTED } from "@/lib/api";
import { useKoi } from "./useKoi";

export function Hero({ button }: { button: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const replay = useKoi(canvas);
  return (
    <section className="relative -mx-5 h-svh max-h-[1100px] min-h-[720px] overflow-hidden md:-mx-10">
      <canvas ref={canvas} role="img" className="absolute inset-0 h-full w-full"
              aria-label="Line drawing: a koi swims through a pool, finds a waterfall, climbs it and becomes a dragon circling the moon" />
      <div className="relative flex h-full flex-col justify-between px-5 pb-8 md:px-10 md:pb-12">
        <header className="flex h-[72px] items-center justify-between">
          <Logo withName href="/" />
          <Link href="/login" className="py-2 text-[16px] text-ink-100 underline-offset-4 hover:underline">Sign in</Link>
        </header>
        <div className="rise max-w-[600px]">
          <h1 className="max-w-[13ch] text-[clamp(38px,5.4vw,80px)] font-semibold leading-[1.02] tracking-[-0.03em]">
            Look below the share price
          </h1>
          <p className="mt-6 max-w-[44ch] text-[18px] leading-relaxed text-ink-200">
            KOI researches companies listed on India&apos;s NSE. It tells you in plain words how strong the business is,
            what could go wrong and whether the price is fair.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href={HOSTED ? "/signup" : "/discover"} className={button}>{HOSTED ? "Create an account" : "Open KOI"}</Link>
            <button type="button" onClick={replay}
                    className="h-12 rounded-md bg-ink-750 px-5 text-[16px] text-ink-100 transition-colors hover:bg-ink-600">
              Watch the climb again
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
