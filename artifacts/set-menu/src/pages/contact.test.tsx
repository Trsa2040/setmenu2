import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ language: "ar", pending: false }));
vi.mock("@workspace/api-client-react", () => ({
  useCreateVisitorReport: () => ({ isPending: state.pending, mutateAsync: vi.fn() }),
}));
vi.mock("@/components/visitor-auth", () => ({
  useVisitorAuth: () => ({ isVerified: false, requireVerification: vi.fn() }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/image-upload", () => ({
  ImageUploadButton: () => <button type="button">Upload</button>,
}));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ direction: state.language === "ar" ? "rtl" : "ltr" }),
}));
import Contact from "./contact";

describe.each(["ar", "en"])("immediate Contact rendering in %s", (language) => {
  it.each([false, true])("shows banner, all report choices and form without a page loading veil (sending=%s)", (pending) => {
    state.language = language;
    state.pending = pending;
    const html = renderToStaticMarkup(<Contact />);
    expect(html).toContain(`dir="${language === "ar" ? "rtl" : "ltr"}"`);
    expect(html).toContain('data-testid="contact-page"');
    expect(html).toContain("text-gray-900 opacity-100");
    const banner = html.match(/<section[^>]*data-testid="contact-banner"[^>]*>/)?.[0] ?? "";
    expect(banner).toContain("bg-primary");
    expect(banner).toContain("text-gray-950");
    expect(banner).not.toMatch(/gradient|blur|opacity-/);
    for (const type of ["content_violation", "complaint", "suggestion"]) {
      const card = html.match(new RegExp(`<button[^>]*data-testid="button-contact-${type}"[^>]*>`))?.[0] ?? "";
      expect(card).toContain("bg-white");
      expect(card).toContain("text-gray-900");
      expect(card).toContain("transition-colors");
      expect(card).not.toMatch(/opacity-|animate-|blur|disabled/);
    }
    const form = html.match(/<form[^>]*data-testid="contact-form"[^>]*>/)?.[0] ?? "";
    expect(form).toContain("bg-white");
    expect(form).not.toMatch(/opacity-|animate-|blur|hidden/);
    expect(html).toContain("<input");
    expect(html).toContain("<textarea");
    expect(html).not.toMatch(/backdrop-|role="dialog"|animate-in|fade-in|onScroll/);
  });
});
