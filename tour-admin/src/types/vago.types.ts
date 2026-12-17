import type { SoftDeleteFields } from "./softDelete.types";

export interface Vago extends SoftDeleteFields {
  id: string;
  nombre: string;
  apellido: string;
  email?: string;
  telefono?: string;
  telefonoWhatsapp?: string;
  dui?: string;
  genero?: string;
  fechaNacimiento?: Date;
  contactoEmergenciaNombre?: string;
  contactoEmergenciaRelacionId?: string;
  contactoEmergenciaRelacion?: string;
  contactoEmergenciaTel?: string;
  nivelExperienciaId?: string;
  nivelExperiencia?: string;
  restriccionesMedicas?: string;
  notasInternas?: string;
  activo: boolean;
  creadoEn: Date;
  creadoPor: string;
  searchPrefixes?: string[];
  /** Derived by Cloud Functions from active inscripciones; clients can read it but never write it. */
  guiaIdsConAcceso?: string[];
  duiNormalizado?: string;
  emailNormalizado?: string;
  telefonoNormalizado?: string;
  telefonoWhatsappNormalizado?: string;
}
