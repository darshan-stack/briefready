# BriefReady

**Turn vague client messages into clear, evidence-backed project briefs.**

BriefReady helps freelancers, developers, designers and small teams clarify a project before work begins. Paste a client request; BriefReady extracts requirements, checks every quoted item against the original wording, separates **Confirmed**, **Unclear** and **Missing** information, then creates an editable brief, deliverables checklist and prioritised client questions.

## Product principles

- **Evidence before confidence.** A requirement is only confirmed when its supporting quote is present in the original request.
- **No invented scope.** Unresolved fields stay labelled as items to confirm.
- **Human control.** Users review, edit and copy the result before sharing it.
- **Client-ready communication.** AI can turn unresolved items into editable email or WhatsApp drafts; it never sends messages.
- **Privacy by default.** Analysis requests are not stored by the application. Saved history is optional and requires sign-in.
- **One focused workflow.** No email, chat or project-management integrations are needed for the core product.

## Stack

- Next.js App Router, React and TypeScript
- BazaarLink OpenAI-compatible Chat Completions API
- Qwen 3.7 Flash Free model by default
- Shared strict JSON Schema Structured Outputs with Zod runtime validation
- Deterministic server-side quote verification
- Supabase Auth + Postgres for optional saved briefs
- Postgres Row Level Security for per-user data isolation
- Upstash Redis rate limiting for production API protection
- Vitest for unit tests; GitHub Actions for CI

## Local development

1. Use Node.js 22.13 or newer.
2. Install dependencies: npm install.
3. Copy .env.example to .env.local.
4. Set BAZAARLINK_API_KEY, and the BazaarLink base URL/model if you want to override the defaults. Set both Upstash REST credentials for production-like rate limiting. Supabase settings are optional for local analysis.
5. Run npm run dev and open http://localhost:3000.

The analysis endpoint intentionally returns a clear configuration error when the BazaarLink key is missing. In production, it also fails closed when Upstash rate limiting is not configured.

## BazaarLink provider configuration

The server uses the OpenAI Node SDK against https://api.bazaarlink.ai/v1 and calls POST /chat/completions. The default model is qwen/qwen3.7-flash:free. Production and live evaluation share the strict system prompt and JSON Schema in `src/lib/analysis-contract.json`; production then validates the response with the Zod extraction schema and deterministic evidence guard. You can override the base URL or model through server environment variables without changing code.

Keep BAZAARLINK_API_KEY in hosting secrets only. Do not commit it to Git, expose it in browser code, or use a NEXT_PUBLIC_ variable.

## Supabase setup (optional saved history)

Use a **dedicated BriefReady Supabase project**. Do not apply the migration to an unrelated database.

1. Create a Supabase project and copy its Project URL and publishable key into the environment variables.
2. Apply supabase/migrations/20261206000000_create_briefs.sql using the Supabase SQL editor or CLI.
3. Enable Email/Password sign-in in Supabase Auth and configure the site URL plus /auth/callback as an allowed redirect.
4. Keep the service-role key out of the application. The app uses only the publishable key and the signed-in user's session.
5. Verify RLS with two test accounts before enabling saved history.

The migration grants table access only to authenticated, enables RLS and scopes every policy to auth.uid(). Users can only read, insert or delete their own brief records.

## Required production environment

| Variable | Required | Purpose |
| --- | --- | --- |
| BAZAARLINK_API_KEY | Yes | Server-side BazaarLink authentication |
| BAZAARLINK_BASE_URL | Recommended | Defaults to https://api.bazaarlink.ai/v1 |
| BAZAARLINK_MODEL | Recommended | Defaults to qwen/qwen3.7-flash:free |
| UPSTASH_REDIS_REST_URL or KV_REST_API_URL | Yes | Shared rate-limit storage |
| UPSTASH_REDIS_REST_TOKEN or KV_REST_API_TOKEN | Yes | Shared rate-limit authentication |
| NEXT_PUBLIC_SUPABASE_URL | Optional | Enable accounts and saved history |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Optional | Browser-safe Supabase key |
| NEXT_PUBLIC_SITE_URL | Recommended | Canonical URL and auth redirects |

Never prefix BazaarLink or Upstash credentials with NEXT_PUBLIC_.

## Quality checks

Run the local quality checks:

    npm run lint
    npm run typecheck
    npm test
    npm run build

The CI workflow runs these checks on pushes and pull requests. The reliability suite includes 20 labelled synthetic requests and tests quote grounding and confirmed-only brief generation.

For an opt-in live model benchmark, set the BazaarLink environment variables locally and run:

    npm run evaluate:live
    npm run evaluate:live -- --repeat=3

The evaluator writes timestamped JSON and Markdown reports to artifacts/. A full three-repeat run sends 60 requests, so begin with a single run and review quota and provider terms. See docs/reliability-testing.md, docs/user-testing-sheet.md and docs/reliability-report-template.md.

A production release still requires a real live-analysis smoke test, user feedback, Supabase RLS verification if saved history is enabled, and a review of the deployed UI at mobile and desktop widths.

## Impeccable design reference

The visual system follows the requested editorial direction and Impeccable skill guidance for Operate surfaces: restrained semantic color, clear task hierarchy, complete interaction states, keyboard access and responsive composition. See https://github.com/pbakaus/impeccable and DESIGN.md.

## Security and privacy notes

- API keys are server-side only.
- Analysis requests are sent to BazaarLink; provider processing and retention terms still apply.
- The app does not persist source requests unless a signed-in user explicitly saves the brief.
- Rate limiting uses a hashed client identifier and a shared Upstash store.
- Database ownership is enforced by RLS, not by trusting a client-supplied user ID.
- Configure provider keys in Vercel/hosting secrets, not in Git.

## Current limitations

- User authentication and saved history require a separately configured Supabase project.
- Email verification and password reset delivery depend on Supabase Auth email configuration.
- The app does not send client questions or reply drafts automatically; users review, edit, copy and send them through their existing channel.
- Live model scores must be interpreted with human review; expected finding annotations are a curated benchmark rather than proof of general accuracy.
