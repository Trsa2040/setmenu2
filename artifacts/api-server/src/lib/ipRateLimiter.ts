/**
 * Simple in-memory per-IP rate limiter for general-purpose endpoint protection.
 * Separate from loginRateLimiter which is failure-count based; this one is request-count based.
 */

const PRUNE_INTERVAL_MS = 5 * 60 * 1000;

interface Window {
  count: number;
  windowStart: number;
}

const store = new Map<string, Window>();

setInterval(() => {
  const now = Date.now();
  for (const [key, w] of store.entries()) {
    if (now - w.windowStart > 60 * 60 * 1000) store.delete(key); // prune after 1h idle
  }
}, PRUNE_INTERVAL_MS).unref();

/**
 * Check and increment the request count for a key within a window.
 * Returns true (allowed) or false (rate-limit exceeded).
 */
export function allowRequest(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  let w = store.get(key);
  if (!w || now - w.windowStart > windowMs) {
    w = { count: 0, windowStart: now };
  }
  w.count += 1;
  store.set(key, w);
  return w.count <= maxRequests;
}

/** Build a key for IP-based rate limiting with an endpoint prefix. */
export function ipKey(prefix: string, ip: string): string {
  return `${prefix}:${ip}`;
}
