import { describe, expect, it } from "vitest";
import ar from "../locales/ar.json";
import en from "../locales/en.json";
import { translateLabel } from "./locale-dictionary";

describe("Redesigned admin labels", () => {
  it("has matching Arabic and English translation keys", () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
  });
  it("translates portal menus and filters through the existing dictionary", () => {
    expect(translateLabel("الملف الكامل", "en")).toBe("Full profile");
    expect(translateLabel("أرشفة المنشأة", "en")).toBe("Archive venue");
    expect(translateLabel("الفلاتر", "en")).toBe("Filters");
    expect(translateLabel("التحليلات المتقدمة", "en")).toBe("Advanced analytics");
  });
  it("supports keyed Arabic/English labels without changing authored values", () => {
    expect(translateLabel("admin.totalVenues", "en")).toBe("Total venues");
    expect(translateLabel("admin.totalVenues", "ar")).toBe("إجمالي المنشآت");
    expect(translateLabel("QA venue 123", "en")).toBe("QA venue 123");
  });
});
