import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { FirebaseError } from "firebase/app";
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from "firebase/auth";
import { auth, googleProvider, setupAuthPersistence } from "@/services/firebase";
import { createSessionProfileDeps } from "@/services/authSessionService";
import { rolesRepository } from "@/services/rolesRepository";
import { usuariosSistemaService } from "@/services/usuariosSistemaService";
import { SessionError, resolveSessionProfile, type AuthStatus } from "@/auth/authSession";
import type { Role } from "@/domain/roles";
import type { UsuarioSistema } from "@/types/usuario.types";
import { AuthContext, type AuthContextValue } from "@/context/authContextValue";

interface SessionState {
  status: AuthStatus;
  firebaseUser: User | null;
  profile: UsuarioSistema | null;
  roleDefinition: Role | null;
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  "auth/unauthorized-domain":
    "Este dominio no está autorizado en Firebase Authentication. Agrégalo en Authentication → Settings → Authorized domains.",
  "auth/operation-not-allowed":
    "El inicio de sesión con Google está deshabilitado en este proyecto.",
  "auth/popup-closed-by-user":
    "Cerraste la ventana de Google antes de completar el inicio de sesión.",
  "auth/popup-blocked":
    "El navegador bloqueó la ventana emergente de Google. Permití popups e intentá de nuevo.",
  "auth/cancelled-popup-request": "Se canceló una solicitud de inicio de sesión previa.",
  "auth/network-request-failed":
    "Hubo un problema de red al contactar a Google. Verificá tu conexión.",
  "auth/web-storage-unsupported":
    "Tu navegador restringe el almacenamiento necesario para el login. Abre el enlace en Safari o Chrome.",
  "auth/operation-not-supported-in-this-environment":
    "Este navegador no soporta el método de inicio de sesión actual.",
  "auth/internal-error":
    "No fue posible completar el inicio de sesión en este navegador. Intentá abrir el enlace en Safari o Chrome.",
};

const EMBEDDED_BROWSER_REGEX = /(FBAN|FBAV|Instagram|Line|wv|WebView|Twitter|LinkedInApp)/i;

const SESSION_MAX_DURATION_MS = 6 * 60 * 60 * 1000;
const SESSION_CHECK_INTERVAL_MS = 60 * 1000;
const TOKEN_REFRESH_INTERVAL_MS = 30 * 60 * 1000;
const SESSION_START_KEY = "patagonia.sessionStartedAt";
const SESSION_NOTICE_KEY = "patagonia.sessionExpiredNotice";
const SESSION_EXPIRED_MESSAGE = "Tu sesión expiró por seguridad. Iniciá sesión de nuevo.";
const GENERIC_PROFILE_ERROR_MESSAGE = "No fue posible cargar tu perfil. Intentá de nuevo.";

const LOADING_SESSION: SessionState = {
  status: "loading",
  firebaseUser: null,
  profile: null,
  roleDefinition: null,
};
const SIGNED_OUT_SESSION: SessionState = {
  status: "unauthenticated",
  firebaseUser: null,
  profile: null,
  roleDefinition: null,
};

function getSessionStart(): number | null {
  const raw = sessionStorage.getItem(SESSION_START_KEY);
  if (!raw) {
    return null;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function setSessionStart(timestamp: number): void {
  sessionStorage.setItem(SESSION_START_KEY, String(timestamp));
}

function clearSessionStart(): void {
  sessionStorage.removeItem(SESSION_START_KEY);
}

function isSessionExpired(): boolean {
  const start = getSessionStart();
  return start !== null && Date.now() - start >= SESSION_MAX_DURATION_MS;
}

function consumeSessionNotice(): string | null {
  const notice = sessionStorage.getItem(SESSION_NOTICE_KEY);
  if (notice) {
    sessionStorage.removeItem(SESSION_NOTICE_KEY);
  }
  return notice;
}

function detectEmbeddedBrowser(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  return EMBEDDED_BROWSER_REGEX.test(navigator.userAgent);
}

function shouldFallbackToRedirect(error: unknown): boolean {
  if (error instanceof FirebaseError) {
    return [
      "auth/popup-blocked",
      "auth/web-storage-unsupported",
      "auth/operation-not-supported-in-this-environment",
      "auth/internal-error",
    ].includes(error.code);
  }
  if (error instanceof Error) {
    return /sessionstorage|unable to save initial state/i.test(error.message);
  }
  return false;
}

function mapAuthErrorToMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    return AUTH_ERROR_MESSAGES[error.code] ?? `No fue posible iniciar sesión (${error.code}).`;
  }
  return "No fue posible iniciar sesión. Intentá de nuevo.";
}

function toSessionFailureMessage(error: unknown): string {
  return error instanceof SessionError ? error.message : GENERIC_PROFILE_ERROR_MESSAGE;
}

function logSessionFailure(error: unknown): void {
  const code = error instanceof SessionError ? error.code : "unexpected";
  console.error("[Auth] No fue posible validar la sesión", { code, error });
}

