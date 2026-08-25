import { ReplitConnectors } from "@replit/connectors-sdk";

type TwilioAccountList = { accounts?: Array<{ sid?: string }> };
type TwilioPhoneNumberList = { incoming_phone_numbers?: Array<{ phone_number?: string }> };

function responseError(status: number, body: string): Error {
  return new Error(`Twilio SMS request failed (${status}): ${body.slice(0, 250)}`);
}

/**
 * Sends an SMS through the Twilio connector. The connector supplies credentials
 * securely, while the sender number is discovered from the connected account
 * unless TWILIO_FROM_NUMBER is explicitly configured.
 */
export async function sendVisitorOtpSms(phone: string, code: string): Promise<void> {
  const connectors = new ReplitConnectors();
  const accountsResponse = await connectors.proxy("twilio", "/2010-04-01/Accounts.json", { method: "GET" });
  if (!accountsResponse.ok) {
    throw responseError(accountsResponse.status, await accountsResponse.text());
  }

  const accounts = await accountsResponse.json() as TwilioAccountList;
  const accountSid = accounts.accounts?.[0]?.sid;
  if (!accountSid) {
    throw new Error("لم يتم العثور على حساب Twilio صالح لإرسال الرسائل");
  }

  let from = process.env.TWILIO_FROM_NUMBER?.trim();
  if (!from) {
    const numbersResponse = await connectors.proxy(
      "twilio",
      `/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/IncomingPhoneNumbers.json`,
      { method: "GET" },
    );
    if (!numbersResponse.ok) {
      throw responseError(numbersResponse.status, await numbersResponse.text());
    }
    const numbers = await numbersResponse.json() as TwilioPhoneNumberList;
    from = numbers.incoming_phone_numbers?.[0]?.phone_number;
  }
  if (!from) {
    throw new Error("لا يوجد رقم إرسال نشط في حساب Twilio. أضف رقمًا أو عيّن TWILIO_FROM_NUMBER.");
  }

  const body = new URLSearchParams({
    To: phone,
    From: from,
    Body: `رمز التحقق لمنصة سيت منيو هو: ${code}. صالح لمدة 10 دقائق. لا تشاركه مع أي شخص.`,
  });
  const messageResponse = await connectors.proxy(
    "twilio",
    `/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    },
  );
  if (!messageResponse.ok) {
    throw responseError(messageResponse.status, await messageResponse.text());
  }
}