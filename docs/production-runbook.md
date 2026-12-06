# Production runbook

## 1. Deploy the application

1. Link `darshan-stack/briefready` to the Vercel project `briefready`.
2. Use Node 22.13 or newer.
3. Set the production environment variables listed in `.env.example`.
4. Set `NEXT_PUBLIC_SITE_URL` to the canonical HTTPS hostname.
5. Deploy a preview first. Exercise the primary flow with a synthetic client request before promoting to production.

## 2. Required provider configuration

- BazaarLink API key in the server-side `BAZAARLINK_API_KEY` environment variable.
- Base URL defaults to `https://api.bazaarlink.ai/v1`.
- Model defaults to `qwen/qwen3.7-flash:free`.
- The API route uses OpenAI-compatible Chat Completions with Zod-derived JSON Schema structured output. BazaarLink's `X-BazaarLink-Sync-Wait` header is set to 45 seconds to allow time for non-streaming generation errors to return as HTTP errors.
- Upstash Redis REST URL and token for shared rate limiting. Production analysis intentionally returns HTTP 503 when rate limiting is missing or unavailable.
- Keep all provider credentials in hosting secrets. Never commit `.env.local` or expose private keys through `NEXT_PUBLIC_` variables.

## 3. Optional saved history

Create a dedicated Supabase project for BriefReady. Do not reuse an unrelated production database. Apply the migration in `supabase/migrations/`, configure Auth email confirmation and allowed redirect URLs, then set the public project URL and publishable key. Do not configure a service-role key in this application.

Before enabling saved history, verify with two test accounts that one cannot list or delete the other's records. Confirm row-level security is enabled and the only access policies bind `user_id` to `auth.uid()`.

## 4. Release checks

- GitHub Actions: lint, typecheck, unit tests and production build all pass.
- Desktop and mobile: verify layout, keyboard focus, reduced-motion behavior, long source requests, 0-result extraction and provider/API errors.
- Analysis: every confirmed/unclear evidence quote exists verbatim in the original text (whitespace-normalized only); unverified evidence is downgraded.
- Privacy: confirm no raw client request is written to server logs or application storage unless the user explicitly saves the brief.
- Security: check headers, rate limiting, secrets, same-origin checks, and Supabase RLS.
- Operations: verify provider billing, quotas, error alerts and backup/retention settings.

## 5. Known release gates

The source code alone is not a live production release. A real release still requires service credentials, a dedicated Supabase project if saved history is enabled, a configured hosting domain, a successful CI run, and a deployed smoke test. The application does not automatically email client questions or create chat/project-management integrations.
