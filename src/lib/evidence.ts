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

function normalizePhrase(value: string): string {
  return normalizeWhitespace(value)
    .toLocaleLowerCase()
    .replace(/[.,!?;:()[\]{}"'“”‘’]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Remove synthetic "Vague term: ..." requirement echoes when the same term is
 * already represented by an Unclear requirement. The canonical vague-term
 * record remains in the dedicated vagueTerms collection.
 */
function removeDuplicateVagueRequirementEchoes(
  requirements: AnalysisResult["requirements"],
  vagueTerms: Extraction["vagueTerms"]
): AnalysisResult["requirements"] {
  return requirements.filter((requirement, index) => {
    const match = requirement.item.match(/^\s*vague\s+(?:term|phrase|wording)\s*:\s*(.+)$/i);
    if (!match) return true;

    const term = normalizePhrase(match[1].replace(/^['"‘’“”]+|['"‘’“”]+$/g, ""));
    if (!term) return true;

    const termIsTracked = vagueTerms.some((vagueTerm) => normalizePhrase(vagueTerm.term) === term);
    if (!termIsTracked) return true;

    const hasUnclearOwner = requirements.some((other, otherIndex) => {
      if (otherIndex === index || other.status !== "unclear") return false;
      const evidence = ` ${normalizePhrase(other.evidenceQuote)} `;
      return evidence.includes(` ${term} `);
    });

    return !hasUnclearOwner;
  });
}

/** Enforce evidence outside the model. Unverified claims cannot remain confirmed. */
export function verifyExtraction(source: string, extraction: Extraction): AnalysisResult {
  let downgraded = 0;

  const verifiedRequirements = extraction.requirements.map((requirement) => {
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

    return { ...requirement, evidenceQuote: requirement.evidenceQuote.trim() };
  });

  const requirements = removeDuplicateVagueRequirementEchoes(verifiedRequirements, extraction.vagueTerms);
  const vagueTerms = extraction.vagueTerms.filter((term) =>
    quoteExistsInSource(source, term.evidenceQuote) && quoteExistsInSource(source, term.term)
  );
  const verified = requirements.filter((requirement) => requirement.status !== "missing").length;

  return { requirements, vagueTerms, questions: extraction.questions, evidence: { verified, downgraded } };
}
