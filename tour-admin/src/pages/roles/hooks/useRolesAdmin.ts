import { useCallback, useEffect, useState } from "react";
import type { Role, RoleInput } from "@/domain/roles";
import { rolesAdminService } from "@/services/rolesAdminService";
import { rolesRepository } from "@/services/rolesRepository";
import { toServiceErrorMessage } from "@/services/serviceErrors";
import { notify } from "@/services/notify";

interface UseRolesAdminResult {
  roles: Role[];
  isLoading: boolean;
  isSubmitting: boolean;
  errorMessage: string | null;
  reload: () => Promise<void>;
  saveRole: (input: RoleInput) => Promise<boolean>;
  deleteRole: (roleId: string) => Promise<boolean>;
  seedDefaults: () => Promise<boolean>;
}

export function useRolesAdmin(): UseRolesAdminResult {
  const [roles, setRoles] = useState<Role[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const data = await rolesRepository.listAll();
    setRoles(data);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          setIsLoading(true);
          setErrorMessage(null);
          await reload();
        } catch (error) {
          setErrorMessage(toServiceErrorMessage(error));
        } finally {
          setIsLoading(false);
        }
      })();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [reload]);

  const wrap = async (callback: () => Promise<void>, successMessage: string): Promise<boolean> => {
    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      await callback();
      await reload();
      notify.success(successMessage);
      return true;
    } catch (error) {
      const message = toServiceErrorMessage(error);
      setErrorMessage(message);
      notify.error(message);
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    roles,
    isLoading,
    isSubmitting,
    errorMessage,
    reload,
    saveRole: (input) => wrap(() => rolesAdminService.saveRole(input).then(() => undefined), "Rol guardado."),
    deleteRole: (roleId) =>
      wrap(() => rolesAdminService.deleteRole(roleId), "Rol eliminado."),
    seedDefaults: () =>
      wrap(async () => {
        await rolesAdminService.seedDefaultRoles();
      }, "Catálogo de roles sincronizado."),
  };
}
