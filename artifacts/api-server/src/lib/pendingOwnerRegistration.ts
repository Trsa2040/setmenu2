import { agreementsTable, ownerAccountsTable } from "@workspace/db";
import { sql } from "drizzle-orm";

// Use the latest acceptance, matching the owner login approval gate. Do not join
// branches: an account-only registration is reviewable even with zero branches.
export const latestRegistrationAgreementId = sql<number | null>`(
  SELECT ${agreementsTable.id} FROM ${agreementsTable}
  WHERE ${agreementsTable.ownerAccountId} = ${ownerAccountsTable.id}
    AND ${agreementsTable.agreementType} = 'registration_acceptance'
  ORDER BY ${agreementsTable.id} DESC LIMIT 1
)`;

export const pendingOwnerRegistration = sql<boolean>`(
  ${ownerAccountsTable.isActive} = true
  AND (${ownerAccountsTable.requiresEmailVerification} = false
    OR ${ownerAccountsTable.emailVerifiedAt} IS NOT NULL)
  AND (SELECT ${agreementsTable.status} FROM ${agreementsTable}
    WHERE ${agreementsTable.id} = ${latestRegistrationAgreementId}) = 'pending_signature'
) IS TRUE`;

// These columns remain nullable for historical evidence and commercial
// agreements, but are no longer writable through registration review.
export const retiredRegistrationFields = [
  "representativeName", "partyVatNumber", "representativeTitle", "endDate",
  "billingTerms", "renewalTerms", "cancellationTerms", "obligations", "notes",
] as const;

export function registrationReviewError(
  existingType: string,
  changes: Record<string, unknown>,
): string | null {
  if (existingType !== "registration_acceptance") return null;
  if ("agreementType" in changes && changes.agreementType !== existingType) {
    return "لا يمكن تغيير نوع توثيق قبول اتفاقية التسجيل";
  }
  if (retiredRegistrationFields.some((field) => field in changes)) {
    return "يتضمن الطلب حقولاً لم تعد مستخدمة في توثيق قبول اتفاقية التسجيل";
  }
  return null;
}
