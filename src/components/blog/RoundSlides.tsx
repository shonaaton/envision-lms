"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Zap } from "lucide-react";
import type { RoundsBlock } from "@/lib/blog/types";

/**
 * Round-by-round results as slides: swipe on a phone (native scroll-snap),
 * arrows or round tabs on a computer. Every round is in the HTML from the
 * start, so search engines and screen readers get all the boards.
 */
export default function RoundSlides({ block }: { block: RoundsBlock }) {
  const id = useId();
  const track = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const last = block.rounds.length - 1;

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => setCurrent(Math.round(el.scrollLeft / Math.max(el.clientWidth, 1)));
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  function go(index: number) {
    const el = track.current;
    if (!el) return;
    const next = Math.min(Math.max(index, 0), last);
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    setCurrent(next);
  }

  return (
    <section aria-labelledby={`${id}-title`} aria-roledescription="carousel" className="mt-8 rounded-2xl border border-brand/15 bg-brand-50/40 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p id={`${id}-title`} className="text-lg font-black leading-snug text-brand-900">{block.heading}</p>
        <div className="flex flex-none gap-2">
          <button type="button" onClick={() => go(current - 1)} disabled={current === 0} aria-label="Previous round" className="!min-h-0 rounded-full border border-brand/20 bg-white p-2 text-brand disabled:opacity-30">
            <ChevronLeft size={18} />
          </button>
          <button type="button" onClick={() => go(current + 1)} disabled={current === last} aria-label="Next round" className="!min-h-0 rounded-full border border-brand/20 bg-white p-2 text-brand disabled:opacity-30">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div role="tablist" aria-label="Rounds" className="mt-3 flex flex-wrap gap-1.5">
        {block.rounds.map((round, index) => (
          <button
            key={round.round}
            type="button"
            role="tab"
            aria-selected={index === current}
            onClick={() => go(index)}
            className={`!min-h-0 rounded-full px-3 py-1 text-xs font-black transition ${index === current ? "bg-brand text-white" : "bg-white text-brand-900/70 ring-1 ring-brand/15"}`}
          >
            Round {round.round}
          </button>
        ))}
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-brand-900/60">
        <Zap size={13} className="fill-accent text-brand" /> Highlighted boards are upsets. Swipe or use the arrows.
      </p>
      <div ref={track} className="mt-3 flex snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {block.rounds.map((round) => (
          <div key={round.round} aria-roledescription="slide" aria-label={`Round ${round.round} of ${block.rounds.length}`} className="w-full flex-none snap-start px-0.5">
            <div className="rounded-xl border border-brand/10 bg-white p-3 sm:p-4">
              <p className="text-base font-black text-brand-900">Round {round.round}</p>
              <p className="mt-1 text-sm leading-6 text-brand-900/75">{round.note}</p>
              <ol className="mt-3 divide-y divide-brand/10 text-sm">
                {round.games.map((game) => (
                  <li key={game.board} className={`grid grid-cols-[1.25rem_1fr_2.75rem_1fr] sm:grid-cols-[1.75rem_1fr_3.25rem_1fr] items-center gap-2 px-1.5 py-2 ${game.upset ? "rounded-lg bg-accent/25" : ""}`}>
                    <span className="text-xs font-bold text-brand-900/45">{game.board}</span>
                    <span className="min-w-0">
                      <span className="block text-[0.82rem] font-bold leading-tight text-brand-900 sm:text-sm">{game.white}</span>
                      <span className="text-xs text-brand-900/50">{game.whiteRating}</span>
                    </span>
                    <span className="text-center font-black tabular-nums text-brand">{game.result}</span>
                    <span className="min-w-0 text-right">
                      <span className="block text-[0.82rem] font-bold leading-tight text-brand-900 sm:text-sm">{game.black}</span>
                      <span className="text-xs text-brand-900/50">{game.blackRating}</span>
                    </span>
                  </li>
                ))}
              </ol>
              {round.bye ? <p className="mt-2 text-xs text-brand-900/55">Bye (1 point): {round.bye}</p> : null}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
