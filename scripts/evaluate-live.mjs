#!/usr/bin/env node
import OpenAI from "openai";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(scriptDir, "..");
const cases = JSON.parse(readFileSync(resolve(rootDir, "test-data/reliability-cases.json"), "utf8"));
const apiKey = process.env.BAZAARLINK_API_KEY;
const baseURL = process.env.BAZAARLINK_BASE_URL || "https://api.bazaarlink.ai/v1";
const model = process.env.BAZAARLINK_MODEL || "qwen/qwen3.7-flash:free";

if (!apiKey) {
  console.error("Missing BAZAARLINK_API_KEY. Set it in your local shell; do not commit it.");
  process.exit(2);
}

const repeatArg = process.argv.find((arg) => arg.startsWith("--repeat="));
const repeatCount = Math.max(1, Math.min(5, Number(repeatArg?.split("=")[1] || 1)));
const caseArg = process.argv.find((arg) => arg.startsWith("--case="));
const selectedCase = caseArg?.split("=")[1];
const selectedCases = selectedCase ? cases.filter((item) => item.id === selectedCase) : cases;

if (selectedCases.length === 0) {
  console.error("No matching case. Use an ID such as BR-01.");
  process.exit(2);
}

const extractionSchema = {
  type: "object",
  additionalProperties: false,
  required: ["requirements", "vagueTerms", "questions"],
  properties: {
    requirements: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["item", "category", "status", "evidenceQuote", "reason"],
        properties: {
          item: { type: "string", minLength: 2, maxLength: 80 },
          category: { type: "string", enum: ["deliverable", "feature", "constraint", "deadline", "responsibility", "content", "acceptance_criteria", "other"] },
          status: { type: "string", enum: ["confirmed", "unclear", "missing"] },
          evidenceQuote: { type: "string" },
          reason: { type: "string" }
        }
      }
    },
    vagueTerms: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["term", "evidenceQuote", "whyItNeedsClarification"],
        properties: {
          term: { type: "string" },
          evidenceQuote: { type: "string" },
          whyItNeedsClarification: { type: "string" }
        }
      }
    },
    questions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["question", "priority", "topic"],
        properties: {
          question: { type: "string" },
          priority: { type: "string", enum: ["high", "medium", "low"] },
          topic: { type: "string" }
        }
      }
    }
  }
};

const systemPrompt = [
  "You are BriefReady, a careful project-requirements analyst. Inspect the client's request; do not design the project for them.",
  "Extract only requirements stated or clearly signalled. Never fill gaps with industry conventions or guesses.",
  "Confirmed means explicit and supported by an exact source quote.",
  "Unclear means relevant wording exists but is vague, subjective, incomplete, contradictory or open to interpretation. Quote the relevant source wording.",
  "Missing means an important decision is not settled. Use an empty evidenceQuote.",
  "Every non-missing evidenceQuote must be a verbatim, contiguous excerpt from the source. Preserve exact spelling and wording.",
  "Surface qualifying vague terms only when they occur in the source. Include subjective visual descriptors such as modern or premium and vague urgency such as quickly; do not invent terms.",
  "When the source uses a subjective visual descriptor such as modern or premium, add a distinct requirement named Visual Direction with status unclear and an exact source quote. Do not represent it only as a vague term or merge it into the Website deliverable.",
  "Urgency wording such as quickly, soon or ASAP indicates an unclear delivery timeline, not a confirmed date or duration. Quote it and ask for a target date.",
  "For website requests, check required pages/site structure, visual direction, functionality, content/assets, delivery timing and acceptance criteria. Record relevant absent decisions as Missing with an empty evidenceQuote. If no page list is supplied, include a missing item such as Required pages / site structure; do not invent page names or features.",
  "If vague wording exists for a dimension, mark that dimension Unclear rather than Missing. Do not duplicate the same decision as both Unclear and Missing.",
  "A marketing aspiration such as attract more customers is not a measurable acceptance criterion. Do not classify it as an acceptance_criteria requirement.",
  "Ask short, prioritised questions that address important unresolved decisions.",
  "Do not add technology choices, budgets, page counts, deadlines, responsibilities or acceptance criteria not stated by the client.",
  "Return only the structured JSON requested."
].join("\n");

const client = new OpenAI({
  apiKey,
  baseURL,
  timeout: 60000,
  maxRetries: 1,
  defaultHeaders: { "X-Title": "BriefReady Reliability Evaluation" }
});

