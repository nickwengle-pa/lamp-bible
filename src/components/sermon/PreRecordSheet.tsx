"use client";

import React, { useEffect, useState } from "react";
import { X, Mic, MoonStar, BellOff, Captions, AudioLines, Moon, Keyboard, ChevronDown } from "lucide-react";
import {
  QUIET_OFF_SHORTCUT,
  QUIET_ON_SHORTCUT,
  RecordPrefs,
  runShortcut,
} from "./record-prefs";

interface PreRecordSheetProps {
  open: boolean;
  platform: "ios" | "android" | "other";
  captionsSupported: boolean;
  prefs: RecordPrefs;
  onPrefsChange: (prefs: RecordPrefs) => void;
  onCancel: () => void;
  /** `quietConfirmed` is true when the person ticked Do Not Disturb or Silent. */
  onStart: (quietConfirmed: boolean) => void;
}

function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative shrink-0 h-[31px] w-[51px] rounded-full transition-colors duration-200 ${
        checked ? "bg-[#34C759]" : "bg-[#D9D2C6] dark:bg-[#3A332B]"
      }`}
    >
      <span
        className={`absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow transition-transform duration-200 ${
          checked ? "translate-x-5" : ""
        }`}
      />
    </button>
  );
}

function Row({
  icon,
  title,
  detail,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  detail: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 px-3.5 py-3">
      <span className="mt-0.5 h-8 w-8 shrink-0 rounded-lg bg-[#F7EAD0] dark:bg-[#33281A] text-[#7B531A] dark:text-[#E8C98F] inline-flex items-center justify-center">
        {icon}
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-[#1C1917] dark:text-[#F5F0E8]">{title}</p>
        <div className="text-xs leading-snug text-[#6B635B] dark:text-[#A39A90] mt-0.5">{detail}</div>
      </div>
      {children}
    </div>
  );
}

const GROUP =
  "rounded-2xl bg-[#FAF7F2] dark:bg-[#141210] border border-[#E6DCCB] dark:border-[#2F2A24] divide-y divide-[#E6DCCB] dark:divide-[#2F2A24]";
const GROUP_LABEL = "px-1 mb-1.5 text-xs font-semibold text-[#6B635B] dark:text-[#A39A90]";

/**
 * The checklist shown before a live recording starts. The top group is a
 * reminder only: a web app cannot switch Do Not Disturb or the ringer. On an
 * iPhone, two personal Shortcuts ("Lamp Quiet On" / "Lamp Quiet Off") can do
 * it in one tap once the person has built them. The bottom group is real.
 */
export default function PreRecordSheet({
  open,
  platform,
  captionsSupported,
  prefs,
  onPrefsChange,
  onCancel,
  onStart,
}: PreRecordSheetProps) {
  const [dnd, setDnd] = useState(false);
  const [silent, setSilent] = useState(false);
  const [showSetup, setShowSetup] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDnd(false);
    setSilent(false);
    setShowSetup(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  const set = (patch: Partial<RecordPrefs>) => onPrefsChange({ ...prefs, ...patch });
  const ios = platform === "ios";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pre-record-title"
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] lamp-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="relative w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FDFCFA] dark:bg-[#1D1A17] border-t sm:border border-[#E6DCCB] dark:border-[#2F2A24] shadow-2xl px-4 sm:px-6 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-6 lamp-sheet-up">
        <div className="sm:hidden mx-auto mb-1 h-1 w-10 rounded-full bg-[#E6DCCB] dark:bg-[#3A332B]" />
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close"
          className="absolute right-3 top-3 p-2 rounded-full text-[#9C9288] hover:text-[#1C1917] hover:bg-[#F5EFE5] dark:hover:text-[#F5F0E8] dark:hover:bg-[#26211C]"
        >
          <X className="w-4 h-4" />
        </button>

        <h2 id="pre-record-title" className="font-serif text-2xl font-medium mt-2">
          Before You Record
        </h2>

        <p className={`${GROUP_LABEL} mt-4`}>On Your Phone</p>
        <div className={GROUP}>
          <Row
            icon={<MoonStar className="w-4 h-4" />}
            title="Do Not Disturb"
            detail={
              ios
                ? "Swipe down from the top right corner, tap Focus, then Do Not Disturb."
                : "Swipe down from the top of the screen and tap Do Not Disturb."
            }
          >
            <Switch checked={dnd} onChange={setDnd} label="Do Not Disturb Is On" />
          </Row>
          <Row
            icon={<BellOff className="w-4 h-4" />}
            title="Silence Your Phone"
            detail={
              ios
                ? "Flip the side switch, or hold the Action Button on newer iPhones."
                : "Press a volume button, then tap the bell until it shows silent."
            }
          >
            <Switch checked={silent} onChange={setSilent} label="Phone Is Silenced" />
          </Row>
          {ios && (
            <Row
              icon={<Keyboard className="w-4 h-4" />}
              title="Hide The Keyboard Mic"
              detail="Optional. In Settings, General, Keyboard, turn off Enable Dictation. That removes the mic key from the keyboard everywhere."
            />
          )}
        </div>
        <p className="px-1 mt-1.5 text-[11px] leading-snug text-[#8C8278]">
          Lamp runs in the browser, so it can&apos;t switch these itself. The switches above are your checklist.
        </p>

        {ios && (
          <div className="mt-3 rounded-2xl border border-[#E6DCCB] dark:border-[#2F2A24]">
            {prefs.shortcutsReady ? (
              <div className="flex items-center gap-2 p-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setDnd(true);
                    runShortcut(QUIET_ON_SHORTCUT);
                  }}
                  className="flex-1 h-11 rounded-xl bg-[#1C1917] dark:bg-[#DFB164] text-white dark:text-[#141210] text-sm font-semibold"
                >
                  Turn On Quiet Mode
                </button>
                <button
                  type="button"
                  onClick={() => set({ shortcutsReady: false })}
                  className="h-11 px-3 rounded-xl text-xs font-medium text-[#6B635B] dark:text-[#A39A90] hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520]"
                >
                  Remove
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  aria-expanded={showSetup}
                  onClick={() => setShowSetup((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-3 text-left text-sm font-semibold text-[#7B531A] dark:text-[#DFB164]"
                >
                  Set Up One Tap Quiet Mode
                  <ChevronDown className={`w-4 h-4 transition-transform ${showSetup ? "rotate-180" : ""}`} />
                </button>
                {showSetup && (
                  <div className="px-3.5 pb-3.5 text-xs leading-relaxed text-[#3F3A35] dark:text-[#CFC5B9]">
                    <p>A one-time setup in Apple&apos;s Shortcuts app lets Lamp switch these for you:</p>
                    <ol className="list-decimal pl-5 mt-1.5 space-y-1">
                      <li>Open Shortcuts and tap the plus button.</li>
                      <li>
                        Add the action <b>Set Focus</b> and set it to turn Do Not Disturb <b>On</b>. On an iPhone 15 Pro or newer, also add <b>Set Silent Mode</b>, On.
                      </li>
                      <li>
                        Name it exactly <b>{QUIET_ON_SHORTCUT}</b>.
                      </li>
                      <li>
                        Make a second one that turns them Off, named <b>{QUIET_OFF_SHORTCUT}</b>.
                      </li>
                    </ol>
                    <button
                      type="button"
                      onClick={() => {
                        set({ shortcutsReady: true });
                        setShowSetup(false);
                      }}
                      className="mt-3 w-full h-11 rounded-xl border border-[#DFC9A3] dark:border-[#4A3A22] text-sm font-semibold text-[#7B531A] dark:text-[#DFB164]"
                    >
                      My Shortcuts Are Ready
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <p className={`${GROUP_LABEL} mt-5`}>In Lamp</p>
        <div className={GROUP}>
          {captionsSupported && (
            <Row
              icon={<Captions className="w-4 h-4" />}
              title="Live Captions"
              detail="Words on screen as the pastor speaks. Uses more battery. The final transcript comes from the audio either way."
            >
              <Switch
                checked={prefs.captions}
                onChange={(v) => set({ captions: v })}
                label="Live Captions"
              />
            </Row>
          )}
          <Row
            icon={<AudioLines className="w-4 h-4" />}
            title="Room Microphone"
            detail="Best for a preacher across the room. Turn it off if the speaker is right next to the phone."
          >
            <Switch
              checked={prefs.roomMic}
              onChange={(v) => set({ roomMic: v })}
              label="Room Microphone"
            />
          </Row>
          <Row
            icon={<Moon className="w-4 h-4" />}
            title="Auto Dim Screen"
            detail="Saves battery. The screen goes black after 45 seconds without a touch. Double tap to wake it."
          >
            <Switch
              checked={prefs.autoDim}
              onChange={(v) => set({ autoDim: v })}
              label="Auto Dim Screen"
            />
          </Row>
        </div>

        <button
          type="button"
          onClick={() => onStart(dnd || silent)}
          className="mt-5 w-full h-12 rounded-2xl bg-[#9A6B24] hover:bg-[#7B531A] text-white font-semibold text-sm shadow-md inline-flex items-center justify-center gap-2"
        >
          <Mic className="w-5 h-5" />
          Start Recording
        </button>
      </div>
    </div>
  );
}
