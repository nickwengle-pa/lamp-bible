/**
 * "Add Lamp to your Home Screen" support.
 *
 * Android Chrome (and Edge, Samsung Internet) fire `beforeinstallprompt` once the
 * page is installable; we hold on to that event so a real Install button can call
 * `prompt()` later. iPhone and iPad have no install API at all, so there we can
 * only show the Share > Add to Home Screen steps.
 *
 * The listener is attached as soon as this module loads on the client, because
 * the event can fire before React has mounted anything.
 */

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export type InstallPlatform = "ios" | "android" | "other";

/** Per-device memory: "dismissed" or "installed". */
export const INSTALL_PROMPT_KEY = "lamp_install_prompt_v1";

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

if (typeof window !== "undefined") {
  // An early inline script in the root layout may already have caught it.
  const early = (window as Window & { __lampInstallEvent?: BeforeInstallPromptEvent })
    .__lampInstallEvent;
  if (early) deferred = early;
  window.addEventListener("beforeinstallprompt", (e) => {
    // Keep Chrome's own mini-infobar from racing our sheet; we show the button.
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    rememberInstallChoice("installed");
    notify();
  });
}

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferred;
}

export function subscribeInstallPrompt(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Shows the browser's native install dialog. Resolves true when accepted. */
export async function runNativeInstall(): Promise<boolean> {
  const evt = deferred;
  if (!evt) return false;
  deferred = null; // an event can only be prompted once
  notify();
  try {
    await evt.prompt();
    const choice = await evt.userChoice;
    if (choice.outcome === "accepted") rememberInstallChoice("installed");
    return choice.outcome === "accepted";
  } catch {
    return false;
  }
}

/** True when Lamp is already running from the Home Screen. */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    window.matchMedia?.("(display-mode: fullscreen)").matches === true
  );
}

export function detectInstallPlatform(): InstallPlatform {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent || "";
  // iPadOS 13+ reports itself as a Mac; touch points give it away.
  const iPadAsMac = /Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
  if (/iPhone|iPad|iPod/.test(ua) || iPadAsMac) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

/** Phones and tablets only. Desktop browsers have their own install icon. */
export function shouldOfferInstall(): boolean {
  if (typeof window === "undefined") return false;
  if (isStandalone()) return false;
  if (detectInstallPlatform() === "other") return false;
  try {
    if (window.localStorage.getItem(INSTALL_PROMPT_KEY)) return false;
  } catch {
    // storage blocked (private mode): still fine to offer once this visit
  }
  return true;
}

export function rememberInstallChoice(choice: "dismissed" | "installed") {
  try {
    window.localStorage.setItem(INSTALL_PROMPT_KEY, choice);
  } catch {
    // ignore
  }
}
