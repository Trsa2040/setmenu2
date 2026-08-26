const SPECIAL_CHARACTER_PATTERN = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/;

/**
 * Validate passwords used by staff/admin accounts.
 *
 * Returns an Arabic validation message for the first failed requirement,
 * or null when the password satisfies the policy.
 */
export function getAdminPasswordPolicyError(
  password: string,
  label = "كلمة المرور",
): string | null {
  if (password.length < 8) {
    return `${label} يجب أن تكون 8 أحرف على الأقل`;
  }
  if (password.length > 128) {
    return `${label} طويلة جداً`;
  }
  if (!/[A-Z]/.test(password)) {
    return `${label} يجب أن تحتوي على حرف كبير واحد على الأقل`;
  }
  if (!/[0-9]/.test(password)) {
    return `${label} يجب أن تحتوي على رقم واحد على الأقل`;
  }
  if (!SPECIAL_CHARACTER_PATTERN.test(password)) {
    return `${label} يجب أن تحتوي على رمز خاص واحد على الأقل`;
  }
  return null;
}