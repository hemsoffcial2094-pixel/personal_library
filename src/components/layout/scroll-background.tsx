"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const FRAMES = 120;

function clipFor(path: string) {
  if (path === "/") return "room";
  if (path.startsWith("/dashboard")) return "screen";
  if (/^\/(books|collections)/.test(path)) return "city";
  if (/^\/(reading|bookmarks|highlights|notes|history)/.test(path)) return "rotate";
  return "abstract";
}

export function ScrollBackground() {
  const path = usePathname();
  const canvas = useRef<HTMLCanvasElement>(null);
  const reader = path.startsWith("/read/"); // the PDF reader stays plain
  const clip = clipFor(path);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (reader || !el || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const size = window.innerWidth < 768 ? "sm" : "lg";
    const images: HTMLImageElement[] = [];
    let raf = 0;
    let stopped = false;

    const draw = () => {
      raf = 0;
      const range = document.documentElement.scrollHeight - window.innerHeight;
      const p = still || range <= 0 ? 0 : Math.min(1, Math.max(0, window.scrollY / range));
      const want = Math.round(p * (FRAMES - 1));
      for (let d = 0; d < FRAMES; d++) {
        const img = [images[want - d], images[want + d]].find((i) => i?.complete && i.naturalWidth);
        if (!img) continue;
        const s = Math.max(el.width / img.naturalWidth, el.height / img.naturalHeight) * (1 + p * 0.06);
        const w = img.naturalWidth * s;
        const h = img.naturalHeight * s;
        ctx.drawImage(img, (el.width - w) / 2, (el.height - h) / 2, w, h);
        return;
      }
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(draw);
    };

    // Every 8th frame first so scrubbing works early, then the rest, a few at a time.
    const all = Array.from({ length: still ? 1 : FRAMES }, (_, i) => i);
    const queue = [...all.filter((i) => i % 8 === 0), ...all.filter((i) => i % 8)];
    const next = () => {
      const i = queue.shift();
      if (stopped || i === undefined) return;
      const img = new Image();
      img.onload = () => {
        schedule();
        next();
      };
      img.onerror = next;
      img.src = `/cinematic/${clip}/${size}/${String(i).padStart(3, "0")}.webp`;
      images[i] = img;
    };
    for (let n = 0; n < 6; n++) next();

    const resize = () => {
      el.width = el.clientWidth * Math.min(window.devicePixelRatio || 1, 2);
      el.height = el.clientHeight * Math.min(window.devicePixelRatio || 1, 2);
      schedule();
    };
    document.documentElement.classList.add("cine");
    // Guarantees short pages have room to scroll through the whole clip.
    if (!still) document.body.style.minHeight = "300svh";
    resize();
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", resize);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", resize);
      document.documentElement.classList.remove("cine");
      document.body.style.minHeight = "";
    };
  }, [clip, reader]);

  if (reader) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 bg-black">
      <canvas ref={canvas} className="size-full" />
      <div className="absolute inset-0 bg-black/45" />
    </div>
  );
}
