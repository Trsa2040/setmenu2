import { pool } from "@workspace/db";

export async function ensureOwnerProfileReviewsSchema(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS set_menu_owner_profile_reviews (
      id serial PRIMARY KEY,
      owner_id integer NOT NULL REFERENCES set_menu_owner_accounts(id) ON DELETE CASCADE,
      status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
      changes jsonb NOT NULL,
      previous jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      reviewed_at timestamptz,
      reviewed_by integer
    );
    CREATE UNIQUE INDEX IF NOT EXISTS owner_profile_reviews_one_pending
      ON set_menu_owner_profile_reviews(owner_id) WHERE status = 'pending';
    CREATE INDEX IF NOT EXISTS owner_profile_reviews_owner_status
      ON set_menu_owner_profile_reviews(owner_id, status);
  `);
}

export type ProfileReviewRow = {
  id: number; owner_id: number; status: "pending" | "approved" | "rejected";
  changes: Record<string, string | null>; previous: Record<string, string | null>;
  created_at: Date | string;
};

export function formatProfileReview(row: ProfileReviewRow, ownerName: string) {
  return { id: row.id, ownerId: row.owner_id, ownerName, status: row.status,
    changes: row.changes, previous: row.previous, createdAt: new Date(row.created_at).toISOString() };
}

export async function latestProfileReview(ownerId: number, name: string) {
  const { rows } = await pool.query<ProfileReviewRow>(
    "SELECT id, owner_id, status, changes, previous, created_at FROM set_menu_owner_profile_reviews WHERE owner_id=$1 ORDER BY id DESC LIMIT 1",
    [ownerId],
  );
  return rows[0] ? formatProfileReview(rows[0], name) : undefined;
}
