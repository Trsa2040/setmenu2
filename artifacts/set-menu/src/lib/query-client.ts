import { QueryClient } from "@tanstack/react-query";

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      // Offline writes must fail visibly, never wait and run on reconnection.
      mutations: { networkMode: "always", retry: false },
    },
  });
}
