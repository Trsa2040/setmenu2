import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { dictionary, translateLabel } from "./locale-dictionary";
import { trackEvent } from "./analytics";
import { cn } from "@/lib/utils";
import { westernDisplayText, normalizeDigits, numericInputValue } from "./locale-format";

export type AppLanguage = "ar" | "en";

type LanguageContextValue = {
  language: AppLanguage;
  direction: "rtl" | "ltr";
  setLanguage: (language: AppLanguage) => void;
  toggleLanguage: () => void;
  t: (arabicText: string) => string;
};

const LANGUAGE_STORAGE_KEY = "set-menu-language";
const manualTranslations: Record<string, string> = {
  "فتح التطبيق": "Open app",
  "لوحة المنشأة": "Establishment dashboard",
  "الإدارة الكبرى": "Central Administration",
  "إدارة المنشأة": "Establishment management",
  "الصفحة الرئيسية": "Home page",
  "روابط الإدارة": "Administration links",
  "المطبخ": "Cuisine",
  "المطبخ:": "Cuisine:",
  "الكفيه": "Cafe",
  "الكفيه:": "Cafe:",
  "المنشأة:": "Venue:",
  "تصفية الكفيهات": "Filter cafes",
  "الكفيهات": "Cafes",
  "ليس لديك حساب؟": "Don't have an account?",
  "سجّل منشأتك": "Register your establishment",
  "← العودة للتطبيق": "← Back to app",
};
const translationMap = new Map(
  [
    ...dictionary.entries(),
    ...Object.entries(manualTranslations),
  ],
);

const LanguageContext = createContext<LanguageContextValue | null>(null);

