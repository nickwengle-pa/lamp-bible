"use client";

import React, { useRef } from "react";
import { createPortal } from "react-dom";

/**
 * A black screen for long recordings. Phones with OLED screens switch black
 * pixels off, and the screen is the biggest battery cost while recording
 * (it has to stay on, because phones stop a web app's microphone when the
 * screen locks). Double tap brings the app back, so a stray touch does not.
 */
export default function DimScreen({
  timeLabel,
  isPaused,
  micProblem,
  onWake,
}: {
  timeLabel: string;
  isPaused: boolean;
  micProblem: boolean;
  onWake: () => void;
}) {
  const lastTapRef = useRef(0);
  if (typeof document === "undefined") return null;

  // Nudge the text a little each minute so it never rests on the same pixels.
  const minute = Math.floor(Date.now() / 60000);
  const dx = ((minute * 37) % 61) - 30;
  const dy = ((minute * 53) % 121) - 60;

  return createPortal(
    <div
      role="dialog"
      aria-label="Screen Dimmed While Recording"
      className="fixed inset-0 z-[90] bg-black flex items-center justify-center select-none touch-none"
      onPointerUp={() => {
        const now = Date.now();
        if (now - lastTapRef.current < 450) onWake();
        lastTapRef.current = now;
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" || e.key === "Enter") onWake();
      }}
      tabIndex={-1}
    >
      <div
        className="text-center"
        style={{ transform: `translate(${dx}px, ${dy}px)` }}
      >
        <div
          className={`flex items-center justify-center gap-2 font-mono text-2xl ${
            micProblem ? "text-amber-400" : "text-[#7A5A2B]"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              micProblem ? "bg-amber-400" : isPaused ? "bg-[#7A5A2B]" : "bg-rose-800"
            }`}
          />
          {timeLabel}
        </div>
        <p className="mt-2 text-xs text-[#5C4A30]">
          {micProblem
            ? "Microphone Interrupted"
            : isPaused
            ? "Paused"
            : "Recording"}
        </p>
        <p className="mt-6 text-[11px] text-[#4A3D2A]">Double Tap To Wake</p>
      </div>
    </div>,
    document.body
  );
}