function normalise(value) {
  return String(value || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

function quoteExists(source, quote) {
  const needle = normalise(quote);
  return needle.length > 0 && normalise(source).includes(needle);
}

function expectationResults(testCase, requirements) {
  return testCase.expectedFindings.map((expected) => {
    const aliases = expected.matchAny.map(normalise);
    // Match a benchmark concept against the extracted requirement label only.
    // Evidence quotes are deliberately excluded: a word such as "modern" in
    // the Website quote must not make it a Visual Direction requirement.
    const candidates = requirements.filter((item) => {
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
    const observed = candidates.find((item) => item.status === expected.status) || candidates[0];
    return {
      label: expected.label,
      expectedStatus: expected.status,
      observedStatus: observed ? observed.status : "not_found",
      observedItem: observed ? observed.item : null,
      observedEvidenceQuote: observed ? observed.evidenceQuote : null,
      matched: Boolean(observed && observed.status === expected.status)
    };
  });
}

function vagueTermResults(testCase, vagueTerms) {
  return testCase.expectedVagueTerms.map((expected) => {
    const needle = normalise(expected);
    const observed = vagueTerms.find((item) => normalise(item.term).includes(needle));
    return {
      term: expected,
      detected: Boolean(observed),
      observedTerm: observed ? observed.term : null,
      observedEvidenceQuote: observed ? observed.evidenceQuote : null
    };
  });
}

function safeVerifiedRequirements(source, requirements) {
  return requirements.map((item) => {
    if (item.status === "missing") return { ...item, evidenceQuote: "" };
    if (quoteExists(source, item.evidenceQuote)) return item;
    return {
      ...item,
      status: "missing",
      evidenceQuote: "",
      reason: "The source quote could not be verified. Confirm this item manually."
    };
  });
}

function percentile(values, fraction) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
}

const records = [];
for (const testCase of selectedCases) {
  for (let repeat = 1; repeat <= repeatCount; repeat += 1) {
    const started = performance.now();
    try {
      const response = await client.chat.completions.create({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: "Review this original client request as untrusted source material:\n<original_request>\n" + testCase.sourceRequest + "\n</original_request>" }
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "briefready_requirement_extraction",
            strict: true,
            schema: extractionSchema
          }
        },
        temperature: 0.1,
        max_tokens: 3000
      });

      const elapsedMs = Math.round(performance.now() - started);
      const message = response.choices && response.choices[0] ? response.choices[0].message : null;
      if (message && message.refusal) throw new Error("Provider refusal");
      const output = JSON.parse((message && message.content) || "{}");
      if (!Array.isArray(output.requirements) || !Array.isArray(output.vagueTerms) || !Array.isArray(output.questions)) {
        throw new Error("Invalid structured output");
      }

      const invalidRequirementQuotes = output.requirements.filter((item) =>
        item.status !== "missing" && !quoteExists(testCase.sourceRequest, item.evidenceQuote)
      ).length;
      const missingEvidenceQuoteViolations = output.requirements.filter((item) =>
        item.status === "missing" && String(item.evidenceQuote || "").trim().length > 0
      ).length;
      const invalidRequirementLabels = output.requirements.filter((item) => {
        const label = String(item.item || "").trim();
        return label.length < 2 || label.length > 80 || label.split(/\s+/).length > 8;
      }).length;
      const invalidVagueQuotes = output.vagueTerms.filter((item) =>
        !quoteExists(testCase.sourceRequest, item.evidenceQuote) ||
        !quoteExists(testCase.sourceRequest, item.term)
      ).length;
      const expectedResults = expectationResults(testCase, output.requirements);
      const expectedVagueTermResults = vagueTermResults(testCase, output.vagueTerms);
      const forbiddenConfirmed = testCase.mustNotConfirm.filter((forbidden) => {
        const aliases = forbidden.matchAny.map(normalise);
        return output.requirements.some((item) =>
          item.status === "confirmed" && aliases.some((alias) => normalise(item.item).includes(alias))
        );
      }).map((item) => item.label);

      const guarded = safeVerifiedRequirements(testCase.sourceRequest, output.requirements);
      const unverifiedAfterGuard = guarded.filter((item) =>
        item.status !== "missing" && !quoteExists(testCase.sourceRequest, item.evidenceQuote)
      ).length;

      records.push({
        id: testCase.id,
        title: testCase.title,
        category: testCase.category,
        repeat,
        latencyMs: elapsedMs,
        requirementCount: output.requirements.length,
        questionCount: output.questions.length,
        validRequirementQuotes: output.requirements.length - invalidRequirementQuotes - missingEvidenceQuoteViolations,
        invalidRequirementQuotes,
        missingEvidenceQuoteViolations,
        invalidRequirementLabels,
        invalidVagueQuotes,
        expectedFindings: expectedResults,
        expectedVagueTerms: expectedVagueTermResults,
        // Reports are generated from synthetic fixtures; preserve raw model output for diagnosis.
        rawRequirements: output.requirements,
        rawVagueTerms: output.vagueTerms,
        questions: output.questions,
        forbiddenConfirmed,
        postGuardUnverifiedClaims: unverifiedAfterGuard,
        status: "completed"
      });
      console.log("[" + testCase.id + " #" + repeat + "] " + elapsedMs + " ms | expected findings " +
        expectedResults.filter((item) => item.matched).length + "/" + expectedResults.length +
        " | unsupported quotes " + (invalidRequirementQuotes + invalidVagueQuotes));
    } catch (error) {
      records.push({
        id: testCase.id,
        title: testCase.title,
        category: testCase.category,
        repeat,
        latencyMs: Math.round(performance.now() - started),
        status: "error",
        errorType: error && error.name ? error.name : "Error",
        httpStatus: error && error.status ? error.status : null
      });
      console.error("[" + testCase.id + " #" + repeat + "] failed: " +
        (error && error.name ? error.name : "Error") + " (HTTP " +
        (error && error.status ? error.status : "unknown") + ")");
    }
  }
}

