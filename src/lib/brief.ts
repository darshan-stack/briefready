import type { AnalysisResult } from "./analysis-schema";

const categoryLabels: Record<string, string> = {
  deliverable: "Deliverable", feature: "Feature", constraint: "Constraint", deadline: "Deadline",
  responsibility: "Responsibility", content: "Content", acceptance_criteria: "Acceptance criteria", other: "Requirement"
};

export function buildBriefMarkdown(source: string, analysis: AnalysisResult): string {
  const confirmed = analysis.requirements.filter((item) => item.status === "confirmed");
  const unresolved = analysis.requirements.filter((item) => item.status !== "confirmed");
  const deliverables = confirmed.filter((item) => item.category === "deliverable" || item.category === "feature");
  const lines = [
    "# Project brief — draft",
    "",
    "> Only requirements supported by exact wording in the source are included in the confirmed scope. Unresolved details are not agreement.",
    "",
    "## Confirmed scope",
    ...(confirmed.length ? confirmed.map((item) =>
      `- **${categoryLabels[item.category]}:** ${item.item}\n  - Source: “${item.evidenceQuote}”`
    ) : ["No requirements could be confirmed from the supplied request. Ask the client for more detail before agreeing to scope."]),
    "",
    "## Deliverables checklist",
    ...(deliverables.length ? deliverables.map((item) => `- [ ] ${item.item}`) : ["No deliverables are confirmed yet. Mark them as “To be confirmed” with the client."]),
    "",
    "## To be confirmed",
    ...(unresolved.length ? unresolved.map((item) =>
      `- **${item.item}** — ${item.status === "unclear" ? "Unclear" : "Missing"}: ${item.reason || "Ask the client to confirm this detail."}`
    ) : ["No unresolved requirements were identified in this pass. Review the source before approval."]),
    "",
    "## Client questions",
    ...(analysis.questions.length ? analysis.questions.map((question) =>
      `- **${question.priority.toUpperCase()} · ${question.topic}:** ${question.question}`
    ) : ["No follow-up questions were generated. Review missing fields manually."]),
    "",
    "## Original request",
    source,
    ""
  ];
  return lines.join("\n");
}

export function titleFromRequest(source: string): string {
  const firstSentence = source.trim().split(/[.!?\n]/, 1)[0]?.trim() ?? "";
  return (firstSentence || "Project brief").slice(0, 116);
}
