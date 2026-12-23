import { z } from "zod";
import { tourDificultadValues, type TourDificultadValue } from "./dificultad";
import { tourCategoriaValues } from "./tourCategoria";
import { normalizeDui, normalizePhone } from "./inputMasks";
import { MENSAJE_LINK_WOMPI_INVALIDO, esLinkWompiOpcionalValido } from "./linkPago";

export { tourDificultadValues, type TourDificultadValue };

const phoneSchema = z
  .string()
  .refine((value) => normalizePhone(value).length === 8, "Teléfono inválido");

const duiSchema = z
  .string()
  .refine((value) => normalizeDui(value).length === 9, "DUI inválido");

export const TELEFONO_REQUERIDO_MESSAGE = "El teléfono es obligatorio para poder contactar al vago.";

const requiredContactPhoneSchema = z
  .string({ error: TELEFONO_REQUERIDO_MESSAGE })
  .trim()
  .min(1, TELEFONO_REQUERIDO_MESSAGE)
  .refine((value) => isPhoneValue(value), "Teléfono inválido");

function isPhoneValue(value: string | undefined): boolean {
  if (!value || value.trim().length === 0) {
    return true;
  }
  if (/[a-zA-Z@]/.test(value)) {
    return false;
  }
  return normalizePhone(value).length === 8;
}

const optionalPhoneSchema = z
  .string()
  .optional()
  .refine((value) => isPhoneValue(value), "Teléfono inválido");

const optionalDuiSchema = z
  .string()
  .optional()
  .refine((value) => !value || value.trim().length === 0 || normalizeDui(value).length === 9, "DUI inválido");

const optionalEmailSchema = z
  .string()
  .optional()
  .refine((value) => !value || value.trim().length === 0 || z.string().email().safeParse(value).success, "Correo inválido");

export const identidadEnlaceSchema = z.object({
  dui: z
    .string()
    .trim()
    .min(1, "Escribí tu DUI.")
    .refine((value) => normalizeDui(value).length === 9, "El DUI tiene 9 dígitos, por ejemplo 01234567-8."),
  email: z
    .string()
    .trim()
    .min(1, "Escribí tu correo.")
    .email("Revisá el correo: debe tener el formato nombre@ejemplo.com."),
});
export type IdentidadEnlaceValues = z.infer<typeof identidadEnlaceSchema>;

export const vagoFormSchema = z.object({
  nombre: z.string().min(1, "Nombre requerido"),
  apellido: z.string().min(1, "Apellido requerido"),
  email: optionalEmailSchema,
  telefono: requiredContactPhoneSchema,
  telefonoWhatsapp: optionalPhoneSchema,
  dui: optionalDuiSchema,
  genero: z.string().optional(),
  fechaNacimiento: z.string().optional(),
  contactoEmergenciaNombre: z.string().optional(),
  contactoEmergenciaRelacionId: z.string().optional(),
  contactoEmergenciaRelacion: z.string().optional(),
  contactoEmergenciaTel: optionalPhoneSchema,
  nivelExperienciaId: z.string().optional(),
  nivelExperiencia: z.string().optional(),
  restriccionesMedicas: z.string().optional(),
  notasInternas: z.string().optional(),
});

export type VagoFormValues = z.infer<typeof vagoFormSchema>;

export const guiaFormSchema = z.object({
  nombre: z.string().min(1, "Nombre requerido"),
  apellido: z.string().min(1, "Apellido requerido"),
  dui: duiSchema,
  email: z.string().email("Correo inválido"),
  telefono: phoneSchema,
  estado: z.string().min(1, "Estado requerido"),
  especialidad: z.string().optional(),
  grupoSanguineo: z.string().optional(),
  alergias: z.string().optional(),
  condicionesMedicas: z.string().optional(),
  contactoEmergenciaNombre: z.string().min(1, "Contacto requerido"),
  contactoEmergenciaTel: phoneSchema,
});
export type GuiaFormValues = z.infer<typeof guiaFormSchema>;

export const transporteFormSchema = z.object({
  tipoVehiculoId: z.string().min(1, "Tipo de vehículo requerido"),
  tipoVehiculoNombreSnapshot: z.string().min(1, "Tipo de vehículo requerido"),
  empresa: z.string().min(1, "Empresa requerida"),
  motorista: z.string().min(1, "Motorista requerido"),
  telefonoMotorista: z.string().optional(),
  marca: z.string().min(1, "Marca requerida"),
  modelo: z.string().min(1, "Modelo requerido"),
  anio: z.preprocess((val) => {
    if (val === "" || val === undefined || val === null) {
      return undefined;
    }
    const n = Number(val);
    return Number.isNaN(n) ? undefined : n;
  }, z.number().min(1950).max(2100).optional()),
  placa: z.string().min(5, "Placa requerida"),
  capacidad: z.number().min(1, "Capacidad inválida"),
  activo: z.boolean(),
});
export type TransporteFormValues = z.infer<typeof transporteFormSchema>;

