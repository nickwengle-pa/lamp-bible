/** Per-device choices for the live sermon recorder. */
export interface RecordPrefs {
  /** Live captions while recording (uses more battery). */
  captions: boolean;
  /** Room microphone mode: no call-style noise filtering, for a preacher across the room. */
  roomMic: boolean;
  /** Dim the screen to black after a while without a touch. */
  autoDim: boolean;
  /** The person says they built the "Lamp Quiet On/Off" iPhone Shortcuts. */
  shortcutsReady: boolean;
}

export const RECORD_PREFS_KEY = "lamp_record_prefs_v1";
export const BUBBLE_POSITION_KEY = "lamp_record_bubble_v1";
export const QUIET_ON_SHORTCUT = "Lamp Quiet On";
export const QUIET_OFF_SHORTCUT = "Lamp Quiet Off";

export const DEFAULT_RECORD_PREFS: RecordPrefs = {
  captions: true,
  roomMic: true,
  autoDim: false,
  shortcutsReady: false,
};

export function loadRecordPrefs(): RecordPrefs {
  try {
    const raw = window.localStorage.getItem(RECORD_PREFS_KEY);
    if (!raw) return DEFAULT_RECORD_PREFS;
    const parsed = JSON.parse(raw) as Partial<RecordPrefs>;
    return {
      captions: parsed.captions ?? DEFAULT_RECORD_PREFS.captions,
      roomMic: parsed.roomMic ?? DEFAULT_RECORD_PREFS.roomMic,
      autoDim: parsed.autoDim ?? DEFAULT_RECORD_PREFS.autoDim,
      shortcutsReady: parsed.shortcutsReady ?? DEFAULT_RECORD_PREFS.shortcutsReady,
    };
  } catch {
    return DEFAULT_RECORD_PREFS;
  }
}

export function saveRecordPrefs(prefs: RecordPrefs) {
  try {
    window.localStorage.setItem(RECORD_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // private mode or full storage: the choice just won't be remembered
  }
}

/** Opens the iPhone Shortcuts app to run a shortcut by name. iPhone and iPad only. */
export function runShortcut(name: string) {
  window.location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(name)}`;
}
