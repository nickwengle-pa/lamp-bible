"use client";

/**
 * API.Bible Fair Use Management System (FUMS) reporting, required by the
 * API.Bible license whenever licensed text (NIV, NLT, NASB) is shown.
 * https://docs.api.bible/guides/fair-use
 */
const FUMS_SRC = "https://cdn.scripture.api.bible/fums/fumsv2.min.js";

type FumsWindow = Window & { _BAPI?: { t: (fumsId: string) => void } };

let loader: Promise<void> | null = null;
const reported = new Set<string>();

function loadFums(): Promise<void> {
  if (loader) return loader;
  loader = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = FUMS_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loader = null;
      reject(new Error("FUMS script failed to load"));
    };
    document.head.appendChild(script);
  });
  return loader;
}

export function reportFums(fumsId: string | undefined): void {
  if (!fumsId || typeof window === "undefined" || reported.has(fumsId)) return;
  reported.add(fumsId);
  loadFums()
    .then(() => (window as FumsWindow)._BAPI?.t(fumsId))
    .catch(() => reported.delete(fumsId));
}
