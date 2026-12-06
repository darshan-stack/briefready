export function normalizeWhitespace(value) {
  return String(value || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

export function normalise(value) {
  return normalizeWhitespace(value).toLowerCase();
}

// Match the production evidence guard: normalize whitespace only; preserve case.
export function quoteExists(source, quote) {
  const needle = normalizeWhitespace(quote);
  return needle.length > 0 && normalizeWhitespace(source).includes(needle);
}

/** Count Missing items whose evidenceQuote is not exactly the empty string. */
export function countMissingEvidenceQuoteViolations(requirements) {
  return requirements.filter((item) => item.status === "missing" && item.evidenceQuote !== "").length;
}

export function expectationResults(testCase, requirements) {
  return testCase.expectedFindings.map((expected) => {
    const aliases = expected.matchAny.map(normalise);
    const labelCandidates = requirements.filter((item) => {
      const label = normalise(item.item);
      const wordCount = label ? label.split(/\s+/).length : 0;
      if (label.length > 80 || wordCount > 8) return false;
      return aliases.some((alias) =>
        label === alias ||
        label.startsWith(alias + " ") ||
        label.endsWith(" " + alias) ||
        label.includes(" " + alias + " ")
      );
    });

    // A source-grounded expected quote can identify a concept even when the
    // model uses a broader label. Missing expectations have no quote and
    // therefore still require a label match.
    const expectedQuoteWordCount = normalise(expected.evidenceQuote).split(/\s+/).filter(Boolean).length;
    const evidenceCandidates = expected.evidenceQuote && expectedQuoteWordCount >= 2
      ? requirements.filter((item) =>
          item.status !== "missing" &&
          quoteExists(testCase.sourceRequest, expected.evidenceQuote) &&
          quoteExists(item.evidenceQuote, expected.evidenceQuote)
        )
      : [];

    const candidates = [...new Set([...labelCandidates, ...evidenceCandidates])];
    const observed =
      labelCandidates.find((item) => item.status === expected.status) ||
      evidenceCandidates.find((item) => item.status === expected.status) ||
      labelCandidates[0] ||
      evidenceCandidates[0] ||
      null;
    const labelMatched = labelCandidates.some((item) => item.status === expected.status);
    const evidenceMatched = evidenceCandidates.some((item) => item.status === expected.status);
    return {
      label: expected.label,
      expectedStatus: expected.status,
      observedStatus: observed ? observed.status : "not_found",
      observedItem: observed ? observed.item : null,
      observedEvidenceQuote: observed ? observed.evidenceQuote : null,
      matchedBy: labelMatched ? "label" : evidenceMatched ? "source_quote" : "none",
      labelMatched,
      evidenceMatched,
      matched: labelMatched || evidenceMatched,
      ambiguousCandidates: candidates.length > 1
    };
  });
}


// Match a shorter model term only when its evidence contains the complete
// curated phrase from the source request. This avoids false positives from
// generic words while accepting "natural" for the expected phrase "feel natural".
export function vagueTermExpectationResults(testCase, vagueTerms) {
  return testCase.expectedVagueTerms.map((expected) => {
    const needle = normalise(expected);
    const observed = vagueTerms.find((item) => {
      const term = normalise(item.term);
      const directMatch = term.includes(needle);
      const shorterTermMatch =
        term.length >= 3 &&
        (` ${needle} `).includes(` ${term} `) &&
        quoteExists(testCase.sourceRequest, expected) &&
        quoteExists(item.evidenceQuote, expected);

      return quoteExists(testCase.sourceRequest, item.term) &&
        quoteExists(testCase.sourceRequest, item.evidenceQuote) &&
        (directMatch || shorterTermMatch);
    });

    return {
      term: expected,
      detected: Boolean(observed),
      observedTerm: observed ? observed.term : null,
      observedEvidenceQuote: observed ? observed.evidenceQuote : null
    };
  });
}
