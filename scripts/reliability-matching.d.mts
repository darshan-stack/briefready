export interface ExpectedFinding {
  label: string;
  status: "confirmed" | "unclear" | "missing";
  evidenceQuote: string;
  matchAny: string[];
}

export interface RequirementCandidate {
  item: string;
  status: "confirmed" | "unclear" | "missing";
  evidenceQuote: string;
}

export interface ReliabilityCase {
  sourceRequest: string;
  expectedFindings: ExpectedFinding[];
}

export interface FindingMatch {
  label: string;
  expectedStatus: "confirmed" | "unclear" | "missing";
  observedStatus: "confirmed" | "unclear" | "missing" | "not_found";
  observedItem: string | null;
  observedEvidenceQuote: string | null;
  matchedBy: "label" | "source_quote" | "none";
  labelMatched: boolean;
  evidenceMatched: boolean;
  matched: boolean;
  ambiguousCandidates: boolean;
}

export function normalizeWhitespace(value: string): string;
export function normalise(value: string): string;
export function quoteExists(source: string, quote: string): boolean;
export function countMissingEvidenceQuoteViolations(requirements: RequirementCandidate[]): number;
export function expectationResults(testCase: ReliabilityCase, requirements: RequirementCandidate[]): FindingMatch[];


export interface VagueTermCase {
  sourceRequest: string;
  expectedVagueTerms: string[];
}

export interface VagueTermCandidate {
  term: string;
  evidenceQuote: string;
  whyItNeedsClarification?: string;
}

export interface VagueTermMatch {
  term: string;
  detected: boolean;
  observedTerm: string | null;
  observedEvidenceQuote: string | null;
}

export function vagueTermExpectationResults(
  testCase: VagueTermCase,
  vagueTerms: VagueTermCandidate[]
): VagueTermMatch[];
