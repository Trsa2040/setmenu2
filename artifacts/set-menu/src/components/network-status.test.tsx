// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NetworkStatus } from "./network-status";
import { NETWORK_NOTICE } from "@/lib/network-safety";

const state = vi.hoisted(() => ({ language: "ar" }));
const retryReads = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ refetchQueries: retryReads }) }));
vi.mock("@/lib/i18n", () => ({ useLanguage: () => ({ language: state.language, direction: state.language === "ar" ? "rtl" : "ltr" }) }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
it.each(["ar", "en"])("reports offline and reconnection in %s without clearing uncertain writes", async (language) => {
  state.language = language;
  await act(async () => root.render(<NetworkStatus />));
  expect(host.textContent).toBe("");
  await act(async () => { window.dispatchEvent(new Event("offline")); });
  expect(host.textContent).toContain(language === "ar" ? "أنت غير متصل" : "You are offline");
  await act(async () => { window.dispatchEvent(new Event("online")); });
  expect(host.textContent).toContain(language === "ar" ? "عاد اتصال" : "restored");
  await act(async () => { window.dispatchEvent(new CustomEvent(NETWORK_NOTICE, { detail: "uncertain" })); });
  await act(async () => { window.dispatchEvent(new Event("online")); });
  expect(host.textContent).toContain(language === "ar" ? "لم نتمكن من تأكيد" : "could not confirm");
  expect(host.querySelector("[role=status]")?.getAttribute("dir")).toBe(language === "ar" ? "rtl" : "ltr");
});
