// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import type { User } from "firebase/auth";
import type { SessionProfileDeps } from "@/auth/authSession";
import type { UsuarioSistema } from "@/types/usuario.types";

type AuthListener = (user: User | null) => void;

const firebaseMocks = vi.hoisted(() => ({
  listener: null as ((user: unknown) => void) | null,
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
  createSessionProfileDeps: vi.fn(),
}));

vi.mock("@/services/firebase", () => ({
  auth: {},
  googleProvider: {},
  setupAuthPersistence: vi.fn().mockResolvedValue("session"),
}));

vi.mock("firebase/app", () => ({
  FirebaseError: class FirebaseError extends Error {
    code = "auth/unknown";
  },
}));

vi.mock("firebase/auth", () => ({
  onAuthStateChanged: (_auth: unknown, callback: (user: unknown) => void) => {
    firebaseMocks.listener = callback;
    return () => {
      firebaseMocks.listener = null;
    };
  },
  signInWithPopup: firebaseMocks.signInWithPopup,
  signInWithRedirect: vi.fn(),
  signOut: firebaseMocks.signOut,
}));

vi.mock("@/services/authSessionService", () => ({
  createSessionProfileDeps: firebaseMocks.createSessionProfileDeps,
}));

vi.mock("@/services/usuariosSistemaService", () => ({
  usuariosSistemaService: { registerLastAccess: vi.fn().mockResolvedValue(undefined) },
}));

vi.mock("@/services/rolesRepository", async () => {
  const { getDefaultRoleById } = await import("@/domain/roles");
  return {
    rolesRepository: {
      getByIdWithFallback: vi.fn().mockResolvedValue(getDefaultRoleById("admin")),
      listAll: vi.fn().mockResolvedValue([]),
      getById: vi.fn().mockResolvedValue(null),
    },
  };
});

import { AuthProvider } from "@/context/AuthContext";
import { LoginPage } from "@/pages/auth/LoginPage";
import { TopBar } from "@/components/layout/TopBar";
import { HomeRedirect, ProtectedRoute } from "@/router/routeGuards";

const LOGIN_BUTTON_NAME = /iniciar sesión con google/i;

const googleUser = { uid: "uid-1" } as User;

const adminProfile: UsuarioSistema = {
  id: "uid-1",
  email: "admin@test.com",
  nombre: "Ana Admin",
  rol: "admin",
  activo: true,
  creadoEn: new Date("2026-01-01"),
};

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((innerResolve) => {
    resolve = innerResolve;
  });
  return { promise, resolve };
}

function mockProfileSource(fetchProfile: SessionProfileDeps["fetchProfile"]): void {
  firebaseMocks.createSessionProfileDeps.mockReturnValue({
    fetchProfile,
    refreshTokenRole: vi.fn().mockResolvedValue("admin"),
    wait: () => Promise.resolve(),
  } satisfies SessionProfileDeps);
}

function emitAuthState(user: User | null): void {
  const listener = firebaseMocks.listener as AuthListener | null;
  if (!listener) {
    throw new Error("onAuthStateChanged no fue registrado");
  }
  listener(user);
}

function getLoginButton(): HTMLButtonElement {
  return screen.getByRole("button") as HTMLButtonElement;
}

function ProtectedShell() {
  return (
    <>
      <TopBar
        isMobileMenuOpen={false}
        isSidebarCollapsed={false}
        onOpenMobileMenu={() => undefined}
        onToggleSidebar={() => undefined}
      />
      <Outlet />
    </>
  );
}

function renderApp(initialPath: string) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/acceso-denegado" element={<p>Acceso denegado</p>} />
          <Route element={<ProtectedRoute />}>
            <Route element={<ProtectedShell />}>
              <Route path="/" element={<HomeRedirect />} />
              <Route path="/dashboard" element={<h1>Panel principal</h1>} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

async function waitForAuthListener(): Promise<void> {
  await vi.waitFor(() => expect(firebaseMocks.listener).not.toBeNull());
}

describe("AuthProvider con login de Google", () => {
  beforeEach(() => {
    sessionStorage.clear();
    firebaseMocks.listener = null;
    firebaseMocks.signOut.mockImplementation(async () => {
      emitAuthState(null);
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("no muestra el layout sin perfil mientras se valida la sesión tras el popup", async () => {
    const profileRequest = createDeferred<UsuarioSistema | null>();
    mockProfileSource(() => profileRequest.promise);
    firebaseMocks.signInWithPopup.mockImplementation(async () => {
      emitAuthState(googleUser);
      return { user: googleUser };
    });
    renderApp("/login");
    await waitForAuthListener();
    act(() => emitAuthState(null));

    fireEvent.click(await screen.findByRole("button", { name: LOGIN_BUTTON_NAME }));

    await vi.waitFor(() => expect(firebaseMocks.signInWithPopup).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("Sin usuario")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Panel principal" })).toBeNull();
    expect(getLoginButton().disabled).toBe(true);

    await act(async () => profileRequest.resolve(adminProfile));

    expect(await screen.findByRole("heading", { name: "Panel principal" })).toBeTruthy();
    expect(screen.getByText("Ana Admin")).toBeTruthy();
    expect(screen.queryByText("Sin usuario")).toBeNull();
    expect(firebaseMocks.signOut).not.toHaveBeenCalled();
  });

  it("restaura una sesión existente mostrando la carga y luego la ruta por rol", async () => {
    const profileRequest = createDeferred<UsuarioSistema | null>();
    mockProfileSource(() => profileRequest.promise);
    renderApp("/");
    await waitForAuthListener();

    act(() => emitAuthState(googleUser));
    expect(screen.getByRole("status").textContent).toContain("Cargando sesión");
    expect(screen.queryByText("Sin usuario")).toBeNull();

    await act(async () => profileRequest.resolve(adminProfile));

    expect(await screen.findByRole("heading", { name: "Panel principal" })).toBeTruthy();
    expect(screen.getByText("Ana Admin")).toBeTruthy();
  });

  it("vuelve al login con el motivo visible cuando el perfil no está autorizado", async () => {
    mockProfileSource(vi.fn().mockResolvedValue(null));
    renderApp("/dashboard");
    await waitForAuthListener();

    act(() => emitAuthState(googleUser));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("no está autorizado");
    expect(firebaseMocks.signOut).toHaveBeenCalledTimes(1);
    expect(getLoginButton().disabled).toBe(false);
    expect(screen.queryByText("Sin usuario")).toBeNull();
  });

  it("ignora la validación de un evento de sesión que ya quedó obsoleto", async () => {
    const staleProfileRequest = createDeferred<UsuarioSistema | null>();
    mockProfileSource(() => staleProfileRequest.promise);
    renderApp("/login");
    await waitForAuthListener();

    act(() => emitAuthState(googleUser));
    act(() => emitAuthState(null));
    await act(async () => staleProfileRequest.resolve(adminProfile));

    expect(screen.queryByRole("heading", { name: "Panel principal" })).toBeNull();
    expect(screen.queryByText("Ana Admin")).toBeNull();
    expect(getLoginButton().disabled).toBe(false);
  });

  it("muestra el error de Google y reactiva el botón si el popup falla", async () => {
    mockProfileSource(vi.fn().mockResolvedValue(adminProfile));
    firebaseMocks.signInWithPopup.mockRejectedValue(new Error("popup cerrado"));
    renderApp("/login");
    await waitForAuthListener();
    act(() => emitAuthState(null));

    fireEvent.click(await screen.findByRole("button", { name: LOGIN_BUTTON_NAME }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("No fue posible iniciar sesión");
    expect(getLoginButton().disabled).toBe(false);
  });
});
