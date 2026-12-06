"use client";

import React, { useEffect, useRef } from "react";

const BARS = 24;

/**
 * Live level bars. Drawn straight to the DOM about ten times a second (not
 * through React state at 60 frames a second), and not at all while the
 * recorder is off screen, so an hour of recording costs far less battery.
 */
export default function Waveform({
  analyserRef,
  live,
}: {
  analyserRef: React.RefObject<AnalyserNode | null>;
  live: boolean;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const bars = Array.from(root.children) as HTMLElement[];
    const rest = () => bars.forEach((b) => (b.style.height = "12%"));
    if (!live) {
      rest();
      return;
    }
    let data: Uint8Array<ArrayBuffer> | null = null;
    const id = window.setInterval(() => {
      const analyser = analyserRef.current;
      // offsetParent is null while the Record tab is hidden.
      if (!analyser || document.hidden || root.offsetParent === null) return;
      if (!data || data.length !== analyser.frequencyBinCount) {
        data = new Uint8Array(analyser.frequencyBinCount);
      }
      analyser.getByteFrequencyData(data);
      for (let i = 0; i < bars.length; i++) {
        const val = data[i % data.length] || 0;
        bars[i].style.height = `${Math.max(12, Math.min(100, Math.round((val / 255) * 100)))}%`;
      }
    }, 110);
    return () => {
      window.clearInterval(id);
      rest();
    };
  }, [live, analyserRef]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="h-14 flex items-center justify-center gap-1.5 w-full max-w-md mb-6"
    >
      {Array.from({ length: BARS }, (_, idx) => (
        <div
          key={idx}
          className={`w-1.5 rounded-full transition-[height] duration-100 ${
            live ? "bg-[#9A6B24] dark:bg-[#DFB164]" : "bg-[#DFD5C5] dark:bg-[#342E28]"
          }`}
          style={{ height: "12%" }}
        />
      ))}
    </div>
  );
}
