import type { User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import type { SessionProfileDeps } from "@/auth/authSession";
import type { UserRole, UsuarioSistema } from "@/types/usuario.types";
import { db } from "./firebase";
import { timestampToDate } from "./firestoreMappers";

function readTokenRole(claims: Record<string, unknown>): UserRole | null {
  const value = claims.rol;
  if (value === "admin" || value === "guia" || value === "operador") {
    return value;
  }
  return null;
}

export async function fetchSystemUserProfile(uid: string): Promise<UsuarioSistema | null> {
  const snapshot = await getDoc(doc(db, "usuarios_sistema", uid));
  if (!snapshot.exists()) {
    return null;
  }
  const data = timestampToDate(snapshot.data() as Record<string, unknown>) as unknown as Omit<UsuarioSistema, "id">;
  return { ...data, id: uid };
}

export async function refreshTokenRole(user: User): Promise<UserRole | null> {
  const tokenResult = await user.getIdTokenResult(true);
  return readTokenRole(tokenResult.claims as Record<string, unknown>);
}

export function createSessionProfileDeps(user: User): SessionProfileDeps {
  return {
    fetchProfile: () => fetchSystemUserProfile(user.uid),
    refreshTokenRole: () => refreshTokenRole(user),
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
}
