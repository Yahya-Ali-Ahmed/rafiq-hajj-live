import type { ApiRequest } from "./_types";

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

const ipBuckets = new Map<string, number[]>();

export function resetRateLimitStore(): void {
  ipBuckets.clear();
}

export function getClientIp(req: ApiRequest): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim();
  }
  if (Array.isArray(fwd) && fwd.length > 0) {
    return fwd[0].trim();
  }
  const realIp = req.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) {
    return realIp.trim();
  }
  return "127.0.0.1";
}

export function checkRateLimit(
  ip: string,
  maxRequests = 20,
  windowMs = 60_000,
  nowMs = Date.now()
): RateLimitDecision {
  const cutoff = nowMs - windowMs;
  const existing = (ipBuckets.get(ip) ?? []).filter((ts) => ts > cutoff);

  if (existing.length >= maxRequests) {
    const oldest = existing[0] ?? nowMs;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    ipBuckets.set(ip, existing);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  existing.push(nowMs);
  ipBuckets.set(ip, existing);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.length),
    retryAfterSec: 0,
  };
}
