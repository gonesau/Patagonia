import { createContext, useContext } from "react";
import type { User } from "firebase/auth";
import type { AuthStatus } from "@/auth/authSession";
import type { UserRole, UsuarioSistema } from "@/types/usuario.types";

export interface AuthContextValue {
  authStatus: AuthStatus;
  firebaseUser: User | null;
  profile: UsuarioSistema | null;
  role: UserRole | null;
  isLoading: boolean;
  errorMessage: string | null;
  isEmbeddedBrowser: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function useAuthContext(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuthContext debe usarse dentro de AuthProvider.");
  }
  return context;
}
