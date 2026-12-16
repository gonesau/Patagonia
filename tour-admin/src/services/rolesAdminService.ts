import { httpsCallable } from "firebase/functions";
import type { RoleInput } from "@/domain/roles";
import { getFirebaseFunctions } from "./firebase";

export const rolesAdminService = {
  async saveRole(payload: RoleInput): Promise<{ id: string }> {
    const callable = httpsCallable(getFirebaseFunctions(), "saveRole");
    const result = await callable(payload);
    return result.data as { id: string };
  },

  async deleteRole(roleId: string): Promise<void> {
    const callable = httpsCallable(getFirebaseFunctions(), "deleteRole");
    await callable({ id: roleId });
  },

  async seedDefaultRoles(): Promise<{ created: number; updated: number }> {
    const callable = httpsCallable(getFirebaseFunctions(), "seedDefaultRoles");
    const result = await callable({});
    return result.data as { created: number; updated: number };
  },
};
