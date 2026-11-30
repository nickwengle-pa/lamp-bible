/** Required ESV notice (Crossway ESV API terms). */
export const ESV_COPYRIGHT =
  "Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved. The ESV text may not be quoted in any publication made available to the public by a Creative Commons license. The ESV may not be translated into any other language.";

/** Short credit for quote cards and shared verses. */
export const SHORT_CREDITS: Record<string, string> = {
  esv: "ESV® © 2001 Crossway. Used by permission.",
  niv: "NIV® © 1973, 1978, 1984, 2011 Biblica, Inc.™ Used by permission.",
  nlt: "NLT © 1996, 2004, 2015 Tyndale House Foundation. Used by permission.",
  nasb: "NASB® © The Lockman Foundation. Used by permission.",
};

export function shortCreditFor(translationId: string | undefined): string | null {
  if (!translationId) return null;
  return SHORT_CREDITS[translationId.toLowerCase()] ?? null;
}
