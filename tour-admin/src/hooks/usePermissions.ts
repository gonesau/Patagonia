import { useMemo } from "react";
import { useAuth } from "@/hooks/useAuth";
import {
  can as canOnRole,
  canViewFinancial,
  isResourceReadOnly,
  type PermissionAction,
  type PermissionResource,
} from "@/domain/roles";
import { can as legacyCan, getDefaultRoute } from "@/auth/permissions";

interface UsePermissionsResult {
  can: (action: PermissionAction | "manage" | "viewFinancial", resource: PermissionResource) => boolean;
  canViewFinancial: boolean;
  isReadOnly: (resource: PermissionResource) => boolean;
  homeRoute: string;
  restrictsAssignedTours: boolean;
}

export function usePermissions(): UsePermissionsResult {
  const { role, roleDefinition } = useAuth();

  return useMemo<UsePermissionsResult>(() => {
    const definition = roleDefinition;
    return {
      can: (action, resource) => {
        if (definition) {
          if (action === "viewFinancial") {
            return canViewFinancial(definition);
          }
          if (action === "manage") {
            return (
              canOnRole(definition, "create", resource) ||
              canOnRole(definition, "update", resource) ||
              canOnRole(definition, "delete", resource)
            );
          }
          return canOnRole(definition, action, resource);
        }
        return legacyCan(role, action, resource);
      },
      canViewFinancial: definition ? canViewFinancial(definition) : legacyCan(role, "viewFinancial", "tours"),
      isReadOnly: (resource) =>
        definition
          ? isResourceReadOnly(definition, resource)
          : legacyCan(role, "view", resource) && !legacyCan(role, "manage", resource),
      homeRoute: getDefaultRoute(definition ?? role),
      restrictsAssignedTours: Boolean(definition?.restringeToursAsignados ?? role === "guia"),
    };
  }, [role, roleDefinition]);
}
