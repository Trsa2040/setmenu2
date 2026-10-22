import type { QueryClient } from "@tanstack/react-query";
import {
  getGetRestaurantQueryKey,
  getGetOwnerBranchQueryKey,
  getListOwnerBranchesQueryKey,
  getListOwnerInvoicesQueryKey,
  type BranchSummary,
} from "@workspace/api-client-react";

export type SubscriptionSnapshot = Pick<BranchSummary, "id" | "subscriptionStatus" | "subscriptionEndsAt">;

/** Commit the server result before background refreshes; never fabricate an active subscription. */
export async function syncSubscriptionCache(client: QueryClient, result: SubscriptionSnapshot) {
  const detailKeys = [getGetRestaurantQueryKey(result.id), getGetOwnerBranchQueryKey(result.id)];
  const listKey = getListOwnerBranchesQueryKey();
  await Promise.all([...detailKeys, listKey].map((queryKey) => client.cancelQueries({ queryKey })));
  const fields = { subscriptionStatus: result.subscriptionStatus, subscriptionEndsAt: result.subscriptionEndsAt };
  for (const queryKey of detailKeys) {
    client.setQueryData<Record<string, unknown>>(queryKey, (current) => current ? { ...current, ...fields } : undefined);
  }
  client.setQueriesData<BranchSummary[]>({ queryKey: listKey }, (current) =>
    current?.map((branch) => branch.id === result.id ? { ...branch, ...fields } : branch));
  // Invalidation includes inactive caches, and all invoice filter variants.
  for (const queryKey of [...detailKeys, listKey, getListOwnerInvoicesQueryKey()]) {
    void client.invalidateQueries({ queryKey });
  }
}