const optionalNonNegativeNumber = z.preprocess((val) => {
  if (val === "" || val === undefined || val === null) {
    return undefined;
  }
  const n = Number(val);
  return Number.isNaN(n) ? undefined : n;
}, z.number().min(0).optional());

const tourDificultadStrings: readonly string[] = tourDificultadValues;
const tourCategoriaStrings: readonly string[] = tourCategoriaValues;

export const plantillaFormSchema = z.object({
  nombre: z.string().min(1, "Nombre requerido"),
  descripcion: z.string().min(1, "Descripción requerida"),
  categoria: z
    .string()
    .min(1, "Categoría requerida")
    .refine((value: string) => tourCategoriaStrings.includes(value), {
      message: "Categoría inválida",
    }),
  dificultad: z
    .string()
    .min(1, "Dificultad requerida")
    .refine((value: string) => tourDificultadStrings.includes(value), {
      message: "Dificultad inválida",
    }),
  dificultadId: z.string().optional(),
  distanciaKm: optionalNonNegativeNumber,
  elevacionM: optionalNonNegativeNumber,
  alturaMaximaMsnm: optionalNonNegativeNumber,
  terrenos: z.array(z.string().min(1)).default([]),
  wikiloc: z
    .string()
    .optional()
    .refine(
      (value) => {
        if (!value || value.trim().length === 0) {
          return true;
        }
        try {
          return new URL(value.trim()).protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "El enlace de Wikiloc debe iniciar con https://" },
    ),
  equipoRecomendado: z.string().optional(),
  queLlevar: z.string().optional(),
  itinerarioTipo: z
    .array(
      z.object({
        hora: z.string(),
        actividad: z.string(),
      }),
    )
    .optional()
    .default([]),
  itinerarioTipoLegacy: z.string().optional(),
  serviciosExtras: z.string().optional(),
  politicaCancelacion: z.string().optional(),
  tiempoEstimado: z.string().optional(),
  precioBase: z.number().min(0, "Precio inválido"),
  activa: z.boolean(),
});
export type PlantillaFormValues = z.infer<typeof plantillaFormSchema>;

export const terrenoFormSchema = z.object({
  nombre: z.string().min(1, "Nombre requerido"),
  descripcion: z.string().optional().default(""),
  factor: z.preprocess((val) => {
    if (val === "" || val === undefined || val === null) {
      return undefined;
    }
    const n = Number(val);
    return Number.isNaN(n) ? undefined : n;
  }, z.number().min(1, "Factor mínimo 1.0").max(2, "Factor máximo 2.0")),
});
export type TerrenoFormValues = z.infer<typeof terrenoFormSchema>;

export const tourFormSchema = z
  .object({
    plantillaId: z.string().min(1, "Plantilla requerida"),
    nombre: z.string().min(1, "Nombre requerido"),
    guiaId: z.string().optional(),
    guiaIds: z.array(z.string().min(1)).min(1, "Selecciona al menos un guía"),
    fechaInicio: z.string().min(1, "Fecha de inicio requerida"),
    fechaFin: z.string().min(1, "Fecha de fin requerida"),
    cupoMaximo: z.number().min(1, "Cupo inválido"),
    cupoMinimo: z.number().min(1, "Cupo inválido"),
    precioVenta: z.number().min(0, "Precio inválido"),
    puntoEncuentro: z.string().min(1, "Punto de encuentro requerido"),
    transporteId: z.string().optional(),
    costoTransporte: z.number().min(0).optional(),
    costosExtras: z.number().min(0).optional(),
    linkPagoWompi: z
      .string()
      .optional()
      .refine((value) => esLinkWompiOpcionalValido(value), { message: MENSAJE_LINK_WOMPI_INVALIDO }),
    recordatoriosAutomaticosHabilitados: z.boolean().optional(),
  })
  .superRefine((values, ctx) => {
    const inicio = new Date(values.fechaInicio);
    const fin = new Date(values.fechaFin);
    if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime())) {
      return;
    }
    if (fin < inicio) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fechaFin"],
        message: "La fecha de fin debe ser igual o posterior a la fecha de inicio.",
      });
    }
  });
export type TourFormValues = z.infer<typeof tourFormSchema>;
