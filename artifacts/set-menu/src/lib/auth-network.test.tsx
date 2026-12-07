// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./auth";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const request = vi.fn<typeof fetch>();
function Probe() {
  const { user, loading, loadError, refetch } = useAuth();
  return <><output>{JSON.stringify({ id: user?.id, loading, loadError })}</output><button onClick={() => void refetch()}>Refresh</button></>;
}
const status = () => JSON.parse(host.querySelector("output")!.textContent!) as { id?: number; loading: boolean; loadError: boolean };
beforeEach(() => {
  vi.stubGlobal("fetch", request);
  request.mockReset();
  localStorage.clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
it("preserves a known session on network/server failures but clears it on 401", async () => {
  request.mockResolvedValueOnce(new Response(JSON.stringify({ id: 1, name: "Fixture", branches: [{ id: 2 }] })));
  await act(async () => root.render(<AuthProvider><Probe /></AuthProvider>));
  expect(status().id).toBe(1);
  localStorage.setItem("setmenu_active_branch_id", "2");
  request.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await act(async () => host.querySelector("button")!.click());
  expect(status()).toMatchObject({ id: 1, loadError: true, loading: false });
  expect(localStorage.getItem("setmenu_active_branch_id")).toBe("2");
  request.mockResolvedValueOnce(new Response("Unavailable", { status: 503 }));
  await act(async () => host.querySelector("button")!.click());
  expect(status().id).toBe(1);
  request.mockResolvedValueOnce(new Response("Unauthorized", { status: 401 }));
  await act(async () => host.querySelector("button")!.click());
  expect(status().id).toBeUndefined();
  expect(status().loadError).toBe(false);
  expect(localStorage.getItem("setmenu_active_branch_id")).toBeNull();
});
it("makes initial offline verification retryable instead of treating it as an expired session", async () => {
  request.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await act(async () => root.render(<AuthProvider><Probe /></AuthProvider>));
  expect(status()).toMatchObject({ loading: false, loadError: true });
  request.mockResolvedValueOnce(new Response(JSON.stringify({ id: 1, name: "Fixture", branches: [] })));
  await act(async () => host.querySelector("button")!.click());
  expect(status()).toMatchObject({ id: 1, loadError: false });
});
