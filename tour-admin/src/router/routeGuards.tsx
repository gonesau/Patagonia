import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { decideProtectedRoute, resolveHomeRoute } from "@/auth/authSession";
import type { PermissionAction, PermissionResource } from "@/domain/roles";
import type { UserRole } from "@/types/usuario.types";

function SessionLoading() {
  return (
    <div className="p-8 text-sm text-content" role="status">
      Cargando sesión...
    </div>
  );
}

interface ProtectedRouteProps {
  roles?: UserRole[];
  resource?: PermissionResource;
  action?: PermissionAction;
}

export function ProtectedRoute({ roles, resource, action = "view" }: ProtectedRouteProps) {
  const { authStatus, role } = useAuth();
  const { can } = usePermissions();
  const hasPermission = resource ? can(action, resource) : undefined;
  const decision = decideProtectedRoute(authStatus, role, {
    allowedRoles: roles,
    hasPermission,
  });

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
  const { authStatus, role, roleDefinition } = useAuth();
  const target = resolveHomeRoute(authStatus, role, roleDefinition);
  if (!target) {
    return <SessionLoading />;
  }
  return <Navigate to={target} replace />;
}
