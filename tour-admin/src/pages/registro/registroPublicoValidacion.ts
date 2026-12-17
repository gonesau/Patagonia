import { z } from "zod";
import type { DatosRegistroPublico } from "@/services/registroLinkService";
import { normalizeDui, onlyDigits } from "@/utils/inputMasks";
import { identidadEnlaceSchema, type IdentidadEnlaceValues } from "@/utils/validaciones";

export type CampoRegistro = keyof DatosRegistroPublico;
export type CampoIdentidad = keyof IdentidadEnlaceValues;
export type ErroresRegistro = Partial<Record<CampoRegistro, string>>;

const MENSAJE_TELEFONO = "Escribí 8 dígitos, por ejemplo 7012-3456.";

function esVacio(valor: string | undefined): boolean {
  return !valor || valor.trim().length === 0;
}

function esTelefonoValido(valor: string): boolean {
  return onlyDigits(valor).length === 8;
}

const opcionalTelefono = z
  .string()
  .optional()
  .refine((valor) => esVacio(valor) || esTelefonoValido(valor ?? ""), MENSAJE_TELEFONO);

const reglasPorCampo: Partial<Record<CampoRegistro, z.ZodType<string | undefined>>> = {
  nombre: z.string().trim().min(1, "Escribí tu nombre."),
  apellido: z.string().trim().min(1, "Escribí tu apellido."),
  telefono: z
    .string({ error: "El teléfono es obligatorio para poder contactarte." })
    .trim()
    .min(1, "El teléfono es obligatorio para poder contactarte.")
    .refine(esTelefonoValido, MENSAJE_TELEFONO),
  email: z
    .string()
    .optional()
    .refine(
      (valor) => esVacio(valor) || z.email().safeParse(valor?.trim()).success,
      "Revisá el correo: debe tener el formato nombre@ejemplo.com.",
    ),
  telefonoWhatsapp: opcionalTelefono,
  contactoEmergenciaTel: opcionalTelefono,
  dui: z
    .string()
    .optional()
    .refine((valor) => esVacio(valor) || normalizeDui(valor ?? "").length === 9, "El DUI tiene 9 dígitos, por ejemplo 01234567-8."),
  fechaNacimiento: z
    .string()
    .optional()
    .refine((valor) => esVacio(valor) || new Date(valor ?? "") <= new Date(), "La fecha de nacimiento no puede ser futura."),
};

export function validarCampo(campo: CampoRegistro, valor: string | undefined): string | undefined {
  const regla = reglasPorCampo[campo];
  if (!regla) {
    return undefined;
  }
  const resultado = regla.safeParse(valor);
  return resultado.success ? undefined : resultado.error.issues[0]?.message;
}

export function validarCampos(datos: DatosRegistroPublico, campos: readonly CampoRegistro[]): ErroresRegistro {
  return campos.reduce<ErroresRegistro>((errores, campo) => {
    const mensaje = validarCampo(campo, datos[campo]);
    return mensaje ? { ...errores, [campo]: mensaje } : errores;
  }, {});
}

export type ErroresIdentidad = Partial<Record<CampoIdentidad, string>>;

export function validarIdentidadEnlace(identidad: IdentidadEnlaceValues): ErroresIdentidad {
  const resultado = identidadEnlaceSchema.safeParse(identidad);
  if (resultado.success) {
    return {};
  }
  return resultado.error.issues.reduce<ErroresIdentidad>((errores, issue) => {
    const campo = issue.path[0];
    return isCampoIdentidad(campo) && !errores[campo] ? { ...errores, [campo]: issue.message } : errores;
  }, {});
}

function isCampoIdentidad(campo: unknown): campo is CampoIdentidad {
  return campo === "dui" || campo === "email";
}
