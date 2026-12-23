import { describe, expect, it } from "bun:test";
import { caseStudyGenerationTemplate } from "../src/templates/generation-template";

describe("projectGenerationTemplate", () => {
  it("leaves voice and tone to the style guide", () => {
    const prompt = caseStudyGenerationTemplate.basePrompt ?? "";

    expect(prompt).toContain(
      "Follow the supplied style guide for voice, tone, wording and form",
    );
    expect(prompt).not.toContain("Tone:");
    expect(prompt).not.toContain("compelling");
  });
});
