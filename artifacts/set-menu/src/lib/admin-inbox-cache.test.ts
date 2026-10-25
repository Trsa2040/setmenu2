import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { getGetAdminOverviewQueryKey, getListAdminInboxQueryKey } from "@workspace/api-client-react";
import { applyConfirmedInboxReads } from "./admin-inbox-cache";

function fixture() {
  const client = new QueryClient();
  client.setQueryData(getListAdminInboxQueryKey(), [
    { id: 1, restaurantId: 10, isRead: false },
    { id: 2, restaurantId: 10, isRead: false },
    { id: 3, restaurantId: 20, isRead: false },
  ]);
  client.setQueryData(getGetAdminOverviewQueryKey(), {
    unreadMessages: 3,
    restaurants: [{ id: 10, unreadMessageCount: 2 }, { id: 20, unreadMessageCount: 1 }],
  });
  return client;
}

describe("Confirmed admin inbox reads", () => {
  it("updates the inbox, navigation total and venue count together", () => {
    const client = fixture();
    applyConfirmedInboxReads(client, [1, 2]);
    expect(client.getQueryData(getGetAdminOverviewQueryKey())).toEqual({
      unreadMessages: 1,
      restaurants: [{ id: 10, unreadMessageCount: 0 }, { id: 20, unreadMessageCount: 1 }],
    });
    expect(client.getQueryData(getListAdminInboxQueryKey())).toEqual([
      { id: 1, restaurantId: 10, isRead: true },
      { id: 2, restaurantId: 10, isRead: true },
      { id: 3, restaurantId: 20, isRead: false },
    ]);
  });
  it("does not double-decrement for duplicate or out-of-order confirmations", () => {
    const client = fixture();
    applyConfirmedInboxReads(client, [2]);
    applyConfirmedInboxReads(client, [1, 2]);
    applyConfirmedInboxReads(client, [1, 2]);
    expect(client.getQueryData<{ unreadMessages: number }>(getGetAdminOverviewQueryKey())?.unreadMessages).toBe(1);
  });
  it("clears all confirmed messages but preserves later arrivals", () => {
    const client = fixture();
    const ids = [1, 2, 3];
    client.setQueryData(getListAdminInboxQueryKey(), (old: unknown[] | undefined) => [
      ...(old ?? []), { id: 4, restaurantId: 20, isRead: false },
    ]);
    client.setQueryData(getGetAdminOverviewQueryKey(), {
      unreadMessages: 4,
      restaurants: [{ id: 10, unreadMessageCount: 2 }, { id: 20, unreadMessageCount: 2 }],
    });
    applyConfirmedInboxReads(client, ids);
    expect(client.getQueryData<{ unreadMessages: number }>(getGetAdminOverviewQueryKey())?.unreadMessages).toBe(1);
    expect(client.getQueryData<Array<{ id: number; isRead: boolean }>>(getListAdminInboxQueryKey())?.find((m) => m.id === 4)?.isRead).toBe(false);
  });
  it("does not invent missing caches", () => {
    const client = new QueryClient();
    applyConfirmedInboxReads(client, [1]);
    expect(client.getQueryData(getGetAdminOverviewQueryKey())).toBeUndefined();
    expect(client.getQueryData(getListAdminInboxQueryKey())).toBeUndefined();
  });
});
