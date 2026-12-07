export const NETWORK_NOTICE = "setmenu:network-notice";
export const NETWORK_PENDING = "setmenu:network-pending";
export type NetworkNotice = "offline" | "uncertain" | "unavailable";

export class NetworkRequestError extends Error {
  constructor(readonly code: NetworkNotice) {
    const en = typeof document !== "undefined" && document.documentElement.dataset.language === "en";
    super(code === "uncertain"
      ? en ? "The result could not be confirmed. Check the saved record before trying again." : "لم نتمكن من تأكيد النتيجة. تحقق من السجل قبل إعادة المحاولة."
      : code === "offline"
        ? en ? "Connection unavailable. Your request was not sent; try again when connected." : "الاتصال غير متاح. لم يُرسل طلبك؛ حاول عند عودة الاتصال."
        : en ? "Could not connect to the server. Check your connection and try again." : "تعذر الاتصال بالخادم. تحقق من الاتصال ثم حاول مجددًا.");
    this.name = "NetworkRequestError";
  }
}

/** No persistence, offline queue, or automatic replay of writes. */
export function createSafeFetch(
  nativeFetch: typeof fetch,
  origin: string,
  online: () => boolean,
  notice: (value: NetworkNotice) => void,
  pending: (count: number) => void,
  timeoutMs = 45_000,
): typeof fetch {
  let writes = 0;
  return async (input, init) => {
    const request = typeof Request !== "undefined" && input instanceof Request ? input : undefined;
    const url = new URL(request?.url ?? String(input), origin);
    if (url.origin !== new URL(origin).origin || !url.pathname.startsWith("/api/")) {
      return nativeFetch(input, init);
    }
    const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
    const writing = !["GET", "HEAD", "OPTIONS"].includes(method);
    const durableWrite = writing && !/^\/api\/(?:admin\/)?auth\/login$/.test(url.pathname);
    const callerSignal = init?.signal ?? request?.signal;
    if (callerSignal?.aborted) throw new DOMException("Aborted", "AbortError");
    if (!online()) {
      notice("offline");
      throw new NetworkRequestError("offline");
    }
    const controller = new AbortController();
    const abort = () => controller.abort();
    callerSignal?.addEventListener("abort", abort, { once: true });
    // Uploads may need longer than a normal API request.
    const timer = setTimeout(abort, url.pathname.startsWith("/api/storage/") ? Math.max(timeoutMs, 120_000) : timeoutMs);
    if (writing) pending(++writes);
    try {
      const response = await nativeFetch(input, { ...init, signal: controller.signal });
      if (response.status >= 500) notice(durableWrite ? "uncertain" : "unavailable");
      return response;
    } catch (error) {
      // Cancellation of a read isn't a connectivity failure.
      if (!writing && callerSignal?.aborted) throw error;
      const reason = durableWrite ? "uncertain" : "unavailable";
      notice(reason);
      throw new NetworkRequestError(reason);
    } finally {
      clearTimeout(timer);
      callerSignal?.removeEventListener("abort", abort);
      if (writing) pending(--writes);
    }
  };
}

export function installNetworkSafety() {
  window.fetch = createSafeFetch(
    window.fetch.bind(window), window.location.origin,
    () => navigator.onLine,
    (detail) => window.dispatchEvent(new CustomEvent(NETWORK_NOTICE, { detail })),
    (detail) => window.dispatchEvent(new CustomEvent(NETWORK_PENDING, { detail })),
  );
}
