# BriefReady reliability testing

This plan defines repeatable quality checks for the BriefReady MVP against the original problem statement. It separates deterministic application guarantees from model-quality measurements and human usability evidence.

## 1. Test layers

| Layer | Purpose | Command / evidence |
|---|---|---|
| Unit tests | Quote verification, brief generation and synthetic dataset invariants | npm test |
| Static checks | Type errors and lint issues | npm run typecheck; npm run lint |
| Production build | Detect deployment/build regressions | npm run build |
| Live model evaluation | Run 20 curated requests against the configured BazaarLink model | npm run evaluate:live |
| Repeatability | Run the same 20 requests multiple times and compare result variance | npm run evaluate:live -- --repeat=3 |
| Browser/API acceptance | Verify actual deployed user journey and error states | Manual checklist below |
| User testing | Verify target users understand and can use the output | docs/user-testing-sheet.md |

The 20-case dataset is in test-data/reliability-cases.json. It includes clear requests, vague requests, missing information, conflicting dates, negative constraints, responsibility assignments, numeric acceptance criteria, typos, long requests, privacy requirements, localisation, integrations and multi-step workflows. Explicitly stated exclusions (for example, no SMS reminders) are treated as confirmed constraints, not as included capabilities.

## 2. Run automated checks

    npm install
    npm run lint
    npm run typecheck
    npm test
    npm run build

These are the checks wired into the GitHub Actions pipeline.

## 3. Run live AI evaluation

Use synthetic fixtures only. Production and the live evaluator load the same system prompt and strict JSON Schema from `src/lib/analysis-contract.json`. The application additionally validates the returned object with `ExtractionSchema` and applies the deterministic evidence guard. The evaluator sends each fixture directly to BazaarLink, records model-output metadata and scoring results, and writes timestamped JSON and Markdown reports under artifacts/. It does not store API credentials or print the key.

Linux / macOS:

    export BAZAARLINK_API_KEY='your-rotated-server-side-key'
    export BAZAARLINK_BASE_URL='https://api.bazaarlink.ai/v1'
    export BAZAARLINK_MODEL='qwen/qwen3.7-flash:free'
    npm run evaluate:live

Run one test case while debugging:

    npm run evaluate:live -- --case=BR-02

Run three repetitions to inspect consistency:

    npm run evaluate:live -- --repeat=3

The repeat option is capped at five. A full 20-case run with three repetitions makes 60 provider calls and may consume quota or incur charges. Start with one full run; repeat only after inspecting the first report.

Do not paste API keys into source files, GitHub issues, chat messages, or shell commands that are recorded in shared terminal logs. Prefer a local environment variable or a secrets manager.

## 4. What the live evaluator measures

- Evidence-backed expected finding coverage: share of curated findings whose expected status is present with either a concise matching item label or the exact curated source phrase inside a model evidence quote. The report also records label-only and expected-quote matches separately. Missing expectations have no source quote and therefore require a label match.
- A quote match measures source-span coverage, not full semantic correctness. Review the item label, category, status and meaning for every result, including quote-based matches. The coverage score is a better diagnostic than label-only matching, but it is not a complete semantic-accuracy score.
- Expected vague-term match rate: share of annotated source terms that appear in the model's `vagueTerms[].term` output. This measures term surfacing separately from evidence-quote validity.
- Unsupported requirement quotes and unsupported vague-term quotes: each is counted separately, with a combined raw unsupported-evidence total for quick review.
- Missing-item evidence violations: a Missing requirement must have an empty evidenceQuote; a non-empty quote is reported even when the quoted text exists in the source.
- Requirement-label validity: production Zod validation and the live evaluator reject labels longer than 80 characters or eight words, preventing instruction-like sentences from reaching users or satisfying a label match.
- Model-output diagnostics: JSON reports retain the extracted requirements, vague terms and client questions for synthetic fixtures so reviewers can inspect why a benchmark finding matched or missed.
- Forbidden Confirmed findings: explicitly disallowed or unrequested capabilities that were incorrectly marked Confirmed, based on each case's negative checks.
- Latency: per-request elapsed time, average and P95.
- Failure rate: requests that time out, fail at the provider or return malformed structured output.
- Post-guard quote validity: the evaluator simulates the same downgrade rule used by the application. This checks that unsupported quotes cannot remain Confirmed after the guard; it does not prove semantic correctness.

