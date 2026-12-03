"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download, EllipsisVertical, Share, SquarePlus, X } from "lucide-react";
import HairlineFigure from "./HairlineFigure";
import lamplight from "@/lib/hairline/lamplight.js";
import {
  detectInstallPlatform,
  getDeferredInstallPrompt,
  runNativeInstall,
  subscribeInstallPrompt,
  type InstallPlatform,
} from "@/lib/install-prompt";

interface InstallAppSheetProps {
  open: boolean;
  /** installed: the native dialog was accepted. */
  onClose: (result: "dismissed" | "installed") => void;
}

interface Step {
  icon: React.ReactNode;
  text: React.ReactNode;
}

const iconChip =
  "inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#F5EFE5] dark:bg-[#26211C] border border-[#E6DCCB] dark:border-[#3A332B] text-[#9A6B24] dark:text-[#DFB164] shrink-0";

function iosSteps(): Step[] {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const where = /CriOS|EdgiOS/.test(ua)
    ? "in the address bar at the top"
    : /FxiOS/.test(ua)
      ? "in the menu at the bottom"
      : "at the bottom of Safari. If you don’t see it, tap ⋯ first";
  return [
    {
      icon: <Share className="w-4 h-4" aria-hidden="true" />,
      text: (
        <>
          Tap the <strong>Share</strong> button {where}.
        </>
      ),
    },
    {
      icon: <SquarePlus className="w-4 h-4" aria-hidden="true" />,
      text: (
        <>
          Scroll down and choose <strong>Add to Home Screen</strong>.
        </>
      ),
    },
    {
      icon: <span className="text-[11px] font-bold">Add</span>,
      text: (
        <>
          Tap <strong>Add</strong>. Lamp will sit on your Home Screen like any other app.
        </>
      ),
    },
  ];
}

const ANDROID_STEPS: Step[] = [
  {
    icon: <EllipsisVertical className="w-4 h-4" aria-hidden="true" />,
    text: (
      <>
        Tap the <strong>⋮ Menu</strong> in the top corner of your browser.
      </>
    ),
  },
  {
    icon: <SquarePlus className="w-4 h-4" aria-hidden="true" />,
    text: (
      <>
        Choose <strong>Install App</strong> or <strong>Add to Home Screen</strong>.
      </>
    ),
  },
  {
    icon: <Download className="w-4 h-4" aria-hidden="true" />,
    text: (
      <>
        Tap <strong>Install</strong> to confirm.
      </>
    ),
  },
];

/**
 * A one-time sheet that invites a phone user to put Lamp on their Home Screen.
 * Android gets the browser's real install dialog when it is available; iPhone
 * and iPad get the Share > Add to Home Screen steps, since iOS has no install API.
 */
export default function InstallAppSheet({ open, onClose }: InstallAppSheetProps) {
  const [platform, setPlatform] = useState<InstallPlatform>("other");
  const [canPrompt, setCanPrompt] = useState(false);
  const [busy, setBusy] = useState(false);
  const primaryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setPlatform(detectInstallPlatform());
    const sync = () => setCanPrompt(getDeferredInstallPrompt() !== null);
    sync();
    return subscribeInstallPrompt(sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    primaryRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose("dismissed");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const nativeInstall = platform !== "ios" && canPrompt;
  const steps = platform === "ios" ? iosSteps() : ANDROID_STEPS;

  const install = async () => {
    setBusy(true);
    const accepted = await runNativeInstall();
    setBusy(false);
    onClose(accepted ? "installed" : "dismissed");
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] lamp-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-sheet-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose("dismissed");
      }}
    >
      <div className="relative w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#FDFCFA] dark:bg-[#1D1A17] border-t sm:border border-[#E6DCCB] dark:border-[#2F2A24] shadow-2xl px-5 sm:px-7 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-7 lamp-sheet-up">
        <div className="sm:hidden mx-auto mb-1 h-1 w-10 rounded-full bg-[#E6DCCB] dark:bg-[#3A332B]" />
        <button
          type="button"
          onClick={() => onClose("dismissed")}
          aria-label="Close"
          className="absolute right-3 top-3 p-2 rounded-full text-[#9C9288] hover:text-[#1C1917] hover:bg-[#F5EFE5] dark:hover:text-[#F5F0E8] dark:hover:bg-[#26211C]"
        >
          <X className="w-4 h-4" />
        </button>

        <HairlineFigure figure={lamplight} play crop={[96, 240]} className="max-w-[300px] mx-auto" />

        <h2
          id="install-sheet-title"
          className="font-serif text-[26px] leading-tight font-medium tracking-tight text-center text-[#1C1917] dark:text-[#F5F0E8] mt-1"
        >
          Keep Lamp Close
        </h2>
        <p className="text-sm text-center text-[#6B635B] dark:text-[#B5ABA0] mt-1.5 max-w-[34ch] mx-auto">
          Add Lamp to your Home Screen and open your Bible with one tap, full screen, like any other app.
        </p>

        {!nativeInstall && (
          <ol className="mt-5 space-y-2.5">
            {steps.map((step, i) => (
              <li
                key={i}
                className="flex items-center gap-3 rounded-2xl bg-[#FAF7F2] dark:bg-[#171411] border border-[#EFE7DA] dark:border-[#2A2520] px-3 py-2.5"
              >
                <span className={iconChip}>{step.icon}</span>
                <span className="text-sm text-[#3D3731] dark:text-[#D9D0C5] leading-snug">
                  {step.text}
                </span>
              </li>
            ))}
          </ol>
        )}

        <div className="mt-5 flex flex-col-reverse sm:flex-row gap-2">
          <button
            type="button"
            onClick={() => onClose("dismissed")}
            className="flex-1 py-3 rounded-xl text-sm font-semibold text-[#6B635B] dark:text-[#B5ABA0] hover:bg-[#F5EFE5] dark:hover:bg-[#26211C] transition"
          >
            Not Now
          </button>
          <button
            ref={primaryRef}
            type="button"
            disabled={busy}
            onClick={nativeInstall ? install : () => onClose("dismissed")}
            className="flex-1 py-3 rounded-xl text-sm font-semibold bg-[#1C1917] text-[#FAF7F2] hover:bg-[#2E2924] dark:bg-[#DFB164] dark:text-[#141210] dark:hover:bg-[#E8C27F] inline-flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            {nativeInstall ? (
              <>
                <Download className="w-4 h-4" aria-hidden="true" />
                Install Lamp
              </>
            ) : (
              "Got It"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
