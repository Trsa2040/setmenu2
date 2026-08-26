import { createHash } from "crypto";
import { pool } from "@workspace/db";

function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

/**
 * Database-backed fixed-window limiter. The upsert is atomic, so limits remain
 * effective across restarts and multiple API instances.
 */
export async function allowPersistentRequest(
  key: string,
  maxRequests: number,
  windowMs: number,
): Promise<boolean> {
  const keyHash = hashKey(key);
  const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));
  const result = await pool.query<{ request_count: number }>(
    `INSERT INTO set_menu_persistent_rate_limits
       (key_hash, window_started_at, request_count, updated_at)
     VALUES ($1, NOW(), 1, NOW())
     ON CONFLICT (key_hash) DO UPDATE SET
       request_count = CASE
         WHEN set_menu_persistent_rate_limits.window_started_at <= NOW() - ($2 * INTERVAL '1 second')
           THEN 1
         ELSE set_menu_persistent_rate_limits.request_count + 1
       END,
       window_started_at = CASE
         WHEN set_menu_persistent_rate_limits.window_started_at <= NOW() - ($2 * INTERVAL '1 second')
           THEN NOW()
         ELSE set_menu_persistent_rate_limits.window_started_at
       END,
       updated_at = NOW()
     RETURNING request_count`,
    [keyHash, windowSeconds],
  );
  return (result.rows[0]?.request_count ?? maxRequests + 1) <= maxRequests;
}