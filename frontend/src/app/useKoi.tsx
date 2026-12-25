"use client";

import { useEffect, useRef, type RefObject } from "react";
import { koiScene } from "./koiScene";

/** Plays the koi drawing on a canvas. Returns a function that starts it again. */
export function useKoi(canvas: RefObject<HTMLCanvasElement | null>) {
  const restart = useRef(() => {});
  useEffect(() => {
    const el = canvas.current;
    const scene = el && koiScene(el);
    if (!scene) return;
    const still = 18.1; // the dragon at the moon, for visitors who turn motion off
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let clock = 0, last = 0, raf = 0, visible = true;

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
    restart.current = () => { clock = 0; paint(); };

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
  }, [canvas]);
  return () => restart.current();
}
