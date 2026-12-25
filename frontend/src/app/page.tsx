import Link from "next/link";
import { HOSTED } from "@/lib/api";
import { Demo } from "./Demo";
import { Hero } from "./Hero";

const BUTTON = "inline-flex h-12 items-center rounded-md bg-koi px-6 text-[16px] font-semibold text-ink-950 transition-colors hover:bg-ink-100 active:bg-ink-200";

const QUESTIONS = [
  ["Does it tell me what to buy?", "No. KOI sums up past results and shows its reasons. It gives no buy or sell orders, and it is not personalised financial advice."],
  ["Does AI make up the scores?", "No. Fixed rules calculate every score, and the method is published inside the app. The same data always gives the same answer."],
  ["What if data is missing?", "KOI says so. A blank score never helps a company, and with under four years of results the outlook goes no higher than Mixed."],
];

export default function Landing() {
  return (
    <div className="px-5 md:px-10">
      <main>
        <Hero button={BUTTON} />

        <section className="grid items-end gap-8 pt-28 lg:grid-cols-2 lg:gap-16 lg:pt-40">
          <h2 className="max-w-[15ch] text-[clamp(30px,4vw,56px)] font-semibold leading-[1.08] tracking-[-0.025em]">
            Most koi turn back at the waterfall
          </h2>
          <div className="max-w-[52ch] space-y-4 text-[18px] leading-relaxed">
            <p>In the old legend of the Dragon Gate, the few that keep climbing to the top become dragons.</p>
            <p>
              Companies are tested the same way: by debt, thin margins and slow years. KOI reads those years, and shows
              you what it found and how sure it is.
            </p>
          </div>
        </section>

        <section className="pt-28 lg:pt-40">
          <h2 className="text-[clamp(28px,3.4vw,48px)] font-semibold leading-tight tracking-[-0.02em]">One company, three depths</h2>
          <p className="mt-4 max-w-[60ch] text-[18px] leading-relaxed text-ink-200">
            Start with a plain answer and go deeper when you want to. This is KOI&apos;s real company view, filled with a made-up company.
          </p>
          <Demo />
        </section>

        <section className="pt-28 lg:pt-40">
          <h2 className="text-[clamp(28px,3.4vw,48px)] font-semibold leading-tight tracking-[-0.02em]">Before you trust it</h2>
          <dl className="mt-12 space-y-14">
            {QUESTIONS.map(([q, a]) => (
              <div key={q} className="grid gap-3 lg:grid-cols-2 lg:gap-16">
                <dt className="text-[24px] font-medium leading-tight lg:text-[30px]">{q}</dt>
                <dd className="max-w-[52ch] text-[18px] leading-relaxed text-ink-200">{a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-5 pb-9 pt-28 lg:pt-40">
        <p className="text-[15px] text-ink-300">KOI, research on Indian companies. Figures from Yahoo Finance. Not financial advice.</p>
        <Link href={HOSTED ? "/signup" : "/discover"} className={BUTTON}>{HOSTED ? "Create an account" : "Open KOI"}</Link>
      </footer>
    </div>
  );
}
