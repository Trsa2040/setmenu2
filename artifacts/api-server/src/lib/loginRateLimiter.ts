/**
 * In-memory per-key login rate limiter.
 *
 * Tracks failed login attempts by a composite key (e.g. "ip:email").
 * After `maxFailures` attempts within `windowMs` the caller gets `isLocked = true`
 * and should return HTTP 429.  On a successful login call `reset(key)`.
 *
 * The bucket list is pruned every `pruneIntervalMs` to avoid unbounded growth
 * in long-running processes.
 */

const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const PRUNE_INTERVAL_MS = 5 * 60 * 1000; // prune stale entries every 5 minutes

interface Bucket {
  count: number;
  windowStart: number;
}

const store = new Map<string, Bucket>();

/** Record a failed attempt and return whether the key is now locked. */
export function recordFailure(key: string): { isLocked: boolean; remaining: number } {
  const now = Date.now();
  let bucket = store.get(key);

  if (!bucket || now - bucket.windowStart > WINDOW_MS) {
    bucket = { count: 0, windowStart: now };
  }

  bucket.count += 1;
  store.set(key, bucket);

  const isLocked = bucket.count >= MAX_FAILURES;
  const remaining = Math.max(0, MAX_FAILURES - bucket.count);
  return { isLocked, remaining };
}

/** Check (without recording) whether a key is currently locked. */
export function isLocked(key: string): boolean {
  const bucket = store.get(key);
  if (!bucket) return false;
  if (Date.now() - bucket.windowStart > WINDOW_MS) {
    store.delete(key);
    return false;
  }
  return bucket.count >= MAX_FAILURES;
}

/** Reset the counter for a key after a successful login. */
export function reset(key: string): void {
  store.delete(key);
}

/** Build the composite key used for rate-limiting owner logins. */
export function ownerLoginKey(ip: string, email: string): string {
  return `owner:${ip}:${email.toLowerCase()}`;
}

/** Build the composite key used for rate-limiting admin logins. */
export function adminLoginKey(ip: string, email: string): string {
  return `admin:${ip}:${email.toLowerCase()}`;
}

/**
 * Check (without recording) whether a key has exceeded a custom cap within a custom window.
 * Useful for success-rate caps (e.g. max 3 registrations per hour per IP).
 */
export function isCountExceeded(key: string, maxCount: number, windowMs: number): boolean {
  const bucket = store.get(key);
  if (!bucket) return false;
  if (Date.now() - bucket.windowStart > windowMs) {
    store.delete(key);
    return false;
  }
  return bucket.count >= maxCount;
}

/**
 * Record an event toward a custom-cap bucket (separate from the failure bucket).
 * Returns the new count.
 */
export function recordEvent(key: string, windowMs: number): number {
  const now = Date.now();
  let bucket = store.get(key);
  if (!bucket || now - bucket.windowStart > windowMs) {
    bucket = { count: 0, windowStart: now };
  }
  bucket.count += 1;
  store.set(key, bucket);
  return bucket.count;
}

// Periodic pruning — removes windows that have already expired
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of store.entries()) {
    if (now - bucket.windowStart > WINDOW_MS) {
      store.delete(key);
    }
  }
}, PRUNE_INTERVAL_MS).unref(); // .unref() so this timer doesn't keep the process alive
