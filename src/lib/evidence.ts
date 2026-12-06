import type { Extraction, AnalysisResult } from "./analysis-schema";

function normalizeWhitespace(value: string): string {
  return value.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

/** Case-sensitive literal matching; only whitespace is normalized. */
export function quoteExistsInSource(source: string, quote: string): boolean {
  const normalizedQuote = normalizeWhitespace(quote);
  if (!normalizedQuote) return false;
  return normalizeWhitespace(source).includes(normalizedQuote);
}

/** Enforce evidence outside the model. Unverified claims cannot remain confirmed. */
export function verifyExtraction(source: string, extraction: Extraction): AnalysisResult {
  let verified = 0;
  let downgraded = 0;

  const requirements = extraction.requirements.map((requirement) => {
    if (requirement.status === "missing") return { ...requirement, evidenceQuote: "" };

    const isSupported = quoteExistsInSource(source, requirement.evidenceQuote);
    if (!isSupported) {
      downgraded += 1;
      return {
        ...requirement,
        status: "missing" as const,
        evidenceQuote: "",
        reason: "The source quote could not be verified. Confirm this item manually."
      };
    }

    verified += 1;
    return { ...requirement, evidenceQuote: requirement.evidenceQuote.trim() };
  });

  const vagueTerms = extraction.vagueTerms.filter((term) =>
    quoteExistsInSource(source, term.evidenceQuote) && quoteExistsInSource(source, term.term)
  );

  return { requirements, vagueTerms, questions: extraction.questions, evidence: { verified, downgraded } };
}
