import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { dictionary, translateLabel } from "./locale-dictionary";
import { numericInputValue, westernDisplayText } from "./locale-format";
import { portalTranslations } from "../locales/portal-translations";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Input } from "../components/ui/input";

describe("Cross-portal localization audit", () => {
  it("covers static Arabic UI copy across every page and component", () => {
    const missing = new Set<string>();
    const sourceRoot = path.resolve(import.meta.dirname, "..");
    for (const directory of ["pages", "components"]) {
      const root = path.join(sourceRoot, directory);
      for (const file of readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith(".tsx"))) {
        const source = ts.createSourceFile(file, readFileSync(path.join(root, file), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
        function visit(node: ts.Node) {
          if (ts.isStringLiteral(node) || ts.isJsxText(node)) {
            const text = node.text.trim().replace(/\s+/g, " ");
            if (/[\u0621-\u064a]/.test(text) && !dictionary.has(text)) missing.add(`${file}: ${text}`);
          }
          ts.forEachChild(node, visit);
        }
        visit(source);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it("has unique supplemental labels and nonempty English translations", () => {
    expect(new Set(portalTranslations.map(([ar]) => ar)).size).toBe(portalTranslations.length);
    for (const [ar, en] of portalTranslations) {
      expect(ar.trim()).not.toBe("");
      expect(en.trim()).not.toBe("");
      expect(en).not.toMatch(/[\u0621-\u064a\u0660-\u0669\u06f0-\u06f9]/);
    }
  });

  it("keeps all new bilingual input labels available in both languages", () => {
    for (const key of ["branch.cityEn", "ads.titleEn", "ads.descriptionEn"]) {
      expect(translateLabel(key, "en")).not.toBe(key);
      expect(translateLabel(key, "ar")).toMatch(/[\u0621-\u064a]/);
    }
  });

  it.each(["ar", "en"] as const)("normalizes prices, ratings, IDs and phone numbers in %s", (language) => {
    expect(westernDisplayText("١٬٢٥٠ | ۴.۵ | +٩٦٦٥١٢٣٤٥٦٧٨ | #١٠٥", language))
      .toBe("1٬250 | 4.5 | +966512345678 | #105");
  });

  it("normalizes decimal input without corrupting numeric meaning", () => {
    expect(numericInputValue("١٬٢٥٠٫٥٠")).toBe("1250.50");
    expect(numericInputValue("-۲۴.۷")).toBe("-24.7");
    expect(numericInputValue("")).toBe("");
    expect(westernDisplayText("29 أكتوبر 2026", "en")).toBe("29 October 2026");
  });

  it("renders numeric inputs in Western digits without altering passwords", () => {
    const numeric = renderToStaticMarkup(createElement(Input, { type: "number", value: "٣٠", onChange: () => {} }));
    expect(numeric).toContain('type="text"');
    expect(numeric).toContain('inputMode="decimal"');
    expect(numeric).toContain('lang="en"');
    expect(numeric).toContain('value="30"');
    const password = renderToStaticMarkup(createElement(Input, { type: "password", value: "كلمة٣٠", onChange: () => {} }));
    expect(password).toContain('value="كلمة٣٠"');
  });
});
