import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useRef, type ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { queryClient } from "@/lib/queryClient";

/** Cached data is role-scoped (financial privacy), so it must not survive a change of session. */
function QueryCacheSessionGuard() {
  const { profile } = useAuth();
  const sessionKey = profile ? `${profile.id}:${profile.rol}` : null;
  const previousSessionKey = useRef<string | null>(sessionKey);

  useEffect(() => {
    if (previousSessionKey.current !== sessionKey) {
      queryClient.clear();
      previousSessionKey.current = sessionKey;
    }
  }, [sessionKey]);

  return null;
}

export function QueryProvider({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <QueryCacheSessionGuard />
      {children}
    </QueryClientProvider>
  );
}
