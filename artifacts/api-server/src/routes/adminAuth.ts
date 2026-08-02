import { Router } from "express";
import { eq } from "drizzle-orm";
import { db, adminAccountsTable } from "@workspace/db";
import { AdminLoginBody, AdminLoginResponse, GetAdminMeResponse } from "@workspace/api-zod";

const router = Router();

router.post("/admin/auth/login", async (req, res): Promise<void> => {
  const body = AdminLoginBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "البريد الإلكتروني وكلمة المرور مطلوبان" });
    return;
  }

  const [account] = await db
    .select()
    .from(adminAccountsTable)
    .where(eq(adminAccountsTable.email, body.data.email))
    .limit(1);

  if (!account) {
    res.status(401).json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
    return;
  }
  if (!account.isActive) {
    res.status(403).json({ error: "الحساب معطّل، يرجى التواصل مع المدير العام" });
    return;
  }
  if (account.passwordHash !== body.data.password) {
    res.status(401).json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
    return;
  }

  req.session.adminAccountId = account.id;
  req.session.adminRole = account.role;
  (req.session as any).adminName = account.name;

  res.json(AdminLoginResponse.parse({ id: account.id, name: account.name, email: account.email, role: account.role }));
});

router.post("/admin/auth/logout", (req, res): void => {
  req.session.adminAccountId = undefined as any;
  req.session.adminRole = undefined as any;
  (req.session as any).adminName = undefined;
  req.session.save(() => res.json({ ok: true }));
});

router.get("/admin/auth/me", async (req, res): Promise<void> => {
  if (!req.session.adminAccountId) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }

  const [account] = await db
    .select()
    .from(adminAccountsTable)
    .where(eq(adminAccountsTable.id, req.session.adminAccountId))
    .limit(1);

  if (!account || !account.isActive) {
    req.session.adminAccountId = undefined as any;
    req.session.adminRole = undefined as any;
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }

  res.json(GetAdminMeResponse.parse({ id: account.id, name: account.name, email: account.email, role: account.role }));
});

export default router;