function translateValue(value: string) {
  value = westernDisplayText(value, "en");
  const trimmed = value.trim();
  if (!trimmed) return value;
  const translated = translationMap.get(trimmed);
  if (!translated) {
    // React often emits counts separately, but template literals emit one text
    // node. Translate their static segments without changing numeric values.
    return value.split(/([0-9]+(?:[.,][0-9]+)*|[—–:()[\]،,؛|#$])/).map((part) => {
      const text = part.trim();
      const result = translationMap.get(text);
      return result ? part.replace(text, result) : part;
    }).join("");
  }
  const start = value.match(/^\s*/)?.[0] ?? "";
  const end = value.match(/\s*$/)?.[0] ?? "";
  return `${start}${translated}${end}`;
}

/** Opt-out: branch-authored/user text marked with data-no-translate or translate="no" is never rewritten. */
const NO_TRANSLATE_SELECTOR = '[data-no-translate], [translate="no"]';

function shouldSkipNode(node: Text) {
  const parent = node.parentElement;
  if (!parent) return true;
  return !!parent.closest('script, style, code, pre, textarea, input, [contenteditable="true"]');
}

function translateTree(root: Node, language: AppLanguage) {
  const textNodes: Text[] = [];
  if (root.nodeType === Node.TEXT_NODE) {
    textNodes.push(root as Text);
  } else {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) textNodes.push(walker.currentNode as Text);
  }

  for (const node of textNodes) {
    if (shouldSkipNode(node)) continue;
    const authored = node.parentElement?.closest(NO_TRANSLATE_SELECTOR);
    if (language === "en" && !authored) {
      const translated = translateValue(node.nodeValue ?? "");
      if (translated !== node.nodeValue) node.nodeValue = translated;
    } else {
      const normalized = normalizeDigits(node.nodeValue ?? "");
      if (node.nodeValue !== normalized) node.nodeValue = normalized;
    }
  }

  const elements: Element[] = [];
  if (root instanceof Element) elements.push(root);
  if (root instanceof Element || root instanceof Document || root instanceof DocumentFragment) {
    elements.push(...Array.from(root.querySelectorAll("[placeholder], [title], [aria-label], [dir], input")));
  }

  for (const element of elements) {
    if (language === "en" && element.getAttribute("dir") === "rtl" &&
        !element.matches("input, textarea") && !element.closest(NO_TRANSLATE_SELECTOR)) {
      element.setAttribute("dir", "ltr");
    }
    if (element instanceof HTMLInputElement &&
        (["number", "tel", "date", "time", "datetime-local"].includes(element.type) || ["numeric", "decimal"].includes(element.inputMode))) {
      element.lang = "en";
      element.dir = "ltr";
    }
    if (element.closest(NO_TRANSLATE_SELECTOR)) continue;
    for (const attribute of ["placeholder", "title", "aria-label"] as const) {
      const value = element.getAttribute(attribute);
      if (!value) continue;
      const originalAttribute = `data-i18n-${attribute}`;
      if (language === "en") {
        if (!element.hasAttribute(originalAttribute)) {
          element.setAttribute(originalAttribute, value);
        }
        const translated = translateValue(value);
        if (translated !== value) element.setAttribute(attribute, translated);
      } else {
        const original = element.getAttribute(originalAttribute);
        if (original !== null) {
          element.setAttribute(attribute, original);
          element.removeAttribute(originalAttribute);
        }
      }
    }
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    const requested = new URLSearchParams(window.location.search).get("lang");
    if (requested === "ar" || requested === "en") return requested;
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return saved === "en" ? "en" : "ar";
  });

  const setLanguage = useCallback((nextLanguage: AppLanguage) => {
    trackEvent("language_switched", { language: nextLanguage });
    localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
    const url = new URL(window.location.href);
    if (url.searchParams.has("lang")) {
      url.searchParams.set("lang", nextLanguage);
      window.history.replaceState(null, "", url);
    }
    setLanguageState(nextLanguage);
    window.location.reload();
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage(language === "ar" ? "en" : "ar");
  }, [language, setLanguage]);

  const t = useCallback(
    (text: string) => {
      const translated = translateLabel(text, language);
      const result = translated === text && language === "en"
        ? translationMap.get(text.trim()) ?? text
        : translated;
      return westernDisplayText(result, language);
    },
    [language],
  );

  useEffect(() => {
    const direction = language === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = language;
    document.documentElement.dir = direction;
    document.documentElement.dataset.language = language;
    translateTree(document.body, language);
    // Normalize typed/pasted phone and numeric values before React handlers
    // validate them. Passwords, free text and identifiers remain untouched.
    const normalizeNumericInput = (event: Event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || input.type === "password") return;
      if (!["number", "tel"].includes(input.type) && !["numeric", "decimal"].includes(input.inputMode)) return;
      const normalized = numericInputValue(input.value);
      if (input.value !== normalized) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, normalized);
      }
    };
    document.addEventListener("input", normalizeNumericInput, true);

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "characterData" || mutation.type === "attributes") {
          translateTree(mutation.target, language);
        } else {
          mutation.addedNodes.forEach((node) => translateTree(node, language));
        }
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "title", "aria-label"] });
    return () => {
      observer.disconnect();
      document.removeEventListener("input", normalizeNumericInput, true);
    };
  }, [language]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      direction: language === "ar" ? "rtl" : "ltr",
      setLanguage,
      toggleLanguage,
      t,
    }),
    [language, setLanguage, toggleLanguage, t],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used inside LanguageProvider");
  return context;
}

export function LanguageToggle({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const { language, toggleLanguage } = useLanguage();
  const label = language === "ar" ? "EN" : "عربي";
  const accessibleLabel =
    language === "ar" ? "Switch language to English" : "تغيير اللغة إلى العربية";

  return (
    <button
      type="button"
      onClick={toggleLanguage}
      data-no-translate
      aria-label={accessibleLabel}
      className={cn(
        "inline-flex items-center justify-center gap-1 rounded-lg border-0 bg-transparent font-black text-zinc-900 shadow-none transition hover:text-primary",
        compact ? "h-8 px-1.5 text-sm shrink-0" : "h-9 px-2.5 text-sm shrink-0",
        className,
      )}
    >
      {label}
    </button>
  );
}