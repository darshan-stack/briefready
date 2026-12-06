import { describe, expect, it } from "vitest";
import { buildBriefMarkdown, titleFromRequest } from "./brief";
import type { AnalysisResult } from "./analysis-schema";

const analysis: AnalysisResult = {
  requirements: [
    { item: "Website", category: "deliverable", status: "confirmed", evidenceQuote: "Build a website", reason: "Explicitly requested." },
    { item: "Visual direction", category: "feature", status: "unclear", evidenceQuote: "modern", reason: "The term needs a shared definition." },
    { item: "Deadline", category: "deadline", status: "missing", evidenceQuote: "", reason: "No deadline was supplied." }
  ],
  vagueTerms: [],
  questions: [{ question: "What date should the website be ready?", priority: "high", topic: "Timeline" }],
  evidence: { verified: 2, downgraded: 0 }
};

describe("project brief generation", () => {
  it("includes only confirmed requirements in confirmed scope", () => {
    const markdown = buildBriefMarkdown("Build a website", analysis);
    const confirmedScope = markdown.split("## Confirmed scope")[1].split("## Deliverables checklist")[0];
    expect(confirmedScope).toContain("Website");
    expect(confirmedScope).not.toContain("Visual direction");
    expect(confirmedScope).not.toContain("Deadline");
    expect(markdown).toContain("## To be confirmed");
    expect(markdown).toContain("## Original request");
  });

  it("creates a short safe title from the first sentence", () => {
    expect(titleFromRequest("Build a website. Add a menu." )).toBe("Build a website");
    expect(titleFromRequest("   ")).toBe("Project brief");
  });
});
