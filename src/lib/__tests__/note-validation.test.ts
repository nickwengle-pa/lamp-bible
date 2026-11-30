import { describe, expect, it } from "vitest";
import { cleanNoteFields, safeHttpsUrl, safeNoteId } from "@/lib/note-validation";

describe("cleanNoteFields", () => {
  it("drops unknown fields and keeps known ones", () => {
    const out = cleanNoteFields({ title: "Hi", isAdmin: true, __proto__x: 1, tags: ["a", 5] });
    expect(out).toEqual({ title: "Hi", tags: ["a"] });
  });

  it("only keeps https URLs", () => {
    expect(safeHttpsUrl("javascript:alert(1)")).toBeUndefined();
    expect(safeHttpsUrl("http://example.com")).toBeUndefined();
    expect(safeHttpsUrl("https://www.youtube.com/watch?v=abc")).toBe(
      "https://www.youtube.com/watch?v=abc"
    );
  });

  it("caps lengths", () => {
    const out = cleanNoteFields({ title: "x".repeat(1000), tags: Array(200).fill("t") });
    expect(out.title).toHaveLength(300);
    expect(out.tags).toHaveLength(50);
  });

  it("sanitizes personal note HTML and derives plain text", () => {
    const out = cleanNoteFields({ personalNotesHtml: "<p>Hi<img src=x onerror=alert(1)></p>" });
    expect(out.personalNotesHtml).toBe("<p>Hi</p>");
    expect(out.personalNotes).toBe("Hi");
  });

  it("rejects odd note ids", () => {
    expect(safeNoteId("ok-id_1")).toBe("ok-id_1");
    expect(safeNoteId("../../lamp_users_v1")).not.toBe("../../lamp_users_v1");
  });
});
