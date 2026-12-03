"use client";

import React, { useEffect, useRef } from "react";
import HL from "@/lib/hairline/kernel.js";

/** A figure in the shape the hairline-create skill writes (see src/lib/hairline). */
export interface HairlineDefinition {
  name: string;
  means: string;
  range: number[];
  tour: (number[] | null)[] | null;
  mount: (
    host: { stage: HTMLElement; svg: SVGSVGElement; read: HTMLElement },
    value: number
  ) => { set: (value: number) => void; destroy: () => void };
}

interface HairlineFigureProps {
  figure: HairlineDefinition;
  /** Walk the figure's tour until a real pointer arrives (skipped under reduced motion). */
  play?: boolean;
  /**
   * The viewBox band to show, [top, bottom] of 0 to 320. The stage keeps its 5:4
   * box (so the pointer maps exactly); the wrapper crops the empty sky and ground.
   */
  crop?: [number, number];
  /** Which surface the figure sits on, so its opaque plates match it. */
  surface?: "card" | "page";
  className?: string;
}

/**
 * Mounts a Hairline figure the way the package does: a stage with
 * data-hairline, one svg, and a hidden read-out for screen readers. Strokes take
 * Lamp's palette through the --hairline-* variables, in light and dark.
 */
export default function HairlineFigure({
  figure,
  play = false,
  crop = [0, 320],
  surface = "card",
  className = "",
}: HairlineFigureProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const readRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const read = readRef.current;
    if (!stage || !read) return;
    HL.inject(document);
    const svg = HL.mk("svg", { viewBox: "0 0 400 320", "aria-hidden": "true" }, stage);
    const handle = figure.mount({ stage, svg, read }, figure.range[1]);
    const walk = play ? HL.tour(stage, figure.tour || HL.LAP) : null;
    return () => {
      walk?.stop();
      handle.destroy();
      svg.remove();
    };
  }, [figure, play]);

  const [top, bottom] = crop;
  return (
    <div
      className={`relative w-full overflow-hidden ${className}`}
      style={{ aspectRatio: `400 / ${bottom - top}` }}
    >
      <div
        ref={stageRef}
        data-hairline={figure.name}
        role="img"
        aria-label={figure.means}
        className={`absolute inset-x-0 ${surface === "page" ? "[--hairline-plate:#FAF7F2] dark:[--hairline-plate:#141210]" : "[--hairline-plate:#FDFCFA] dark:[--hairline-plate:#1D1A17]"} [--hairline-hi:#9A6B24] [--hairline-edge:#A89C8C] [--hairline-mid:#CFC5B6] [--hairline-lo:#E6DCCB] dark:[--hairline-hi:#DFB164] dark:[--hairline-edge:#7A6F63] dark:[--hairline-mid:#4E463D] dark:[--hairline-lo:#2F2A24]`}
        style={{ top: `${(-top / (bottom - top)) * 100}%` }}
      >
        <span ref={readRef} className="sr-only" aria-live="polite" />
      </div>
    </div>
  );
}
