import { and, eq, isNotNull } from "drizzle-orm";
import { agreementsTable, db, registrationAgreementVersionsTable } from "@workspace/db";

type RegistrationAgreementTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export class RegistrationAgreementHistoryConflictError extends Error {}

export async function assertRegistrationAgreementVersionMapping(
  tx: RegistrationAgreementTransaction,
  version: string,
  text: string,
): Promise<void> {
  const [existing] = await tx
    .select()
    .from(registrationAgreementVersionsTable)
    .where(eq(registrationAgreementVersionsTable.version, version))
    .limit(1)
    .for("update");
  if (existing && existing.text !== text) {
    throw new RegistrationAgreementHistoryConflictError();
  }
  if (!existing) {
    await tx.insert(registrationAgreementVersionsTable).values({ version, text });
  }
}

/**
 * Establishes an immutable registry from every registration acceptance already
 * on record. A conflicting historical version blocks new registrations and
 * agreement edits until a human resolves the underlying legal-data conflict.
 */
export async function backfillRegistrationAgreementHistory(
  tx: RegistrationAgreementTransaction,
): Promise<void> {
  const historicalAcceptances = await tx
    .select({
      version: agreementsTable.acceptedTermsVersion,
      text: agreementsTable.acceptedTermsText,
    })
    .from(agreementsTable)
    .where(and(
      eq(agreementsTable.agreementType, "registration_acceptance"),
      isNotNull(agreementsTable.acceptedTermsVersion),
      isNotNull(agreementsTable.acceptedTermsText),
    ));

  const mappings = new Map<string, string>();
  for (const acceptance of historicalAcceptances) {
    if (acceptance.version === null || acceptance.text === null) continue;
    const priorText = mappings.get(acceptance.version);
    if (priorText !== undefined && priorText !== acceptance.text) {
      throw new RegistrationAgreementHistoryConflictError();
    }
    mappings.set(acceptance.version, acceptance.text);
  }

  for (const [version, text] of mappings) {
    await assertRegistrationAgreementVersionMapping(tx, version, text);
  }
}