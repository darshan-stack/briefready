import { createHash } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

let limiter: Ratelimit | null = null;

function getLimiter(): Ratelimit | null {
  // Support both the explicit Upstash names and the names injected by the
  // Vercel Upstash integration. Keep the values server-side only.
  const url =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

  if (!url || !token) return null;
  if (!limiter) {
    limiter = new Ratelimit({
      redis: new Redis({ url, token }),
      limiter: Ratelimit.slidingWindow(10, "1 h"),
      analytics: true,
      prefix: "briefready:analysis"
    });
  }
  return limiter;
}

export async function checkAnalysisRateLimit(identifier: string) {
  const activeLimiter = getLimiter();
  if (!activeLimiter) {
    return {
      allowed: process.env.NODE_ENV !== "production",
      configured: false,
      retryAfter: 0
    };
  }
  const key = createHash("sha256").update(identifier).digest("hex");
  const result = await activeLimiter.limit(key);
  return {
    allowed: result.success,
    configured: true,
    retryAfter: Math.max(0, Math.ceil((result.reset - Date.now()) / 1000))
  };
}
