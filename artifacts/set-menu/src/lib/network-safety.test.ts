import { afterEach, describe, expect, it, vi } from "vitest";
import { createSafeFetch } from "./network-safety";
import { createQueryClient } from "./query-client";
import { MutationObserver, onlineManager } from "@tanstack/react-query";

afterEach(() => { vi.useRealTimers(); onlineManager.setOnline(true); });
const origin = "https://example.test";
function setup(online = true, timeout = 45_000) {
  const native = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}"));
  const notice = vi.fn();
  const pending = vi.fn();
  return { native, notice, pending, safe: createSafeFetch(native, origin, () => online, notice, pending, timeout) };
}
describe("network safety", () => {
  it.each(["POST", "PATCH", "PUT", "DELETE"])("blocks offline %s before transmission", async (method) => {
    const { safe, native, notice } = setup(false);
    await expect(safe("/api/example", { method })).rejects.toMatchObject({ code: "offline" });
    expect(native).not.toHaveBeenCalled();
    expect(notice).toHaveBeenCalledWith("offline");
  });
  it("does not interfere with third-party requests or static resources", async () => {
    const { safe, native, notice } = setup(false);
    await safe("https://other.test/api/example");
    await safe("/image.webp");
    expect(native).toHaveBeenCalledTimes(2);
    expect(notice).not.toHaveBeenCalled();
  });
  it("reports unknown write results without retrying", async () => {
    const { safe, native, notice, pending } = setup();
    native.mockRejectedValue(new TypeError("Network failed"));
    await expect(safe("/api/menu", { method: "PUT", body: "{}" })).rejects.toMatchObject({ code: "uncertain" });
    expect(native).toHaveBeenCalledTimes(1);
    expect(notice).toHaveBeenCalledWith("uncertain");
    expect(pending.mock.calls).toEqual([[1], [0]]);
  });
  it("distinguishes a read failure from an unconfirmed write", async () => {
    const { safe, native, notice } = setup();
    native.mockRejectedValue(new TypeError("Network failed"));
    await expect(safe("/api/restaurants")).rejects.toMatchObject({ code: "unavailable" });
    expect(notice).toHaveBeenCalledWith("unavailable");
  });
  it.each(["/api/auth/login", "/api/admin/auth/login"])("does not instruct login users to inspect a saved record on %s", async (url) => {
    const { safe, native, notice } = setup();
    native.mockRejectedValue(new TypeError("Network failed"));
    await expect(safe(url, { method: "POST" })).rejects.toMatchObject({ code: "unavailable" });
    expect(notice).toHaveBeenCalledWith("unavailable");
  });
  it("retains ordinary API validation responses", async () => {
    const { safe, native, notice } = setup();
    native.mockResolvedValue(new Response('{"error":"Invalid input"}', { status: 400 }));
    expect((await safe("/api/menu", { method: "PUT" })).status).toBe(400);
    expect(notice).not.toHaveBeenCalled();
  });
  it("warns on server errors for writes", async () => {
    const { safe, native, notice } = setup();
    native.mockResolvedValue(new Response("Failed", { status: 503 }));
    expect((await safe("/api/menu", { method: "PUT" })).status).toBe(503);
    expect(notice).toHaveBeenCalledWith("uncertain");
  });
  it("times out a hanging write and releases pending state", async () => {
    vi.useFakeTimers();
    const { safe, native, pending } = setup(true, 50);
    native.mockImplementation((_input, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    }));
    const result = expect(safe("/api/menu", { method: "PUT" })).rejects.toMatchObject({ code: "uncertain" });
    await vi.advanceTimersByTimeAsync(51);
    await result;
    expect(pending.mock.calls).toEqual([[1], [0]]);
  });
  it("respects an already cancelled caller without transmitting", async () => {
    const { safe, native } = setup();
    await expect(safe("/api/restaurants", { signal: AbortSignal.abort() })).rejects.toMatchObject({ name: "AbortError" });
    expect(native).not.toHaveBeenCalled();
  });
  it("does not queue or replay mutations after reconnecting", async () => {
    const client = createQueryClient();
    client.mount();
    onlineManager.setOnline(false);
    const mutationFn = vi.fn().mockRejectedValue(new Error("offline"));
    const observer = new MutationObserver(client, { mutationFn });
    await expect(observer.mutate(undefined)).rejects.toThrow("offline");
    expect(observer.getCurrentResult().isPaused).toBe(false);
    onlineManager.setOnline(true);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(mutationFn).toHaveBeenCalledTimes(1);
    client.unmount();
    client.clear();
  });
});
