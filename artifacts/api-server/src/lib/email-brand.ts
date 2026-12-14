function resolvePublicLogoUrl(): string | null {
  const configured = process.env["SET_MENU_APP_URL"]?.trim();
  if (configured) {
    try {
      const origin = new URL(configured).origin;
      return `${origin}/set-menu-logo.png`;
    } catch {
      return null;
    }
  }
  const devDomain = process.env["REPLIT_DEV_DOMAIN"]?.trim();
  if (devDomain) {
    return `https://${devDomain}/set-menu-logo.png`;
  }
  return null;
}

export function wrapBrandedEmail(input: {
  heading: string;
  bodyHtml: string;
}): string {
  const logoUrl = resolvePublicLogoUrl();
  const logoBlock = logoUrl
    ? `<img src="${logoUrl}" alt="سيت منيو - Set Menu" width="210" style="display:block;margin:0 auto;height:auto;max-width:210px;border:0" />`
    : `<div style="text-align:center;line-height:1.25">
        <div style="font-size:26px;font-weight:900;color:#F59E2D">سيت منيو <span dir="ltr" style="font-size:21px;font-weight:800;color:#3B2414">Set Menu</span></div>
        <div style="font-size:12px;font-weight:700;color:#3B2414;margin-top:4px">باقاتك وقائمتك.. في مكان واحد</div>
        <div dir="ltr" style="font-size:10px;color:#6b5d4f;margin-top:2px">Your Packages &amp; Menu, All in One Place</div>
      </div>`;

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#faf8f5;font-family:'Tajawal',Tahoma,Arial,sans-serif;color:#2b2118">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #eadfce">
    <tr>
      <td style="height:5px;background:#F59E2D;font-size:0;line-height:0">&nbsp;</td>
    </tr>
    <tr>
      <td style="padding:24px 28px 18px;text-align:center;border-bottom:1px solid #f1e7d8">
        ${logoBlock}
      </td>
    </tr>
    <tr>
      <td dir="rtl" style="padding:28px;line-height:1.85;font-size:15px;color:#2b2118;text-align:right">
        <h2 style="margin:0 0 14px;font-size:20px;font-weight:800;color:#3B2414">${input.heading}</h2>
        ${input.bodyHtml}
      </td>
    </tr>
    <tr>
      <td dir="rtl" style="padding:16px 28px 22px;background:#fffaf2;border-top:1px solid #f1e7d8;text-align:center;font-size:12px;color:#6b5d4f">
        <strong style="color:#3B2414">سيت منيو — Set Menu</strong><br />
        <span>باقاتك وقائمتك.. في مكان واحد</span>
        <span dir="ltr" style="display:block;font-size:10.5px;color:#8a7a66;margin-top:2px">Your Packages &amp; Menu, All in One Place</span>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