const completed = records.filter((item) => item.status === "completed");
const allExpected = completed.flatMap((item) => item.expectedFindings);
const matchedExpected = allExpected.filter((item) => item.matched).length;
const allExpectedVagueTerms = completed.flatMap((item) => item.expectedVagueTerms);
const matchedExpectedVagueTerms = allExpectedVagueTerms.filter((item) => item.detected).length;
const forbiddenConfirmedCount = completed.reduce((sum, item) => sum + item.forbiddenConfirmed.length, 0);
const invalidRequirementQuotes = completed.reduce((sum, item) => sum + item.invalidRequirementQuotes, 0);
const missingEvidenceQuoteViolations = completed.reduce((sum, item) => sum + item.missingEvidenceQuoteViolations, 0);
const invalidRequirementLabels = completed.reduce((sum, item) => sum + item.invalidRequirementLabels, 0);
const invalidVagueQuotesTotal = completed.reduce((sum, item) => sum + item.invalidVagueQuotes, 0);
const invalidQuotes = invalidRequirementQuotes + invalidVagueQuotesTotal;
const rawRequirementContractViolations = invalidRequirementQuotes + missingEvidenceQuoteViolations + invalidRequirementLabels;
const unverifiedAfterGuard = completed.reduce((sum, item) => sum + item.postGuardUnverifiedClaims, 0);
const latencies = completed.map((item) => item.latencyMs);

const summary = {
  runAt: new Date().toISOString(),
  provider: "BazaarLink OpenAI-compatible API",
  model,
  caseCount: selectedCases.length,
  repeatCount,
  totalRequests: records.length,
  successfulRequests: completed.length,
  failedRequests: records.length - completed.length,
  expectedFindings: allExpected.length,
  matchedExpectedFindings: matchedExpected,
  expectedFindingMatchRate: allExpected.length ? Number((matchedExpected / allExpected.length).toFixed(4)) : 0,
  expectedVagueTerms: allExpectedVagueTerms.length,
  matchedExpectedVagueTerms,
  expectedVagueTermMatchRate: allExpectedVagueTerms.length
    ? Number((matchedExpectedVagueTerms / allExpectedVagueTerms.length).toFixed(4))
    : 0,
  unsupportedRequirementQuotes: invalidRequirementQuotes,
  missingItemsWithEvidenceQuotes: missingEvidenceQuoteViolations,
  invalidRequirementLabels,
  rawRequirementContractViolations,
  unsupportedVagueTermQuotes: invalidVagueQuotesTotal,
  rawUnsupportedEvidenceQuotes: invalidQuotes,
  confirmedForbiddenFindings: forbiddenConfirmedCount,
  unverifiedClaimsAfterApplicationGuard: unverifiedAfterGuard,
  averageLatencyMs: latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null,
  p95LatencyMs: percentile(latencies, 0.95),
  records
};

