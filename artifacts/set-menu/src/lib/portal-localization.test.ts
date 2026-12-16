import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { dictionary, translateLabel } from "./locale-dictionary";
import { numericInputValue, westernDisplayText } from "./locale-format";
import { portalTranslations } from "../locales/portal-translations";
import { localized } from "./branch-locale";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Input } from "../components/ui/input";

describe("Cross-portal localization audit", () => {
  it("covers static Arabic UI copy across every page and component", () => {
    const missing = new Set<string>();
    const brandExempt = new Set([
      "سيت منيو - Set Menu",
      "باقاتك وقائمتك.. في مكان واحد",
    ]);
    const sourceRoot = path.resolve(import.meta.dirname, "..");
    for (const directory of ["pages", "components"]) {
      const root = path.join(sourceRoot, directory);
      for (const file of readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith(".tsx") && !f.endsWith(".test.tsx"))) {
        const source = ts.createSourceFile(file, readFileSync(path.join(root, file), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
        function hasInlineEnglishPair(node: ts.Node): boolean {
          let cur: ts.Node = node;
          let p = node.parent;
          let depth = 0;
          while (p && depth++ < 7) {
            if (ts.isCallExpression(p)) {
              const name = p.expression.getText(source).split(".").at(-1) ?? "";
              if (["pick", "req", "text", "tx", "tr"].includes(name)) return true;
              break;
            }
            if (ts.isConditionalExpression(p)) {
              const other = p.whenTrue === cur ? p.whenFalse : p.whenFalse === cur ? p.whenTrue : undefined;
              if (other && /\p{Script=Latin}/u.test(other.getText(source)) && !/\p{Script=Arabic}/u.test(other.getText(source))) return true;
            }
            cur = p;
            p = p.parent;
          }
          return false;
        }
        function visit(node: ts.Node) {
          if (ts.isStringLiteral(node) || ts.isJsxText(node)) {
            const text = node.text.trim().replace(/\s+/g, " ");
            if (
              /[\u0621-\u064a]/.test(text) &&
              !text.startsWith("<!doctype html>") &&
              !brandExempt.has(text) &&
              !dictionary.has(text) &&
              !hasInlineEnglishPair(node)
            ) {
              missing.add(`${file}: ${text}`);
            }
          }
          ts.forEachChild(node, visit);
        }
        visit(source);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it("translates all admin overview tabs, KPIs, section headings, and engagement legend accurately", () => {
    expect(translateLabel("الأرشيف والمحذوفات", "en")).toBe("Archive and deleted items");
    expect(translateLabel("الشكاوى والبلاغات", "en")).toBe("Complaints and reports");
    expect(translateLabel("الشكاوى", "en")).toBe("Complaints");
    expect(translateLabel("مؤشرات الفواتير والإيرادات", "en")).toBe("Invoices and revenue metrics");
    expect(translateLabel("مؤشرات المنشآت والملاك", "en")).toBe("Venue and owner metrics");
    expect(translateLabel("مؤشرات التفاعل والقبول", "en")).toBe("Engagement and approval metrics");
    expect(translateLabel("مؤشرات الاشتراكات", "en")).toBe("Subscription metrics");
    expect(translateLabel("إجمالي المطاعم", "en")).toBe("Total restaurants");
    expect(translateLabel("مشاركات", "en")).toBe("Shares");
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

  it("uses authored English ad copy and falls back to the original Arabic copy", () => {
    expect(localized("عنوان الإعلان", "Ad title", "en")).toBe("Ad title");
    expect(localized("عنوان الإعلان", "", "en")).toBe("عنوان الإعلان");
    expect(localized("عنوان الإعلان", "Ad title", "ar")).toBe("عنوان الإعلان");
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
