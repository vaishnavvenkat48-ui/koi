"use client";

import { useEffect, useRef, type RefObject } from "react";
import { koiScene, ORBIT } from "./koiScene";

/** Plays the koi drawing on a canvas. Returns a function that starts it again. */
export function useKoi(canvas: RefObject<HTMLCanvasElement | null>, hero: boolean) {
  const restart = useRef(() => {});
  useEffect(() => {
    const el = canvas.current;
    const scene = el && koiScene(el, hero);
    if (!scene) return;
    const start = hero ? 0 : ORBIT;
    const still = hero ? 18.1 : ORBIT + 3.6;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let clock = start, last = 0, raf = 0, visible = true;

    const paint = () => scene.draw(reduced.matches ? still : clock);
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!visible) return;
      clock += dt;
      paint();
    };
    const play = () => {
      cancelAnimationFrame(raf);
      if (reduced.matches) paint();
      else raf = requestAnimationFrame(frame);
    };
    restart.current = () => { clock = start; paint(); };

    const resized = new ResizeObserver(() => { scene.resize(); paint(); });
    const seen = new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; });
    resized.observe(el);
    seen.observe(el);
    reduced.addEventListener("change", play);
    play();
    return () => {
      cancelAnimationFrame(raf);
      resized.disconnect();
      seen.disconnect();
      reduced.removeEventListener("change", play);
    };
  }, [canvas, hero]);
  return () => restart.current();
}

/** The finished dragon circling the moon, as decoration. */
export function Dragon() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useKoi(canvas, false);
  return <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full" />;
}
