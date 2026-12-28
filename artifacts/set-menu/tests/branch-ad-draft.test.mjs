import assert from "node:assert/strict";
import { test } from "vitest";
import { adDraft, adTextPatch, mergeAdDraft } from "../src/lib/branch-ad-draft.ts";

test("a refresh preserves edited fields and refreshes untouched fields independently", () => {
  const previous = adDraft({ title: "Original", description: "Old description" });
  const current = { ...previous, title: " Draft ", titleEn: " English draft " };
  const incoming = adDraft({ title: "Server title", description: "Latest description" });
  const merged = mergeAdDraft(current, previous, incoming);
  assert.equal(merged.title, " Draft ");
  assert.equal(merged.titleEn, " English draft ");
  assert.equal(merged.description, "Latest description");
  assert.deepEqual(adTextPatch(merged, incoming), { title: "Draft", titleEn: "English draft" });
});

test("successive refreshes keep drafts and carry later untouched values forward", () => {
  const first = adDraft({ title: "Original", description: "First" });
  const second = adDraft({ title: "Original", description: "Second" });
  const third = adDraft({ title: "Original", description: "Third" });
  const draft = { ...first, titleEn: "Draft" };
  assert.deepEqual(mergeAdDraft(mergeAdDraft(draft, first, second), second, third),
    { ...third, titleEn: "Draft" });
});

test("clearing optional text remains an explicit null in the patch", () => {
  const server = adDraft({ title: "Title", titleEn: "English", description: "Description" });
  assert.deepEqual(adTextPatch({ ...server, titleEn: "", description: " " }, server),
    { titleEn: null, description: null });
});

test("whitespace-only edits do not create an empty or redundant save", () => {
  const server = adDraft({ title: "Title", description: null });
  assert.deepEqual(adTextPatch({ ...server, title: " Title ", description: " " }, server), {});
  const latest = { ...server, title: "Latest title" };
  assert.deepEqual(mergeAdDraft({ ...server, title: " Title " }, server, latest), latest);
});
