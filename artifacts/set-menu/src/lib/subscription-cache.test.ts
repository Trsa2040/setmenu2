import { describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import {
  getGetRestaurantQueryKey, getGetOwnerBranchQueryKey,
  getListOwnerBranchesQueryKey, getListOwnerInvoicesQueryKey,
} from "@workspace/api-client-react";
import { syncSubscriptionCache } from "./subscription-cache";

const result = { id: 12, subscriptionStatus: "active" as const, subscriptionEndsAt: "2026-10-31" };

describe("Subscription UI synchronization", () => {
  it("immediately applies the server status/date to both details and lists without losing other data", async () => {
    const client = new QueryClient();
    const previous = { ...result, subscriptionStatus: "expired", subscriptionEndsAt: "2020-01-01", name: "Branch", logoUrl: "/logo.jpg" };
    client.setQueryData(getGetRestaurantQueryKey(12), previous);
    client.setQueryData(getGetOwnerBranchQueryKey(12), { ...previous, commercialRegImageUrl: "/private.pdf" });
    client.setQueryData(getListOwnerBranchesQueryKey(), [previous, { ...previous, id: 13 }]);
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await syncSubscriptionCache(client, result);
    expect(client.getQueryData(getGetRestaurantQueryKey(12))).toEqual({ ...previous, ...result });
    expect(client.getQueryData(getGetOwnerBranchQueryKey(12))).toMatchObject({ ...result, commercialRegImageUrl: "/private.pdf" });
    expect(client.getQueryData(getListOwnerBranchesQueryKey())).toEqual([{ ...previous, ...result }, { ...previous, id: 13 }]);
    for (const key of [getGetRestaurantQueryKey(12), getGetOwnerBranchQueryKey(12), getListOwnerBranchesQueryKey(), getListOwnerInvoicesQueryKey()]) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: key });
    }
    client.clear();
  });

  it("prevents an older in-flight response from restoring the previous status", async () => {
    const client = new QueryClient();
    const key = getGetRestaurantQueryKey(12);
    client.setQueryData(key, { ...result, subscriptionStatus: "expired" });
    let resolveOld!: (value: unknown) => void;
    const old = client.fetchQuery({
      queryKey: key,
      queryFn: () => new Promise((resolve) => { resolveOld = resolve; }),
      staleTime: 0,
    }).catch(() => undefined);
    await syncSubscriptionCache(client, result);
    resolveOld({ ...result, subscriptionStatus: "expired" });
    await old;
    expect(client.getQueryData(key)).toMatchObject(result);
    client.clear();
  });

  it("also synchronizes stopping and does not create incomplete branch-detail records", async () => {
    const client = new QueryClient();
    await syncSubscriptionCache(client, result);
    expect(client.getQueryData(getGetRestaurantQueryKey(12))).toBeUndefined();
    client.setQueryData(getGetOwnerBranchQueryKey(12), { ...result, name: "Branch" });
    const stopped = { ...result, subscriptionStatus: "expired" as const, subscriptionEndsAt: "2026-10-22" };
    await syncSubscriptionCache(client, stopped);
    expect(client.getQueryData(getGetOwnerBranchQueryKey(12))).toMatchObject(stopped);
    client.clear();
  });
});
