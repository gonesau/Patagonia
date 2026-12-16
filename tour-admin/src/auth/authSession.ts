import { getDefaultRoute } from "@/auth/permissions";
import type { UserRole, UsuarioSistema } from "@/types/usuario.types";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export type SessionErrorCode =
  | "profile-not-found"
  | "profile-inactive"
  | "profile-load-failed"
  | "role-mismatch";

const SESSION_ERROR_MESSAGES: Record<SessionErrorCode, string> = {
  "profile-not-found": "Tu usuario no está autorizado para acceder al sistema.",
  "profile-inactive": "Tu usuario está desactivado, contactá a un administrador.",
  "profile-load-failed": "No fue posible cargar tu perfil. Intentá de nuevo.",
  "role-mismatch": "Tu sesión quedó desactualizada tras un cambio de permisos. Iniciá sesión de nuevo.",
};

export class SessionError extends Error {
  readonly code: SessionErrorCode;

  constructor(code: SessionErrorCode) {
    super(SESSION_ERROR_MESSAGES[code]);
    this.name = "SessionError";
    this.code = code;
  }
}

export interface SessionProfileDeps {
  fetchProfile: () => Promise<UsuarioSistema | null>;
  refreshTokenRole: () => Promise<UserRole | null>;
  wait: (ms: number) => Promise<void>;
}

export interface SessionProfileOptions {
  maxProfileAttempts: number;
  profileRetryDelayMs: number;
  maxRoleSyncAttempts: number;
  roleSyncDelayMs: number;
}

export const DEFAULT_SESSION_PROFILE_OPTIONS: SessionProfileOptions = {
  maxProfileAttempts: 6,
  profileRetryDelayMs: 500,
  maxRoleSyncAttempts: 3,
  roleSyncDelayMs: 1000,
};

async function fetchProfileSafely(deps: SessionProfileDeps): Promise<UsuarioSistema | null> {
  try {
    return await deps.fetchProfile();
  } catch {
    throw new SessionError("profile-load-failed");
  }
}

async function loadProfileWithRetry(
  deps: SessionProfileDeps,
  options: SessionProfileOptions,
): Promise<UsuarioSistema> {
  for (let attempt = 1; attempt <= options.maxProfileAttempts; attempt += 1) {
    const profile = await fetchProfileSafely(deps);
    if (profile) {
      return profile;
    }
    if (attempt < options.maxProfileAttempts) {
      await deps.wait(options.profileRetryDelayMs);
    }
  }
  throw new SessionError("profile-not-found");
}

// The role claim is written asynchronously by the onUsuarioSistemaWrite trigger, so a stale
// token can briefly disagree with Firestore right after a role change.
async function waitForRoleClaimSync(
  deps: SessionProfileDeps,
  profileRole: UserRole,
  options: SessionProfileOptions,
): Promise<void> {
  for (let attempt = 1; attempt <= options.maxRoleSyncAttempts; attempt += 1) {
    const tokenRole = await deps.refreshTokenRole();
    if (tokenRole === null || tokenRole === profileRole) {
      return;
    }
    if (attempt < options.maxRoleSyncAttempts) {
      await deps.wait(options.roleSyncDelayMs);
    }
  }
  throw new SessionError("role-mismatch");
}

export async function resolveSessionProfile(
  deps: SessionProfileDeps,
  options: SessionProfileOptions = DEFAULT_SESSION_PROFILE_OPTIONS,
): Promise<UsuarioSistema> {
  const profile = await loadProfileWithRetry(deps, options);
  if (!profile.activo) {
    throw new SessionError("profile-inactive");
  }
  await waitForRoleClaimSync(deps, profile.rol, options);
  return profile;
}

export type ProtectedRouteDecision = "loading" | "login" | "denied" | "allow";

export function decideProtectedRoute(
  status: AuthStatus,
  role: UserRole | null,
  options?: {
    allowedRoles?: UserRole[];
    hasPermission?: boolean;
  },
): ProtectedRouteDecision {
  if (status === "loading") {
    return "loading";
  }
  if (status === "unauthenticated" || !role) {
    return "login";
  }
  if (typeof options?.hasPermission === "boolean") {
    return options.hasPermission ? "allow" : "denied";
  }
  if (options?.allowedRoles && !options.allowedRoles.includes(role)) {
    return "denied";
  }
  return "allow";
}

export function resolveHomeRoute(
  status: AuthStatus,
  role: UserRole | null,
  roleDefinition?: Parameters<typeof getDefaultRoute>[0],
): string | null {
  if (status === "loading") {
    return null;
  }
  if (status === "unauthenticated" || !role) {
    return "/login";
  }
  return getDefaultRoute(roleDefinition ?? role);
}
