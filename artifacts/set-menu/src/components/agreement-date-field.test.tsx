// @vitest-environment jsdom
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { isMatch } from "date-fns";
const fixture = vi.hoisted(() => ({ language: "ar" }));
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ language: fixture.language, direction: fixture.language === "ar" ? "rtl" : "ltr" }),
}));
import { AgreementDateField } from "./agreement-date-field";

function render(value: string, withTime = false) {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<AgreementDateField value={value} withTime={withTime} onChange={() => {}} />);
  return host;
}
describe("Agreement date formatting", () => {
  it.each(["ar", "en"])("uses Western ISO dates rather than browser-localized segments in %s", language => {
    fixture.language = language;
    const host = render("2026-12-01");
    const input = host.querySelector<HTMLInputElement>("#input-agreement-start-date")!;
    expect(input.type).toBe("text");
    expect(input.value).toBe("2026-12-01");
    expect(input.lang).toBe("en");
    expect(input.dir).toBe("ltr");
    expect(host.textContent).not.toMatch(/[٠-٩۰-۹]/);
  });
  it.each(["ar", "en"])("separates signing date from 24-hour time without modifying the supplied value in %s", language => {
    fixture.language = language;
    const host = render("2026-12-01T13:05", true);
    expect(host.querySelector<HTMLInputElement>("#input-agreement-signing-date")!.value).toBe("2026-12-01");
    const time = host.querySelector<HTMLInputElement>('[data-testid="input-agreement-signing-time"]')!;
    expect(time.value).toBe("13:05");
    expect(time.dir).toBe("ltr");
    expect(time.type).toBe("text");
    expect(time.className).toContain("shrink-0");
    expect(host.querySelector('[dir="ltr"]')!.className).toContain("flex-wrap");
  });
  it("shows unambiguous empty placeholders with no localized date glyphs", () => {
    const host = render("", true);
    expect(host.querySelector('input[placeholder="YYYY-MM-DD"]')).not.toBeNull();
    expect(host.querySelector<HTMLInputElement>('input[placeholder="HH:mm"]')!.disabled).toBe(true);
    expect(host.querySelector('input[type="date"],input[type="datetime-local"]')).toBeNull();
  });
  it("rejects incomplete or impossible drafts before timestamp serialization", () => {
    expect(isMatch("2026-02-30", "yyyy-MM-dd")).toBe(false);
    expect(isMatch("2026-12", "yyyy-MM-dd")).toBe(false);
    expect(isMatch("2026-12-01T25:00", "yyyy-MM-dd'T'HH:mm")).toBe(false);
    expect(isMatch("2026-12-01T13:05", "yyyy-MM-dd'T'HH:mm")).toBe(true);
  });
});
