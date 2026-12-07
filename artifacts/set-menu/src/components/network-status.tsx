import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLanguage } from "@/lib/i18n";
import { NETWORK_NOTICE, NETWORK_PENDING, type NetworkNotice } from "@/lib/network-safety";

export function NetworkStatus() {
  const queryClient = useQueryClient();
  const banner = useRef<HTMLDivElement>(null);
  const { language, direction } = useLanguage();
  const en = language === "en";
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [notice, setNotice] = useState<NetworkNotice | "restored" | null>(null);
  const [pending, setPending] = useState(0);
  useEffect(() => {
    const lost = () => setOffline(true);
    const restored = () => {
      setOffline(false);
      // Refresh failed reads only; never resume or replay a write.
      void queryClient.refetchQueries({ type: "active", predicate: (query) => query.state.status === "error" });
      // An unconfirmed write still needs review, even after reconnection.
      setNotice((current) => current === "uncertain" ? current : "restored");
    };
    const issue = (event: Event) => setNotice((current) => current === "uncertain" ? current : (event as CustomEvent<NetworkNotice>).detail);
    const saving = (event: Event) => setPending((event as CustomEvent<number>).detail);
    window.addEventListener("offline", lost);
    window.addEventListener("online", restored);
    window.addEventListener(NETWORK_NOTICE, issue);
    window.addEventListener(NETWORK_PENDING, saving);
    return () => {
      window.removeEventListener("offline", lost);
      window.removeEventListener("online", restored);
      window.removeEventListener(NETWORK_NOTICE, issue);
      window.removeEventListener(NETWORK_PENDING, saving);
    };
  }, [queryClient]);
  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);
  useEffect(() => {
    if (notice !== "restored") return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  const message = offline
    ? en ? "You are offline. Keep this page open to retain your entries. Saving requires a connection." : "أنت غير متصل. أبقِ الصفحة مفتوحة للاحتفاظ بمدخلاتك. الحفظ يتطلب اتصالًا."
    : notice === "uncertain"
      ? en ? "We could not confirm the last operation. Check the record before retrying to avoid duplicates. Nothing will be resent automatically." : "لم نتمكن من تأكيد العملية الأخيرة. تحقق من السجل قبل المحاولة لتجنب التكرار. لن تُعاد تلقائيًا."
      : notice === "restored"
        ? en ? "Network connection restored. Failed operations have not been resent." : "عاد اتصال الشبكة. لم تُعَد العمليات المتعثرة تلقائيًا."
        : notice
          ? en ? "Could not connect to the server. Check your connection and try again." : "تعذر الاتصال بالخادم. تحقق من الاتصال ثم حاول مجددًا."
          : null;
  useEffect(() => {
    if (!message || !banner.current) return;
    const node = banner.current;
    const measure = () => document.documentElement.style.setProperty("--network-notice-height", `${node.getBoundingClientRect().height}px`);
    document.documentElement.setAttribute("data-network-notice", "");
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(node);
    return () => {
      observer?.disconnect();
      document.documentElement.removeAttribute("data-network-notice");
      document.documentElement.style.removeProperty("--network-notice-height");
    };
  }, [message]);
  if (!message) return null;
  return <div ref={banner} data-testid="network-status" role="status" aria-live="polite" dir={direction}
    className="fixed bottom-20 md:bottom-4 inset-x-3 z-[100] mx-auto flex max-w-2xl items-center gap-3 rounded-xl border border-gray-300 bg-white p-3 text-sm font-bold text-gray-900 shadow-lg">
    <p className="min-w-0 flex-1">{message}</p>
    {!offline && <button type="button" onClick={() => setNotice(null)} aria-label={en ? "Dismiss connection message" : "إغلاق تنبيه الاتصال"} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border">×</button>}
  </div>;
}
