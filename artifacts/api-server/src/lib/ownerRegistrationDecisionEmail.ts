import { ReplitConnectors } from "@replit/connectors-sdk";
import { wrapBrandedEmail } from "./email-brand";

export type RegistrationDecision = "approved" | "rejected";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export async function sendOwnerRegistrationDecisionEmail(input: {
  email: string;
  ownerName: string;
  decision: RegistrationDecision;
}): Promise<void> {
  const sender = process.env["SET_MENU_EMAIL_FROM"]?.trim();
  if (!sender) throw new Error("SET_MENU_EMAIL_FROM is not configured");

  const approved = input.decision === "approved";
  const subject = approved
    ? "تمت الموافقة على طلب تسجيلك في سيت منيو"
    : "تحديث بشأن طلب تسجيلك في سيت منيو";
  const message = approved
    ? "يسعدنا إبلاغك بأنه تمت الموافقة على طلب تسجيلك. يمكنك الآن تسجيل الدخول وإكمال إعداد منشأتك."
    : "نأسف لإبلاغك بأنه لم تتم الموافقة على طلب تسجيلك حاليًا. يمكنك التواصل مع فريق الدعم لمعرفة المزيد.";
  const safeOwnerName = escapeHtml(input.ownerName);

  const response = await new ReplitConnectors().proxy("resend", "/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      from: sender,
      to: [input.email],
      subject,
      text: `مرحبًا ${input.ownerName}،\n\n${message}\n\nفريق سيت منيو`,
      html: wrapBrandedEmail({
        heading: subject,
        bodyHtml: `<p style="margin:0 0 12px">مرحبًا ${safeOwnerName}،</p>
        <p style="margin:0 0 16px">${message}</p>
        <p style="margin:0;font-weight:700;color:#3B2414">فريق سيت منيو</p>`,
      }),
    }),
  });

  if (!response.ok) throw new Error(`Registration decision email failed with status ${response.status}`);
}