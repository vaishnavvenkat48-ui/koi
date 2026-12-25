"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import climb from "./climb.jpg";
import dragon from "./dragon.jpg";
import pool from "./pool.jpg";
import waterfall from "./waterfall.jpg";

// Each picture drifts from one framing to the other while it is shown.
const SCENES = [
  { src: pool, line: "Koi live in quiet water.", by: "Hokusai, 1831", alt: "Woodblock print of two carp among water weeds",
    from: "object-[0%_12%]", to: "object-[30%_12%]" },
  { src: waterfall, line: "At the waterfall, most turn back.", by: "Hokusai", alt: "Woodblock print of one carp climbing a waterfall while another swims back down",
    from: "object-[50%_100%]", to: "object-[50%_12%]" },
  { src: climb, line: "One keeps climbing.", by: "Yashima Gakutei, about 1827", alt: "Woodblock print of an orange carp climbing a waterfall against a black sky",
    from: "object-[60%_70%] scale-110", to: "object-[60%_16%] scale-100" },
  { src: dragon, line: "At the top, it becomes a dragon.", by: "Hiroshige, 1830s", alt: "Woodblock print of a dragon with long whiskers among dark clouds",
    from: "object-[50%_90%]", to: "object-[50%_40%]" },
];

export function Story() {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => setAt((at + 1) % SCENES.length), 7000);
    return () => clearTimeout(timer);
  }, [at, paused]);

  return (
    <section aria-label="The story of the koi, in four prints" className="flex h-full flex-col">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {SCENES.map((s, i) => (
          <Image key={s.line} src={s.src} alt={s.alt} aria-hidden={i !== at} fill preload={i === 0} placeholder="blur"
                 sizes="(min-width: 1024px) 60vw, 100vw"
                 className={`object-cover [transition:opacity_1.4s_ease,object-position_8s_ease-in-out,scale_8s_ease-in-out] ${i === at ? `opacity-100 ${s.to}` : `opacity-0 ${s.from}`}`} />
        ))}
      </div>
      <div className="flex min-h-24 items-center justify-between gap-4 px-5 py-3 md:px-10 lg:px-6 lg:py-5">
        <p>
          <span className="block text-[18px] font-medium leading-snug lg:text-[22px]">{SCENES[at].line}</span>
          <span className="text-[14px] text-ink-300">{SCENES[at].by}</span>
        </p>
        <div className="flex shrink-0 items-center">
          {SCENES.map((s, i) => (
            <button key={s.line} type="button" onClick={() => { setAt(i); setPaused(true); }}
                    aria-label={`Picture ${i + 1}: ${s.line}`} aria-current={i === at} className="group grid h-11 w-7 place-items-center">
              <span className={`h-1 w-5 transition-colors ${i === at ? "bg-koi" : "bg-ink-600 group-hover:bg-ink-300"}`} />
            </button>
          ))}
          <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? "Play the story" : "Pause the story"}
                  className="ml-1 grid size-11 place-items-center text-ink-300 transition-colors hover:text-ink-100 motion-reduce:hidden">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d={paused ? "M4 2.5v11l9-5.5z" : "M4 2.5h3v11H4zM9 2.5h3v11H9z"} />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}
