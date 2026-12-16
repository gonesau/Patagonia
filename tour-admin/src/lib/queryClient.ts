import { QueryClient } from "@tanstack/react-query";

export const CATALOG_STALE_TIME_MS = 5 * 60 * 1000;
export const OPERATIONAL_STALE_TIME_MS = 45 * 1000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: OPERATIONAL_STALE_TIME_MS,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
