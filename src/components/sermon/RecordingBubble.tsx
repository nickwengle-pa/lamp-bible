"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pause, Play, Save, Sparkles, Moon, Mic, GripVertical, AlertTriangle, Trash2 } from "lucide-react";
import { BUBBLE_POSITION_KEY } from "./record-prefs";

interface RecordingBubbleProps {
  timeLabel: string;
  isPaused: boolean;
  /** The phone has taken the microphone away (dictation, a call, Siri). */
  micProblem: boolean;
  /** Shown only when the recorder itself is not on screen. */
  onOpenRecorder?: () => void;
  onTogglePause: () => void;
  /** Stop and keep the recording on this device. */
  onSave: () => void;
  /** Stop and make the study notes. */
  onFinalize: () => void;
  /** Stop and throw the recording away. */
  onCancel: () => void;
  onDim: () => void;
}

const PILL_W = 118;
const PILL_H = 44;
const MARGIN = 8;

type Point = { x: number; y: number };

function clamp(p: Point): Point {
  const maxX = Math.max(MARGIN, window.innerWidth - PILL_W - MARGIN);
  const maxY = Math.max(MARGIN, window.innerHeight - PILL_H - MARGIN);
  return {
    x: Math.min(maxX, Math.max(MARGIN, p.x)),
    y: Math.min(maxY, Math.max(MARGIN, p.y)),
  };
}

function initialPosition(): Point {
  try {
    const raw = window.localStorage.getItem(BUBBLE_POSITION_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Point;
      if (Number.isFinite(p.x) && Number.isFinite(p.y)) return clamp(p);
    }
  } catch {
    // fall through to the default corner
  }
  // Bottom right, clear of the phone's bottom tab bar.
  return clamp({ x: window.innerWidth - PILL_W - 12, y: window.innerHeight - PILL_H - 104 });
}

/**
 * A small recording control that floats over every screen of the app while a
 * sermon records. Drag it anywhere; tap it for Pause, Save and Finalize.
 * Save and Finalize ask once more before they stop the recording, because a
 * stray tap during a service should never end it.
 */
