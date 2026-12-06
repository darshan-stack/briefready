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
          item: { type: "string" },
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
  "You are BriefReady, a careful project-requirements analyst.",
  "Extract only requirements stated or clearly signalled. Never fill gaps with industry conventions or guesses.",
  "Confirmed means explicit and supported by an exact source quote.",
  "Unclear means relevant wording exists but is vague, subjective, incomplete, contradictory or open to interpretation. Quote the relevant source wording.",
  "Missing means an important decision is not settled. Use an empty evidenceQuote.",
  "Every non-missing evidenceQuote must be a verbatim, contiguous excerpt from the source. Preserve exact spelling and wording.",
  "Surface vague terms only when they occur in the source. Do not invent them.",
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
    const observed = requirements.find((item) =>
      aliases.some((alias) => normalise(item.item).includes(alias))
    );
    return {
      label: expected.label,
      expectedStatus: expected.status,
      observedStatus: observed ? observed.status : "not_found",
      matched: Boolean(observed && observed.status === expected.status)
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
      const invalidVagueQuotes = output.vagueTerms.filter((item) =>
        !quoteExists(testCase.sourceRequest, item.evidenceQuote) ||
        !quoteExists(testCase.sourceRequest, item.term)
      ).length;
      const expectedResults = expectationResults(testCase, output.requirements);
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
        validRequirementQuotes: output.requirements.length - invalidRequirementQuotes,
        invalidRequirementQuotes,
        invalidVagueQuotes,
        expectedFindings: expectedResults,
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
const forbiddenConfirmedCount = completed.reduce((sum, item) => sum + item.forbiddenConfirmed.length, 0);
const invalidQuotes = completed.reduce((sum, item) => sum + item.invalidRequirementQuotes + item.invalidVagueQuotes, 0);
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
  "| Raw unsupported evidence quotes | " + summary.rawUnsupportedEvidenceQuotes + " |",
  "| Forbidden features marked Confirmed | " + summary.confirmedForbiddenFindings + " |",
  "| Unverified non-missing claims after application guard | " + summary.unverifiedClaimsAfterApplicationGuard + " |",
  "| Average latency | " + (summary.averageLatencyMs === null ? "n/a" : summary.averageLatencyMs + " ms") + " |",
  "| P95 latency | " + summary.p95LatencyMs + " ms |",
  "",
  "## Case results",
  "",
  "| Case | Status | Latency | Expected findings | Unsupported quotes | Forbidden confirmations |",
  "|---|---|---:|---:|---:|---:|"
];
for (const item of records) {
  if (item.status === "completed") {
    reportLines.push("| " + item.id + " #" + item.repeat + " | Complete | " + item.latencyMs + " ms | " +
      item.expectedFindings.filter((finding) => finding.matched).length + "/" + item.expectedFindings.length +
      " | " + (item.invalidRequirementQuotes + item.invalidVagueQuotes) + " | " + item.forbiddenConfirmed.length + " |");
  } else {
    reportLines.push("| " + item.id + " #" + item.repeat + " | Error (" + item.errorType + ") | " +
      item.latencyMs + " ms | — | — | — |");
  }
}
reportLines.push(
  "",
  "## Interpretation",
  "",
  "- This report measures model output against curated expected findings; it does not replace human review.",
  "- Raw unsupported quotes should be downgraded by BriefReady's deterministic server-side evidence guard.",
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

if (completed.length !== records.length || forbiddenConfirmedCount > 0 || unverifiedAfterGuard > 0) {
  process.exitCode = 1;
}
