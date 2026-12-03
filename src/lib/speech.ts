/**
 * Shared helpers for the browser's built-in speech synthesis (free, on-device,
 * no API key). Used by Bible read-aloud and the Beginner's Guide narrator.
 */

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function pickBestEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const pool = english.length ? english : voices;
  const ranked = [...pool].sort((a, b) => {
    const score = (v: SpeechSynthesisVoice) => {
      let s = 0;
      const name = v.name.toLowerCase();
      if (v.lang.toLowerCase() === "en-us") s += 10;
      if (name.includes("natural") || name.includes("neural")) s += 30;
      if (name.includes("samantha") || name.includes("ava") || name.includes("allison")) s += 20;
      if (name.includes("aria") || name.includes("jenny") || name.includes("guy")) s += 18;
      if (name.includes("google us english")) s += 16;
      if (v.default) s += 5;
      return s;
    };
    return score(b) - score(a);
  });
  return ranked[0] || null;
}
