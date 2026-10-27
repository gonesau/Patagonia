import { useAuthContext } from "@/context/authContextValue";

export function useAuth() {
  return useAuthContext();
}
