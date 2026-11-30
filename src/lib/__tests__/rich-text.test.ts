import { describe, expect, it } from "vitest";
import { sanitizeRichNoteHtml } from "@/lib/rich-text";

const BYPASS_PAYLOADS = [
  "hi <<img>img src=x onerror=alert(1)>",
  "<<script>script>alert(1)<</script>/script>",
  "<img src=x onerror=alert(1)>",
  "<svg><svg onload=alert(1)>",
  "<scr<script>ipt>alert(1)</scr</script>ipt>",
  '<a href="javascript:alert(1)">x</a>',
  "<iframe src=javascript:alert(1)></iframe>",
  "<p onclick=alert(1)>hi</p>",
  '<span style="background:url(javascript:alert(1))">x</span>',
  "<<p>p onmouseover=alert(1)>x",
  "<div><<b>b>img src=x onerror=alert(1)//>",
  "<!--<img src=x onerror=alert(1)>-->",
  "<math><mi xlink:href=javascript:alert(1)>x</mi></math>",
];

describe("sanitizeRichNoteHtml", () => {
  it.each(BYPASS_PAYLOADS)("never outputs a live handler or dangerous tag: %s", (payload) => {
    const out = sanitizeRichNoteHtml(payload);
    expect(out).not.toMatch(/<\s*(img|script|svg|iframe|math|a)\b/i);
    expect(out).not.toMatch(/<[^>]*\son\w+\s*=/i);
    expect(out).not.toMatch(/<[^>]*javascript:/i);
  });

  it("escapes stray angle brackets instead of letting them form a tag", () => {
    expect(sanitizeRichNoteHtml("hi <<img>img src=x onerror=alert(1)>")).toBe(
      "hi &lt;img src=x onerror=alert(1)&gt;"
    );
  });

  it("keeps allowed formatting", () => {
    expect(sanitizeRichNoteHtml("<p><strong>Grace</strong> and <em>peace</em></p>")).toBe(
      "<p><strong>Grace</strong> and <em>peace</em></p>"
    );
  });

  it("drops attributes from allowed tags", () => {
    expect(sanitizeRichNoteHtml('<p id="x" onclick="evil()">Hi</p>')).toBe("<p>Hi</p>");
  });

  it("keeps plain text comparisons readable", () => {
    expect(sanitizeRichNoteHtml("<p>1 < 2 and 3 > 2</p>")).toBe("<p>1 &lt; 2 and 3 &gt; 2</p>");
  });
});