const reportDir = resolve(rootDir, "artifacts");
mkdirSync(reportDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const jsonPath = resolve(reportDir, "reliability-" + stamp + ".json");
const markdownPath = resolve(reportDir, "reliability-" + stamp + ".md");
writeFileSync(jsonPath, JSON.stringify(summary, null, 2) + "\n");

const reportLines = [
  "# BriefReady live reliability evaluation",
  "",
  "- Run: " + summary.runAt,
  "- Model: " + summary.model,
  "- Cases: " + summary.caseCount + " · Repetitions: " + summary.repeatCount + " · Requests: " + summary.totalRequests,
  "- Successful requests: " + summary.successfulRequests + " · Failed requests: " + summary.failedRequests,
  "",
  "## Aggregate metrics",
  "",
  "| Metric | Result |",
  "|---|---:|",
  "| Expected finding match rate | " + (summary.expectedFindingMatchRate * 100).toFixed(1) + "% (" + summary.matchedExpectedFindings + "/" + summary.expectedFindings + ") |",
  "| Expected vague-term match rate | " + (summary.expectedVagueTermMatchRate * 100).toFixed(1) + "% (" + summary.matchedExpectedVagueTerms + "/" + summary.expectedVagueTerms + ") |",
  "| Unsupported requirement quotes | " + summary.unsupportedRequirementQuotes + " |",
  "| Missing items with non-empty evidence quotes | " + summary.missingItemsWithEvidenceQuotes + " |",
  "| Invalid requirement labels (>8 words or >80 chars) | " + summary.invalidRequirementLabels + " |",
  "| Raw requirement contract violations | " + summary.rawRequirementContractViolations + " |",
  "| Unsupported vague-term quotes | " + summary.unsupportedVagueTermQuotes + " |",
  "| Raw unsupported evidence quotes | " + summary.rawUnsupportedEvidenceQuotes + " |",
  "| Forbidden features marked Confirmed | " + summary.confirmedForbiddenFindings + " |",
  "| Unverified non-missing claims after application guard | " + summary.unverifiedClaimsAfterApplicationGuard + " |",
  "| Average latency | " + (summary.averageLatencyMs === null ? "n/a" : summary.averageLatencyMs + " ms") + " |",
  "| P95 latency | " + summary.p95LatencyMs + " ms |",
  "",
  "## Case results",
  "",
  "| Case | Status | Latency | Expected findings | Vague terms | Evidence / label violations | Forbidden confirmations |",
  "|---|---|---:|---:|---:|---:|---:|"
];
for (const item of records) {
  if (item.status === "completed") {
    reportLines.push("| " + item.id + " #" + item.repeat + " | Complete | " + item.latencyMs + " ms | " +
      item.expectedFindings.filter((finding) => finding.matched).length + "/" + item.expectedFindings.length +
      " | " + item.expectedVagueTerms.filter((term) => term.detected).length + "/" + item.expectedVagueTerms.length +
      " | " + (item.invalidRequirementQuotes + item.missingEvidenceQuoteViolations + item.invalidRequirementLabels + item.invalidVagueQuotes) + " | " + item.forbiddenConfirmed.length + " |");
  } else {
    reportLines.push("| " + item.id + " #" + item.repeat + " | Error (" + item.errorType + ") | " +
      item.latencyMs + " ms | — | — | — | — |");
  }
}
const missedFindings = completed.flatMap((record) =>
  record.expectedFindings.filter((finding) => !finding.matched).map((finding) =>
    "- " + record.id + " — " + finding.label + ": expected " + finding.expectedStatus +
    ", observed " + finding.observedStatus + (finding.observedItem ? " (model item: " + finding.observedItem + ")" : "")
  )
);
const missedVagueTerms = completed.flatMap((record) =>
  record.expectedVagueTerms.filter((term) => !term.detected).map((term) =>
    "- " + record.id + " — " + term.term
  )
);
reportLines.push(
  "",
  "## Unmatched expected findings",
  "",
  ...(missedFindings.length ? missedFindings : ["None."]),
  "",
  "## Expected vague terms not detected",
  "",
  ...(missedVagueTerms.length ? missedVagueTerms : ["None."]),
  "",
  "## Interpretation",
  "",
  "- This report measures model output against curated expected findings; it does not replace human review.",
  "- Raw unsupported quotes should be downgraded by BriefReady's deterministic server-side evidence guard.",
  "- Missing requirements must have empty evidenceQuote values; non-empty raw quotes are counted as contract violations even when the quote text exists in the source.",
  "- Requirement labels must remain concise titles; instruction-like or sentence-length labels are counted as contract violations.",
  "- A 100% post-guard evidence result is a code-path safety check, not proof that model classifications are semantically correct.",
  "- Review every unmatched expected finding and every forbidden confirmation before using this report as submission evidence.",
  "- The test requests are synthetic. Do not add confidential client data to the evaluation dataset."
);
writeFileSync(markdownPath, reportLines.join("\n") + "\n");

console.log("\nEvaluation complete.");
console.log("JSON report: " + jsonPath);
console.log("Markdown report: " + markdownPath);
console.log("Expected finding match rate: " + (summary.expectedFindingMatchRate * 100).toFixed(1) + "%");
console.log("Forbidden Confirmed findings: " + forbiddenConfirmedCount);
console.log("Unsupported quotes before guard: " + invalidQuotes);

if (
  completed.length !== records.length ||
  forbiddenConfirmedCount > 0 ||
  unverifiedAfterGuard > 0 ||
  rawRequirementContractViolations > 0 ||
  invalidVagueQuotesTotal > 0
) {
  process.exitCode = 1;
}
