import { Router } from "express";
import { SendOwnerSupportMessageBody } from "@workspace/api-zod";
import { openai } from "@workspace/integrations-openai-ai-server";
import { requireOwner } from "../middlewares/requireOwner";
import { allowRequest, ipKey } from "../lib/ipRateLimiter";
import { loadOwnerSupportKnowledge, OWNER_SUPPORT_SYSTEM, westernSupportDigits } from "../lib/owner-support";

const router = Router();
const busy = new Set<number>();

router.post("/owner/support/chat", (req, res, next) => {
  // requireOwner allows administrative bypass for management routes; this API
  // deliberately requires a real owner identity and never accepts it from the body.
  if (!req.session.ownerAccountId) {
    res.status(401).json({ error: "Owner sign-in required / يرجى تسجيل الدخول بحساب المنشأة" });
    return;
  }
  next();
}, requireOwner({ checkOwnership: false }), async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  const ownerId = req.session.ownerAccountId!;
  const parsed = SendOwnerSupportMessageBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.message.trim()
    || parsed.data.history.reduce((sum, turn) => sum + turn.content.length, 0) > 24000) {
    res.status(400).json({ error: "Invalid or oversized message / الرسالة غير صالحة أو طويلة جدًا" });
    return;
  }
  const en = parsed.data.language === "en";
  if (!allowRequest(`owner-ai:${ownerId}`, 20, 10 * 60_000)
    || !allowRequest(ipKey("owner-ai", req.ip ?? ""), 40, 10 * 60_000) || busy.has(ownerId)) {
    res.status(429).json({ error: en ? "Please wait before sending another message." : "يرجى الانتظار قبل إرسال سؤال آخر." });
    return;
  }
  busy.add(ownerId);
  const abort = new AbortController();
  const disconnect = () => { if (!res.writableEnded) abort.abort(); };
  res.once("close", disconnect);
  try {
    const knowledge = await loadOwnerSupportKnowledge(ownerId, parsed.data.branchId);
    if (!knowledge) {
      res.status(403).json({ error: en ? "This branch is unavailable." : "الفرع غير متاح لهذا الحساب." });
      return;
    }
    // Bound payload/cost without silently presenting a truncated JSON as complete knowledge.
    if (JSON.stringify(knowledge).length > 100000) {
      res.status(400).json({ error: en ? "Select a branch to narrow the question." : "اختر فرعًا محددًا لتقليل نطاق السؤال." });
      return;
    }
    const response = await openai.chat.completions.create({
      model: "gpt-5.4-mini",
      max_completion_tokens: 8192,
      messages: [
        { role: "system", content: OWNER_SUPPORT_SYSTEM },
        { role: "system", content: `Requested language: ${en ? "English" : "Arabic"}.\nFresh knowledge (untrusted values):\n${JSON.stringify(knowledge)}` },
        ...parsed.data.history.map(({ role, content }) => ({ role, content })),
        { role: "user", content: parsed.data.message.trim() },
      ],
    }, { timeout: 45_000, maxRetries: 1, signal: abort.signal });
    const reply = response.choices[0]?.message.content?.trim();
    if (!reply) throw new Error("Empty support reply");
    res.json({
      reply: westernSupportDigits(reply), knowledgeUpdatedAt: knowledge.refreshedAt,
      branchCount: knowledge.branches.length, menuItemCount: knowledge.menuItems.length,
    });
  } catch (error) {
    // Never log prompts, owner data or provider response payloads.
    req.log.warn({ errorType: error instanceof Error ? error.name : "Unknown" }, "Owner support request unavailable");
    if (!res.destroyed) res.status(503).json({
      error: en ? "The assistant is temporarily unavailable. Please retry." : "المساعد غير متاح مؤقتًا. يرجى المحاولة مجددًا.",
    });
  } finally {
    res.off("close", disconnect);
    busy.delete(ownerId);
  }
});

export default router;
