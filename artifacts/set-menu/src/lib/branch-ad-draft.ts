const fields = ["title", "titleEn", "description", "descriptionEn"] as const;
type Field = typeof fields[number];
type AdText = Partial<Record<Field, string | null>>;
export type AdDraft = Record<Field, string>;

export function adDraft(ad: AdText): AdDraft {
  return {
    title: ad.title ?? "", titleEn: ad.titleEn ?? "",
    description: ad.description ?? "", descriptionEn: ad.descriptionEn ?? "",
  };
}

/** Refresh untouched fields while keeping edits made since the last server snapshot. */
export function mergeAdDraft(current: AdDraft, previous: AdDraft, incoming: AdDraft): AdDraft {
  const next = { ...current };
  for (const field of fields) {
    if (current[field].trim() === previous[field].trim()) next[field] = incoming[field];
  }
  return next;
}

/** A text edit must not send unrelated stale fields back to the server. */
export function adTextPatch(current: AdDraft, server: AdText) {
  const patch: { title?: string; titleEn?: string | null; description?: string | null; descriptionEn?: string | null } = {};
  for (const field of fields) {
    const value = current[field].trim();
    if (value === (server[field] ?? "").trim()) continue;
    if (field === "title") patch.title = value;
    else patch[field] = value || null;
  }
  return patch;
}
