export function PasswordWhitespaceHint({ password }: { password: string }) {
  if (!password || password === password.trim()) return null;
  return (
    <p role="status" className="text-xs leading-5 text-amber-700">
      توجد مسافة في بداية كلمة المرور أو نهايتها. المسافات جزء من كلمة المرور ولا تُحذف تلقائيًا؛ استخدمها كما أدخلتها عند التسجيل.
    </p>
  );
}