export default function RecordingBubble({
  timeLabel,
  isPaused,
  micProblem,
  onOpenRecorder,
  onTogglePause,
  onSave,
  onFinalize,
  onCancel,
  onDim,
}: RecordingBubbleProps) {
  const [pos, setPos] = useState<Point | null>(null);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<"save" | "finalize" | "cancel" | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origin: Point; moved: boolean } | null>(null);

  useEffect(() => {
    setPos(initialPosition());
    const onResize = () => setPos((p) => (p ? clamp(p) : p));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // A confirm step that sits unanswered goes away by itself.
  useEffect(() => {
    if (!confirm) return;
    const t = window.setTimeout(() => setConfirm(null), 6000);
    return () => window.clearTimeout(t);
  }, [confirm]);

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!pos) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startY: e.clientY, origin: pos, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    setPos(clamp({ x: drag.origin.x + dx, y: drag.origin.y + dy }));
  };

  const endDrag = useCallback(() => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    if (drag.moved) {
      setPos((p) => {
        if (p) {
          try {
            window.localStorage.setItem(BUBBLE_POSITION_KEY, JSON.stringify(p));
          } catch {
            // not remembered: fine
          }
        }
        return p;
      });
    } else {
      setOpen((v) => !v);
      setConfirm(null);
    }
  }, []);

  if (!pos || typeof document === "undefined") return null;

  const panelAbove = pos.y > window.innerHeight / 2;
  const panelRight = pos.x > window.innerWidth / 2;
  const dot = micProblem
    ? "bg-amber-400"
    : isPaused
    ? "bg-amber-500"
    : "bg-rose-500 animate-pulse";

  const action =
    "h-11 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition";

  return createPortal(
    <div
      className="fixed z-[45] print:hidden"
      style={{ left: pos.x, top: pos.y, width: PILL_W }}
    >
      {open && (
        <div
          className={`absolute ${panelAbove ? "bottom-[52px]" : "top-[52px]"} ${
            panelRight ? "right-0" : "left-0"
          } w-64 rounded-2xl bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#3A332B] shadow-xl p-2.5 space-y-2`}
        >
          {micProblem && (
            <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 px-2 py-1.5 text-[11px] leading-snug text-amber-900 dark:text-amber-100">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
              The phone took the microphone. Lamp is reconnecting.
            </p>
          )}
          {confirm ? (
            <>
              <p className="px-1 text-xs text-[#3F3A35] dark:text-[#D5CBC0]">
                {confirm === "save"
                  ? "Stop recording and keep it on this device?"
                  : confirm === "finalize"
                  ? "Stop recording and make the study notes now?"
                  : "Delete this recording and its notes? This can't be undone."}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirm(null)}
                  className={`${action} border border-[#DFD5C5] dark:border-[#36302A] text-[#3F3A35] dark:text-[#D5CBC0]`}
                >
                  Keep Recording
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const which = confirm;
                    setConfirm(null);
                    setOpen(false);
                    if (which === "save") onSave();
                    else if (which === "finalize") onFinalize();
                    else onCancel();
                  }}
                  className={`${action} bg-rose-600 hover:bg-rose-700 text-white`}
                >
                  {confirm === "save"
                    ? "Yes, Save"
                    : confirm === "finalize"
                    ? "Yes, Finalize"
                    : "Yes, Discard"}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onTogglePause}
                  className={`${action} border border-[#DFD5C5] dark:border-[#36302A] text-[#3F3A35] dark:text-[#D5CBC0] hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520]`}
                >
                  {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                  {isPaused ? "Resume" : "Pause"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onDim();
                  }}
                  className={`${action} border border-[#DFD5C5] dark:border-[#36302A] text-[#3F3A35] dark:text-[#D5CBC0] hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520]`}
                >
                  <Moon className="w-4 h-4" />
                  Dim
                </button>
                <button
                  type="button"
                  onClick={() => setConfirm("save")}
                  className={`${action} border border-[#DFD5C5] dark:border-[#36302A] text-[#3F3A35] dark:text-[#D5CBC0] hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520]`}
                >
                  <Save className="w-4 h-4" />
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setConfirm("finalize")}
                  className={`${action} bg-[#9A6B24] hover:bg-[#7B531A] text-white`}
                >
                  <Sparkles className="w-4 h-4" />
                  Finalize
                </button>
              </div>
              <button
                type="button"
                onClick={() => setConfirm("cancel")}
                className={`${action} w-full text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40`}
              >
                <Trash2 className="w-4 h-4" />
                Cancel Recording
              </button>
              {onOpenRecorder && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenRecorder();
                  }}
                  className={`${action} w-full text-[#7B531A] dark:text-[#DFB164] hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520]`}
                >
                  <Mic className="w-4 h-4" />
                  Open Recorder
                </button>
              )}
            </>
          )}
        </div>
      )}

      <button
        type="button"
        aria-label={`Recording ${timeLabel}${isPaused ? ", Paused" : ""}. Tap For Controls, Drag To Move.`}
        aria-expanded={open}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={() => (dragRef.current = null)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen((v) => !v);
          }
        }}
        style={{ height: PILL_H, touchAction: "none" }}
        className="w-full rounded-full bg-[#1C1917]/90 dark:bg-[#2A2520]/95 text-white shadow-lg ring-1 ring-black/10 dark:ring-white/10 backdrop-blur flex items-center justify-center gap-2 pl-2 pr-3 cursor-grab active:cursor-grabbing select-none"
      >
        <GripVertical className="w-3.5 h-3.5 text-white/40" aria-hidden="true" />
        <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
        <span className="text-sm font-semibold tabular-nums">{timeLabel}</span>
      </button>
    </div>,
    document.body
  );
}
