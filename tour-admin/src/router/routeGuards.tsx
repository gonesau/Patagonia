import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { decideProtectedRoute, resolveHomeRoute } from "@/auth/authSession";
import type { UserRole } from "@/types/usuario.types";

function SessionLoading() {
  return (
    <div className="p-8 text-sm text-textDark" role="status">
      Cargando sesión...
    </div>
  );
}

export function ProtectedRoute({ roles }: { roles?: UserRole[] }) {
  const { authStatus, role } = useAuth();
  const decision = decideProtectedRoute(authStatus, role, roles);

  if (decision === "loading") {
    return <SessionLoading />;
  }
  if (decision === "login") {
    return <Navigate to="/login" replace />;
  }
  if (decision === "denied") {
    return <Navigate to="/acceso-denegado" replace />;
  }
  return <Outlet />;
}

export function HomeRedirect() {
  const { authStatus, role } = useAuth();
  const target = resolveHomeRoute(authStatus, role);
  if (!target) {
    return <SessionLoading />;
  }
  return <Navigate to={target} replace />;
}
