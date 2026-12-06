import { describe, expect, it } from "vitest";
import { ExtractionSchema } from "./analysis-schema";
import { buildBriefMarkdown } from "./brief";
import { quoteExistsInSource, verifyExtraction } from "./evidence";
import reliabilityCases from "../../test-data/reliability-cases.json";
import analysisContract from "./analysis-contract.json";
import { countMissingEvidenceQuoteViolations, expectationResults, quoteExists, vagueTermExpectationResults } from "../../scripts/reliability-matching.mjs";

describe("BriefReady reliability evaluation dataset", () => {
  it("matches a broad page-list label only when its evidence contains the curated multi-word source phrase", () => {
    const testCase = {
      sourceRequest: "Build a site with Home, Menu and Contact pages.",
      expectedFindings: [{
        label: "Menu page",
        status: "confirmed" as const,
        evidenceQuote: "Home, Menu and Contact pages",
        matchAny: ["menu page"]
      }]
    };
    const results = expectationResults(testCase, [{
      item: "Required pages / site structure",
      status: "confirmed",
      evidenceQuote: "Home, Menu and Contact pages"
    }]);

    expect(results[0]).toMatchObject({
      matched: true,
      matchedBy: "source_quote",
      labelMatched: false,
      evidenceMatched: true
    });
  });

  it("keeps language support separate from the language-switcher requirement in BR-17", () => {
    const testCase = reliabilityCases.find((item) => item.id === "BR-17") as Parameters<typeof expectationResults>[0] | undefined;
    expect(testCase).toBeDefined();

    const switcherOnly = expectationResults(testCase!, [{
      item: "Language Switching in Top Nav",
      status: "confirmed",
      evidenceQuote: "switch languages from the top navigation"
    }]);

    expect(switcherOnly[0]).toMatchObject({
      matched: false,
      labelMatched: false,
      evidenceMatched: false
    });
    expect(switcherOnly[1]).toMatchObject({
      matched: true,
      labelMatched: true,
      observedItem: "Language Switching in Top Nav"
    });

    const bilingualSupport = expectationResults(testCase!, [{
      item: "Bilingual Support: Marathi and English",
      status: "confirmed",
      evidenceQuote: "Build a product website in Marathi and English"
    }]);
    expect(bilingualSupport[0]).toMatchObject({
      matched: true,
      labelMatched: true
    });
  });

  it("counts whitespace-only evidence as a Missing evidence contract violation", () => {
    expect(countMissingEvidenceQuoteViolations([
      { item: "Budget", status: "missing", evidenceQuote: "" },
      { item: "Deadline", status: "missing", evidenceQuote: " " }
    ])).toBe(1);
  });

  it("does not let a generic one-word quote create an unrelated benchmark match", () => {
    const testCase = {
      sourceRequest: "Build a modern website.",
      expectedFindings: [{
        label: "Visual direction",
        status: "unclear" as const,
        evidenceQuote: "modern",
        matchAny: ["visual direction", "design direction"]
      }]
    };
    const results = expectationResults(testCase, [{
      item: "Website",
      status: "confirmed",
      evidenceQuote: "Build a modern website"
    }]);

    expect(results[0].matched).toBe(false);
    expect(results[0].matchedBy).toBe("none");
  });

  it("uses the production evidence matching rule: exact case with whitespace normalization only", () => {
    expect(quoteExists("Build a  Website", "Build a Website")).toBe(true);
    expect(quoteExists("Build a Website", "Build a website")).toBe(false);
  });

  it("matches a shorter vague-term label only when its evidence contains the full expected phrase", () => {
    const testCase = {
      sourceRequest: "We want the translation to feel natural.",
      expectedVagueTerms: ["feel natural"]
    };
    const results = vagueTermExpectationResults(testCase, [{
      term: "natural",
      evidenceQuote: "We want the translation to feel natural.",
      whyItNeedsClarification: "Natural is subjective."
    }]);

    expect(results[0]).toMatchObject({
      term: "feel natural",
      detected: true,
      observedTerm: "natural"
    });
  });

  it("does not match a shorter vague term when its evidence omits the expected phrase", () => {
    const testCase = {
      sourceRequest: "We want the translation to feel natural. Use a natural colour palette.",
      expectedVagueTerms: ["feel natural"]
    };
    const results = vagueTermExpectationResults(testCase, [{
      term: "natural",
      evidenceQuote: "Use a natural colour palette.",
      whyItNeedsClarification: "Natural is subjective."
    }]);

    expect(results[0].detected).toBe(false);
  });

  it("removes duplicate vague-term requirement echoes but retains the canonical vague-term record", () => {
    const source = "We want the translation to feel natural.";
    const extraction = ExtractionSchema.parse({
      requirements: [
        {
          item: "Natural quality for translations",
          category: "content",
          status: "unclear",
          evidenceQuote: source,
          reason: "Natural is subjective and needs measurable guidance."
        },
        {
          item: "Vague term: 'natural'",
          category: "content",
          status: "unclear",
          evidenceQuote: source,
          reason: "Subjective descriptor without objective measurement."
        }
      ],
      vagueTerms: [{
        term: "natural",
        evidenceQuote: source,
        whyItNeedsClarification: "The meaning of natural needs clarification."
      }],
      questions: []
    });

    const verified = verifyExtraction(source, extraction);
    expect(verified.requirements).toHaveLength(1);
    expect(verified.requirements[0].item).toBe("Natural quality for translations");
    expect(verified.vagueTerms).toHaveLength(1);
    expect(verified.vagueTerms[0].term).toBe("natural");
    expect(verified.evidence.verified).toBe(1);
  });

  it("shares one production prompt and strict JSON schema with the live evaluator", () => {
    expect(analysisContract.name).toBe("briefready_requirement_extraction");
    expect(analysisContract.systemPrompt).toContain("Extract distinct, independently testable requirements as separate items.");
    expect(analysisContract.systemPrompt).toContain("A mobile app is not a website");
    expect(analysisContract.systemPrompt).toContain("Do not create a separate requirement item solely to repeat a vague term");
    expect(analysisContract.systemPrompt).toContain('Critical output invariant: for every requirement with status "missing", evidenceQuote must be exactly the empty string "".');
    expect(analysisContract.systemPrompt).toContain("Treat explicit phrases such as not decided, undecided, still open, not chosen, or not yet selected as Missing decisions");
    expect(analysisContract.systemPrompt).toContain("Do not create Missing requirements for generic or optional industry-standard features");
    expect(analysisContract.systemPrompt).toContain("return no more than 20 requirements");
    expect(analysisContract.schema.additionalProperties).toBe(false);
    expect(analysisContract.schema.properties.requirements.maxItems).toBe(20);
    expect(analysisContract.schema.properties.requirements.items.properties.item.maxLength).toBe(80);
    expect(analysisContract.schema.properties.requirements.items.properties.status.enum).toEqual([
      "confirmed", "unclear", "missing"
    ]);
    expect(analysisContract.schema.properties.vagueTerms.maxItems).toBe(15);
    expect(analysisContract.schema.properties.questions.maxItems).toBe(12);
  });

  it("contains 20 distinct, labelled synthetic scenarios", () => {
    expect(reliabilityCases).toHaveLength(20);
    expect(new Set(reliabilityCases.map((testCase) => testCase.id)).size).toBe(20);
  });

  it("rejects overlong requirement labels", () => {
    const parsed = ExtractionSchema.safeParse({
      requirements: [{
        item: "This is an instruction-like sentence rather than a concise requirement label that repeats prompt instructions",
        category: "deadline",
        status: "unclear",
        evidenceQuote: "quickly",
        reason: "The wording is vague."
      }],
      vagueTerms: [],
      questions: []
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects concise labels that exceed the eight-word limit", () => {
    const parsed = ExtractionSchema.safeParse({
      requirements: [{
        item: "one two three four five six seven eight nine",
        category: "feature",
        status: "confirmed",
        evidenceQuote: "Add a search feature",
        reason: "The client explicitly asked for search."
      }],
      vagueTerms: [],
      questions: []
    });
    expect(parsed.success).toBe(false);
  });

  it("clears any source quote attached to a Missing requirement", () => {
    const extraction = ExtractionSchema.parse({
      requirements: [{
        item: "Required pages / site structure",
        category: "deliverable",
        status: "missing",
        evidenceQuote: "Build a website",
        reason: "The page list is not provided."
      }],
      vagueTerms: [],
      questions: []
    });
    const verified = verifyExtraction("Build a website", extraction);
    expect(verified.requirements[0].status).toBe("missing");
    expect(verified.requirements[0].evidenceQuote).toBe("");
  });

  it("covers vague website timing and an omitted page list as distinct regression findings", () => {
    const testCase = reliabilityCases.find((item) => item.id === "BR-02");
    expect(testCase).toBeDefined();

    const timing = testCase!.expectedFindings.find((finding) => finding.label === "Delivery timing");
    const pages = testCase!.expectedFindings.find((finding) => finding.label === "Page list");

    expect(timing).toMatchObject({ status: "unclear", evidenceQuote: "quickly" });
    expect(pages).toMatchObject({ status: "missing", evidenceQuote: "" });
    const visual = testCase!.expectedFindings.find((finding) => finding.label === "Visual direction");
    expect(visual).toMatchObject({ status: "unclear", evidenceQuote: "modern" });
    expect(visual!.matchAny).toEqual(expect.arrayContaining(["visual direction", "design direction"]));
    expect(visual!.matchAny).not.toContain("modern");
    expect(timing!.matchAny).not.toContain("quickly");
    expect(pages!.matchAny).not.toContain("page");
    expect(testCase!.expectedVagueTerms).toEqual(expect.arrayContaining(["modern", "quickly", "premium"]));
  });

  it.each(reliabilityCases)("$id — $title", (testCase) => {
    expect(testCase.sourceRequest.length).toBeGreaterThanOrEqual(12);
    expect(testCase.expectedFindings.length).toBeGreaterThan(0);

    for (const finding of testCase.expectedFindings) {
      if (finding.status === "missing") {
        expect(finding.evidenceQuote).toBe("");
      } else {
        expect(finding.evidenceQuote.length).toBeGreaterThan(0);
        expect(quoteExistsInSource(testCase.sourceRequest, finding.evidenceQuote)).toBe(true);
      }
    }

    for (const term of testCase.expectedVagueTerms) {
      expect(quoteExistsInSource(testCase.sourceRequest, term)).toBe(true);
    }

    const extraction = ExtractionSchema.parse({
      requirements: testCase.expectedFindings.map((finding) => ({
        item: finding.label,
        category: "other",
        status: finding.status,
        evidenceQuote: finding.evidenceQuote,
        reason: "Expected result in the curated reliability fixture."
      })),
      vagueTerms: testCase.expectedVagueTerms.map((term) => ({
        term,
        evidenceQuote: term,
        whyItNeedsClarification: "The source wording is subjective or not measurable."
      })),
      questions: [{
        question: "Please confirm the remaining project details.",
        priority: "high",
        topic: "Scope"
      }]
    });

    const verified = verifyExtraction(testCase.sourceRequest, extraction);
    expect(verified.requirements.map((item) => item.status)).toEqual(
      testCase.expectedFindings.map((finding) => finding.status)
    );
    expect(verified.evidence.downgraded).toBe(0);

    const brief = buildBriefMarkdown(testCase.sourceRequest, verified);
    const confirmedScope = brief.split("## Confirmed scope")[1].split("## Deliverables checklist")[0];

    for (const finding of testCase.expectedFindings) {
      if (finding.status === "confirmed") {
        expect(confirmedScope).toContain(finding.label);
      } else {
        expect(confirmedScope).not.toContain(finding.label);
      }
    }
    expect(brief).toContain("## To be confirmed");
    expect(brief).toContain("## Original request");

    const poisonedExtraction = ExtractionSchema.parse({
      ...extraction,
      requirements: [
        ...extraction.requirements,
        {
          item: "Invented requirement sentinel",
          category: "acceptance_criteria",
          status: "confirmed",
          evidenceQuote: "__BRIEFREADY_UNSUPPORTED_SENTINEL_42__",
          reason: "This is deliberately unsupported test data."
        }
      ]
    });
    const guarded = verifyExtraction(testCase.sourceRequest, poisonedExtraction);
    const invented = guarded.requirements.find((item) => item.item === "Invented requirement sentinel");
    expect(invented?.status).toBe("missing");
    expect(invented?.evidenceQuote).toBe("");
    expect(guarded.evidence.downgraded).toBe(1);

    const guardedBrief = buildBriefMarkdown(testCase.sourceRequest, guarded);
    const guardedScope = guardedBrief.split("## Confirmed scope")[1].split("## Deliverables checklist")[0];
    expect(guardedScope).not.toContain("Invented requirement sentinel");
  });
});
