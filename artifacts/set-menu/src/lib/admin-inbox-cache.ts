import type { QueryClient } from "@tanstack/react-query";
import {
  getGetAdminOverviewQueryKey,
  getListAdminInboxQueryKey,
  type AdminOverview,
  type OwnerToAdminMessage,
} from "@workspace/api-client-react";

/** Apply confirmed reads once, keeping all three badge locations in sync. */
export function applyConfirmedInboxReads(client: QueryClient, messageIds: number[]) {
  const ids = new Set(messageIds);
  const inboxKey = getListAdminInboxQueryKey();
  const inbox = client.getQueryData<OwnerToAdminMessage[]>(inboxKey);
  const newlyRead = (inbox ?? []).filter((m) => ids.has(m.id) && !m.isRead);
  if (!newlyRead.length) return;
  const perVenue = new Map<number, number>();
  for (const message of newlyRead) {
    perVenue.set(message.restaurantId, (perVenue.get(message.restaurantId) ?? 0) + 1);
  }
  client.setQueryData<OwnerToAdminMessage[]>(inboxKey, (old) =>
    old?.map((m) => ids.has(m.id) ? { ...m, isRead: true } : m),
  );
  client.setQueryData<AdminOverview>(getGetAdminOverviewQueryKey(), (old) => old ? {
    ...old,
    unreadMessages: old.unreadMessages == null
      ? old.unreadMessages
      : Math.max(0, old.unreadMessages - newlyRead.length),
    restaurants: old.restaurants.map((r) => ({
      ...r,
      unreadMessageCount: Math.max(0, (r.unreadMessageCount ?? 0) - (perVenue.get(r.id) ?? 0)),
    })),
  } : old);
}