Review the report manually. A model can quote a phrase correctly but misunderstand its meaning. Expected findings are curated reference labels and should be reviewed by a human before being treated as benchmark ground truth.

## 5. Proposed release gates

These are internal targets for the MVP, not official hackathon judging thresholds.

| Measure | Proposed gate |
|---|---:|
| Confirmed / Unclear quotes after application verification | 100% source-valid |
| Unsupported claims remaining Confirmed after verification | 0 |
| Missing items carrying source evidence quotes | 0 |
| Invalid / instruction-like requirement labels | 0 |
| Forbidden capabilities marked Confirmed | 0 |
| Curated expected finding match rate | At least 85% initially; inspect every miss |
| Curated expected vague-term match rate | At least 85% initially; inspect every miss |
| Successful provider requests in a full run | 20/20 |
| Unhandled application errors in normal acceptance paths | 0 |
| P95 analysis latency | Record baseline first; target under 30 seconds where provider service allows |

Do not hide a failed case to improve the aggregate score. Record the failure, update the prompt or product logic, and rerun the same fixed dataset. Add a regression case for every bug discovered.

## 6. Deployed browser/API acceptance checklist

Use the production site and synthetic test input.

| ID | Action | Expected result | Evidence |
|---|---|---|---|
| A01 | Open the home page | Page loads over HTTPS | Screenshot / URL |
| A02 | Submit the example request | Analysis result appears | Screen recording |
| A03 | Inspect Confirmed item | Source quote is visible and exact | Case ID + screenshot |
| A04 | Inspect Unclear item | Ambiguous phrase is quoted and explained | Case ID + screenshot |
| A05 | Inspect Missing item | No fabricated source quote; unresolved state shown | Case ID + screenshot |
| A06 | Open editable brief | Confirmed scope excludes Unclear and Missing items | Screenshot |
| A07 | Edit the brief and copy it | Edits are retained in the draft; clipboard receives text | Tester notes |
| A08 | Download the brief | Markdown file downloads and opens | File check |
| A09 | Submit fewer than 12 characters | Validation error; no provider call | Screen recording |
| A10 | Submit overlong input via API | HTTP 413 / clear validation error | Response status |
| A11 | Submit wrong content type | HTTP 415 | Response status |
| A12 | Send cross-origin request | HTTP 403 | Response status |
| A13 | Simulate provider failure in a non-production test environment | Friendly error; no raw secret or source request in logs | Runtime log review |
| A14 | Trigger analysis quota limit with a test account | HTTP 429 and retry guidance | Response headers |
| A15 | Test at mobile width and keyboard-only navigation | No clipped controls; visible focus and logical tab order | Screenshots / checklist |

Do not deliberately stress the production service or repeatedly exhaust a shared rate-limit bucket. Test failure paths in preview or a dedicated QA environment.

## 7. Privacy and security checks

- Use synthetic or anonymised text.
- Confirm API keys remain server-side and are not present in browser bundles or Git.
- Confirm the application does not persist an analysis unless the user explicitly saves it.
- Confirm request text and provider response bodies are not written into server logs.
- Confirm rate limiting is enabled and fails closed in production.
- If saved history is enabled, test two separate accounts and verify neither can read or delete the other's briefs.
- Explain that requests are sent to the configured AI provider and that the provider's processing terms apply.

## 8. User testing

Run five moderated sessions using docs/user-testing-sheet.md: two freelancers, two developers/designers and one project coordinator. Ask each participant to review a prepared synthetic request without coaching. Record task completion, misunderstood labels, incorrect interpretations, question usefulness and improvement ideas.

Do not describe model output as accurate before the participant has reviewed the source evidence. Report the number of participants and feedback; do not claim statistical significance from a five-person usability sample.

## 9. Final report

Use docs/reliability-report-template.md to consolidate automated results, live provider metrics, browser checks, user feedback, known defects and release decision. Keep generated timestamped files in artifacts/ as run evidence; do not commit secrets or personal client content.
