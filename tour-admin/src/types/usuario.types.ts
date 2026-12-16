import type { SoftDeleteFields } from "./softDelete.types";
import type { SystemRoleId } from "@/domain/roles";

/** Role document id in `roles/{roleId}`. System seeds: admin | guia | operador. */
export type UserRole = string;

export type { SystemRoleId };

export interface UsuarioSistema extends SoftDeleteFields {
  id: string;
  email: string;
  nombre: string;
  rol: UserRole;
  guiaId?: string;
  activo: boolean;
  invitacionPendiente?: boolean;
  ultimoAcceso?: Date;
  creadoEn: Date;
  actualizadoEn?: Date;
}
