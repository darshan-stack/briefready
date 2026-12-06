import { describe, expect, it } from "vitest";
import { ExtractionSchema } from "./analysis-schema";
import { quoteExistsInSource, verifyExtraction } from "./evidence";

const baseExtraction = {
  requirements: [
    { item: "Website", category: "deliverable", status: "confirmed", evidenceQuote: "Build a website", reason: "The request explicitly asks for a website." },
    { item: "Deadline", category: "deadline", status: "unclear", evidenceQuote: "quickly", reason: "The timing is not measurable." },
    { item: "Number of pages", category: "deliverable", status: "missing", evidenceQuote: "", reason: "No page count is given." },
    { item: "Online payments", category: "feature", status: "confirmed", evidenceQuote: "payments are supported", reason: "Unsupported quotation." }
  ],
  vagueTerms: [
    { term: "quickly", evidenceQuote: "quickly", whyItNeedsClarification: "No deadline is specified." },
    { term: "enterprise grade", evidenceQuote: "enterprise grade", whyItNeedsClarification: "Not present in the source." }
  ],
  questions: [{ question: "What is the required launch date?", priority: "high", topic: "Timeline" }]
};

describe("evidence verification", () => {
  it("matches exact phrases and normalizes whitespace only", () => {
    expect(quoteExistsInSource("Build a website quickly", "Build a website")).toBe(true);
    expect(quoteExistsInSource("Build a  website quickly", "Build a website")).toBe(true);
    expect(quoteExistsInSource("Build a website", "build a website")).toBe(false);
    expect(quoteExistsInSource("Build a website", "website for payments")).toBe(false);
  });

  it("downgrades unsupported evidence and filters unsupported vague terms", () => {
    const parsed = ExtractionSchema.parse(baseExtraction);
    const result = verifyExtraction("Build a website quickly", parsed);
    expect(result.requirements[0].status).toBe("confirmed");
    expect(result.requirements[1].status).toBe("unclear");
    expect(result.requirements[2].status).toBe("missing");
    expect(result.requirements[3].status).toBe("missing");
    expect(result.requirements[3].evidenceQuote).toBe("");
    expect(result.evidence.verified).toBe(2);
    expect(result.evidence.downgraded).toBe(1);
    expect(result.vagueTerms).toHaveLength(1);
  });
});
