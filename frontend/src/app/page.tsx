import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/TopBar";
import { Demo } from "./Demo";
import koi from "./koi.jpg";

const BUTTON = "inline-flex h-12 items-center rounded-md bg-koi px-6 text-[16px] font-semibold text-ink-950 transition-colors hover:bg-ink-100 active:bg-ink-200";

const QUESTIONS = [
  ["Does it tell me what to buy?", "No. KOI sums up past results and shows its reasons. It gives no buy or sell orders, and it is not personalised financial advice."],
  ["Where do the numbers come from?", "Yahoo Finance supplies results and prices for NSE-listed companies. Every figure keeps its source and the time it was fetched."],
  ["Does AI make up the scores?", "No. Fixed rules calculate every score, and the method is published inside the app. The same data always gives the same answer."],
  ["What if data is missing?", "KOI says so. A blank score never helps a company, and with under four years of results the outlook goes no higher than Mixed."],
];

export default function Landing() {
  return (
    <div className="px-5 md:px-10">
      <header className="flex h-16 items-center justify-between">
        <Logo withName href="/" />
        <Link href="/login" className="py-2 text-[16px] text-ink-100 underline-offset-4 hover:underline">Sign in</Link>
      </header>

      <main>
        <section className="grid items-end gap-10 lg:min-h-[calc(100svh-104px)] lg:grid-cols-2 lg:gap-16">
          <div className="rise pt-8 lg:pb-10">
            <h1 className="max-w-[13ch] text-[clamp(38px,5.4vw,80px)] font-semibold leading-[1.02] tracking-[-0.03em]">
              Look below the share price
            </h1>
            <p className="mt-6 max-w-[46ch] text-[18px] leading-relaxed text-ink-200">
              KOI researches companies listed on India&apos;s NSE. It tells you in plain words how strong the business is,
              what could go wrong and whether the price is fair.
            </p>
            <Link href="/discover" className={`mt-8 ${BUTTON}`}>Open KOI</Link>
          </div>
          <div className="relative h-[52svh] lg:h-full">
            <Image src={koi} alt="Woodblock print of an orange carp climbing a waterfall against a black sky" fill preload
                   placeholder="blur" sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover object-[60%_20%]" />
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
          <Link href="/discover" className={`mt-16 ${BUTTON}`}>Open KOI</Link>
        </section>
      </main>

      <footer className="flex flex-col gap-2 pb-8 pt-28 text-[14px] text-ink-400 md:flex-row md:justify-between lg:pt-40">
        <p>KOI, research on Indian companies. Not financial advice.</p>
        <p>
          Picture:{" "}
          <a href="https://commons.wikimedia.org/wiki/File:Carp_Swimming_up_a_Waterfall_LACMA_M.80.219.62.jpg" className="text-ink-200 underline underline-offset-4 hover:text-ink-100">
            Carp Swimming up a Waterfall
          </a>
          , Yashima Gakutei, about 1827
        </p>
      </footer>
    </div>
  );
}