async function startGoogleRedirect(): Promise<void> {
  try {
    await signInWithRedirect(auth, googleProvider);
  } catch (error) {
    throw new Error(mapAuthErrorToMessage(error), { cause: error });
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>(LOADING_SESSION);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isEmbeddedBrowser] = useState<boolean>(() => detectEmbeddedBrowser());
  const authEventSequenceRef = useRef(0);

  const forceLogoutWithMessage = useCallback(async (message: string): Promise<void> => {
    sessionStorage.setItem(SESSION_NOTICE_KEY, message);
    clearSessionStart();
    await signOut(auth);
  }, []);

  const handleSignedOut = useCallback(() => {
    clearSessionStart();
    setSession(SIGNED_OUT_SESSION);
    setErrorMessage(consumeSessionNotice());
    setIsSigningIn(false);
  }, []);

  const handleSignedIn = useCallback(
    async (currentUser: User, sequence: number): Promise<void> => {
      const isStale = () => sequence !== authEventSequenceRef.current;
      if (isSessionExpired()) {
        await forceLogoutWithMessage(SESSION_EXPIRED_MESSAGE);
        return;
      }
      setSession(LOADING_SESSION);
      try {
        const profile = await resolveSessionProfile(createSessionProfileDeps(currentUser));
        if (isStale()) {
          return;
        }
        let roleDefinition: Role | null = null;
        try {
          roleDefinition = await rolesRepository.getByIdWithFallback(profile.rol);
        } catch (roleError) {
          console.warn("[Auth] No fue posible cargar la definición del rol; se usa fallback legacy", {
            roleId: profile.rol,
            error: roleError,
          });
        }
        if (isStale()) {
          return;
        }
        if (getSessionStart() === null) {
          setSessionStart(Date.now());
        }
        setSession({
          status: "authenticated",
          firebaseUser: currentUser,
          profile,
          roleDefinition,
        });
        setErrorMessage(null);
        setIsSigningIn(false);
        void usuariosSistemaService.registerLastAccess(currentUser.uid).catch(() => undefined);
      } catch (error) {
        if (isStale()) {
          return;
        }
        logSessionFailure(error);
        await forceLogoutWithMessage(toSessionFailureMessage(error));
      }
    },
    [forceLogoutWithMessage],
  );

  useEffect(() => {
    let isMounted = true;
    let unsubscribe: () => void = () => {};

    const initializeAuth = async () => {
      await setupAuthPersistence(auth);
      if (!isMounted) {
        return;
      }
      unsubscribe = onAuthStateChanged(auth, (currentUser) => {
        authEventSequenceRef.current += 1;
        const sequence = authEventSequenceRef.current;
        if (!currentUser) {
          handleSignedOut();
          return;
        }
        void handleSignedIn(currentUser, sequence);
      });
    };

    void initializeAuth();

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [handleSignedIn, handleSignedOut]);

  const { firebaseUser, profile } = session;

  useEffect(() => {
    if (!firebaseUser) {
      return;
    }
    const interval = window.setInterval(() => {
      if (isSessionExpired()) {
        void forceLogoutWithMessage(SESSION_EXPIRED_MESSAGE);
      }
    }, SESSION_CHECK_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [firebaseUser, forceLogoutWithMessage]);

  const profileRole = profile?.rol;

  useEffect(() => {
    if (!firebaseUser || !profileRole) {
      return;
    }
    const interval = window.setInterval(() => {
      void (async () => {
        try {
          const tokenRole = await createSessionProfileDeps(firebaseUser).refreshTokenRole();
          if (tokenRole !== null && tokenRole !== profileRole) {
            throw new SessionError("role-mismatch");
          }
        } catch (error) {
          logSessionFailure(error);
          await forceLogoutWithMessage(new SessionError("role-mismatch").message);
        }
      })();
    }, TOKEN_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [firebaseUser, profileRole, forceLogoutWithMessage]);

  const signInWithGoogle = useCallback(async () => {
    setErrorMessage(null);
    setIsSigningIn(true);
    try {
      if (isEmbeddedBrowser) {
        await startGoogleRedirect();
        return;
      }
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      if (shouldFallbackToRedirect(error)) {
        try {
          await startGoogleRedirect();
          return;
        } catch (redirectError) {
          setErrorMessage(
            redirectError instanceof Error
              ? redirectError.message
              : "No fue posible redirigir a Google. Intentá de nuevo.",
          );
          setIsSigningIn(false);
          return;
        }
      }
      setErrorMessage(mapAuthErrorToMessage(error));
      setIsSigningIn(false);
    }
  }, [isEmbeddedBrowser]);

  const logout = useCallback(async () => {
    clearSessionStart();
    sessionStorage.removeItem(SESSION_NOTICE_KEY);
    await signOut(auth);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      authStatus: session.status,
      firebaseUser,
      profile,
      role: profile?.rol ?? null,
      roleDefinition: session.roleDefinition,
      isLoading: session.status === "loading" || isSigningIn,
      isSigningIn,
      errorMessage,
      isEmbeddedBrowser,
      signInWithGoogle,
      logout,
    }),
    [
      errorMessage,
      firebaseUser,
      isEmbeddedBrowser,
      isSigningIn,
      logout,
      profile,
      session.roleDefinition,
      session.status,
      signInWithGoogle,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
