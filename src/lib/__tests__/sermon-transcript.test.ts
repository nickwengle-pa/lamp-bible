import { describe, expect, it } from "vitest";
import { buildTranscriptPrompt } from "../sermon-transcript";

const base = {
  title: "",
  keyThemes: [],
  scriptureReferences: [],
  personalNotes: "",
};

describe("buildTranscriptPrompt", () => {
  it("has no spelling guide when nothing is known", () => {
    expect(buildTranscriptPrompt(base)).not.toContain("SPELLING GUIDE");
  });

  it("lists the speaker, passages and typed notes as a spelling guide", () => {
    const prompt = buildTranscriptPrompt({
      ...base,
      speaker: "Pastor Okonkwo",
      scriptureReferences: [{ reference: "Habakkuk 3:17-19", context: "" }],
      personalNotes: "hesed = steadfast love",
    });
    expect(prompt).toContain("Speaker: Pastor Okonkwo");
    expect(prompt).toContain("Passages preached: Habakkuk 3:17-19");
    expect(prompt).toContain("hesed = steadfast love");
    expect(prompt).toContain("Never add anything from the guide");
  });
});
