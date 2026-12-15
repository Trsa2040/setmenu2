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
  const subjectAr = approved
    ? "تمت الموافقة على طلب تسجيلك في سيت منيو"
    : "تحديث بشأن طلب تسجيلك في سيت منيو";
  const subjectEn = approved
    ? "Your Set Menu registration has been approved"
    : "Update on your Set Menu registration";
  const subject = `${subjectAr} | ${subjectEn}`;
  const messageAr = approved
    ? "يسعدنا إبلاغك بأنه تمت الموافقة على طلب تسجيلك. يمكنك الآن تسجيل الدخول وإكمال إعداد منشأتك."
    : "نأسف لإبلاغك بأنه لم تتم الموافقة على طلب تسجيلك حاليًا. يمكنك التواصل مع فريق الدعم لمعرفة المزيد.";
  const messageEn = approved
    ? "We are pleased to let you know that your registration request has been approved. You can now sign in and complete setting up your establishment."
    : "We regret to inform you that your registration request was not approved at this time. Please contact our support team for more details.";
  const safeOwnerName = escapeHtml(input.ownerName);

  const response = await new ReplitConnectors().proxy("resend", "/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      from: sender,
      to: [input.email],
      subject,
      text: `مرحبًا ${input.ownerName}،\n\n${messageAr}\n\nفريق سيت منيو\n\n---\n\nHello ${input.ownerName},\n\n${messageEn}\n\nSet Menu Team`,
      html: wrapBrandedEmail({
        heading: `${subjectAr}<span dir="ltr" style="display:block;font-size:15px;font-weight:700;color:#6b5d4f;margin-top:4px">${subjectEn}</span>`,
        bodyHtml: `<p style="margin:0 0 12px">مرحبًا ${safeOwnerName}،</p>
        <p style="margin:0 0 16px">${messageAr}</p>
        <p style="margin:0 0 20px;font-weight:700;color:#3B2414">فريق سيت منيو</p>
        <div dir="ltr" style="border-top:1px solid #f1e7d8;padding-top:18px;text-align:left;color:#2b2118">
          <p style="margin:0 0 12px">Hello ${safeOwnerName},</p>
          <p style="margin:0 0 16px">${messageEn}</p>
          <p style="margin:0;font-weight:700;color:#3B2414">Set Menu Team</p>
        </div>`,
      }),
    }),
  });

  if (!response.ok) throw new Error(`Registration decision email failed with status ${response.status}`);
}