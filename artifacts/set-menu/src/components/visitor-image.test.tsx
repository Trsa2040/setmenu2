// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ language: "ar" }));
vi.mock("@/lib/i18n", () => ({ useLanguage: () => ({ language: state.language }) }));
import { VisitorImage } from "./visitor-image";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});
const overlay = <div data-testid="photo-scrim">Gradient</div>;
const image = () => host.querySelector("img")!;

describe("visitor image readiness", () => {
  it.each(["ar", "en"])("shows an explicit loading state, never a scrim over an empty photo in %s", async (language) => {
    state.language = language;
    await act(async () => root.render(<VisitorImage src="/photo.webp" alt="Package" className="object-cover" overlay={overlay} />));
    expect(host.querySelector("[data-visitor-image-state]")?.getAttribute("data-visitor-image-state")).toBe("loading");
    expect(host.querySelector('[role="status"]')?.getAttribute("aria-label")).toBe(language === "ar" ? "جارٍ تحميل الصورة" : "Loading image");
    expect(host.querySelector('[data-testid="photo-scrim"]')).toBeNull();
    expect(image().className).toContain("object-cover");
    expect(image().className).not.toMatch(/opacity-|animate-|transition/);
    await act(async () => image().dispatchEvent(new Event("load")));
    expect(host.querySelector("[data-visitor-image-state]")?.getAttribute("data-visitor-image-state")).toBe("ready");
    expect(host.querySelector('[data-testid="photo-scrim"]')).not.toBeNull();
    expect(host.querySelector('[role="status"]')).toBeNull();
  });
  it("shows a clear error instead of an endless gray/faded photo", async () => {
    state.language = "ar";
    await act(async () => root.render(<VisitorImage src="/failed.webp" alt="Package" overlay={overlay} />));
    await act(async () => image().dispatchEvent(new Event("error")));
    expect(host.querySelector("[data-visitor-image-state]")?.getAttribute("data-visitor-image-state")).toBe("error");
    expect(host.textContent).toContain("تعذر تحميل الصورة");
    expect(host.querySelector('[data-testid="photo-scrim"]')).toBeNull();
  });
  it("resets readiness when a reused card changes its image source", async () => {
    await act(async () => root.render(<VisitorImage src="/one.webp" alt="One" overlay={overlay} />));
    await act(async () => image().dispatchEvent(new Event("load")));
    expect(host.querySelector('[data-testid="photo-scrim"]')).not.toBeNull();
    await act(async () => root.render(<VisitorImage src="/two.webp" alt="Two" overlay={overlay} />));
    expect(image().getAttribute("src")).toBe("/two.webp");
    expect(host.querySelector('[data-testid="photo-scrim"]')).toBeNull();
    expect(host.querySelector("[data-visitor-image-state]")?.getAttribute("data-visitor-image-state")).toBe("loading");
  });
  it("recognizes already cached images without needing scroll or another load event", async () => {
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(1200);
    await act(async () => root.render(<VisitorImage src="/cached.webp" alt="Cached" overlay={overlay} />));
    expect(host.querySelector("[data-visitor-image-state]")?.getAttribute("data-visitor-image-state")).toBe("ready");
    expect(host.querySelector('[data-testid="photo-scrim"]')).not.toBeNull();
    expect(host.querySelector('[role="status"]')).toBeNull();
  });
  it("keeps small logo placeholders compact with accessible status", async () => {
    await act(async () => root.render(<VisitorImage src="/logo.webp" alt="Venue" compact />));
    const status = host.querySelector('[role="status"]')!;
    expect(status.getAttribute("aria-label")).toBeTruthy();
    expect(status.querySelector("svg")).not.toBeNull();
    expect(status.querySelector("span")).toBeNull();
    expect(status.className).toContain("bg-gray-100");
  });
});
