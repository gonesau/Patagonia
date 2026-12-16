import type { HTMLAttributes } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select, type SelectOption } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import type { DatosRegistroPublico } from "@/services/registroLinkService";
import { formatDui, formatPhone } from "@/utils/inputMasks";
import type { CampoRegistro, ErroresRegistro } from "../registroPublicoValidacion";

type TipoControl = "input" | "select" | "textarea";

interface CampoConfig {
  campo: CampoRegistro;
  label: string;
  control?: TipoControl;
  type?: string;
  hint?: string;
  isRequired?: boolean;
  mask?: (value: string) => string;
  autoComplete?: string;
  inputMode?: HTMLAttributes<HTMLInputElement>["inputMode"];
}

interface SeccionConfig {
  titulo: string;
  descripcion: string;
  campos: CampoConfig[];
}

const OPCIONES_GENERO: SelectOption[] = [
  { value: "masculino", label: "Masculino" },
  { value: "femenino", label: "Femenino" },
  { value: "otro", label: "Otro" },
];

const TELEFONO_HINT = "8 dígitos, por ejemplo 7012-3456";

const SECCIONES: SeccionConfig[] = [
  {
    titulo: "Datos personales",
    descripcion: "Así te identificamos en la lista del tour.",
    campos: [
      { campo: "nombre", label: "Nombre", isRequired: true, autoComplete: "given-name" },
      { campo: "apellido", label: "Apellido", isRequired: true, autoComplete: "family-name" },
      { campo: "dui", label: "DUI (opcional)", mask: formatDui, hint: "9 dígitos, por ejemplo 01234567-8", inputMode: "numeric" },
      { campo: "fechaNacimiento", label: "Fecha de nacimiento (opcional)", type: "date", autoComplete: "bday" },
      { campo: "genero", label: "Género (opcional)", control: "select" },
    ],
  },
  {
    titulo: "Contacto",
    descripcion: "Te escribimos por aquí para coordinar el pago y la salida.",
    campos: [
      { campo: "telefono", label: "Teléfono", isRequired: true, mask: formatPhone, hint: TELEFONO_HINT, type: "tel", autoComplete: "tel-national", inputMode: "numeric" },
      { campo: "telefonoWhatsapp", label: "WhatsApp (opcional)", mask: formatPhone, hint: "Solo si es distinto al teléfono", type: "tel", inputMode: "numeric" },
      { campo: "email", label: "Correo (opcional)", type: "email", autoComplete: "email", inputMode: "email" },
    ],
  },
  {
    titulo: "En caso de emergencia",
    descripcion: "Solo lo usamos si algo pasa durante el tour.",
    campos: [
      { campo: "contactoEmergenciaNombre", label: "Nombre del contacto (opcional)" },
      { campo: "contactoEmergenciaRelacion", label: "Relación (opcional)", hint: "Por ejemplo: madre, pareja, amigo" },
      { campo: "contactoEmergenciaTel", label: "Teléfono del contacto (opcional)", mask: formatPhone, hint: TELEFONO_HINT, type: "tel", inputMode: "numeric" },
    ],
  },
  {
    titulo: "Salud",
    descripcion: "Nos ayuda a preparar el recorrido para que lo disfrutes con seguridad.",
    campos: [
      {
        campo: "restriccionesMedicas",
        label: "Restricciones médicas o físicas (opcional)",
        control: "textarea",
        hint: "Alergias, lesiones, medicamentos o cualquier cosa que el guía deba saber",
      },
    ],
  },
];

interface PasoFormularioProps {
  datos: DatosRegistroPublico;
  errores: ErroresRegistro;
  camposVisibles: readonly CampoRegistro[];
  isCompletingProfile: boolean;
  isSubmitting: boolean;
  onFieldChange: (campo: CampoRegistro, valor: string) => void;
  onFieldBlur: (campo: CampoRegistro) => void;
  onSubmit: () => void;
  onBack: () => void;
}

export function PasoFormulario({
  datos,
  errores,
  camposVisibles,
  isCompletingProfile,
  isSubmitting,
  onFieldChange,
  onFieldBlur,
  onSubmit,
  onBack,
}: PasoFormularioProps) {
  const seccionesVisibles = SECCIONES.map((seccion) => ({
    ...seccion,
    campos: seccion.campos.filter((config) => camposVisibles.includes(config.campo)),
  })).filter((seccion) => seccion.campos.length > 0);

  const renderCampo = (config: CampoConfig) => {
    const comunes = {
      error: errores[config.campo],
      hint: config.hint,
      isRequired: config.isRequired,
      label: config.label,
      onBlur: () => onFieldBlur(config.campo),
      value: datos[config.campo] ?? "",
    };
    if (config.control === "select") {
      return (
        <Select
          {...comunes}
          key={config.campo}
          onChange={(event) => onFieldChange(config.campo, event.target.value)}
          options={OPCIONES_GENERO}
          placeholderOption="Prefiero no decirlo"
        />
      );
    }
    if (config.control === "textarea") {
      return <Textarea {...comunes} key={config.campo} onChange={(event) => onFieldChange(config.campo, event.target.value)} />;
    }
    return (
      <Input
        {...comunes}
        autoComplete={config.autoComplete}
        inputMode={config.inputMode}
        key={config.campo}
        mask={config.mask}
        onChange={(event) => onFieldChange(config.campo, event.target.value)}
        type={config.type ?? "text"}
      />
    );
  };

  return (
    <form
      className="space-y-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="space-y-1">
        <h2 className="font-heading text-lg text-content outline-none" data-registro-step-heading tabIndex={-1}>
          {isCompletingProfile ? "Solo nos faltan unos datos" : "Contanos sobre vos"}
        </h2>
        <p className="text-sm text-content-secondary">
          Los campos con <span aria-hidden="true" className="text-signal-danger">*</span>
          <span className="sr-only">asterisco</span> son obligatorios. El resto podés dejarlo en blanco.
        </p>
      </div>
      {seccionesVisibles.map((seccion) => (
        <fieldset className="space-y-3" key={seccion.titulo}>
          <legend className="mb-1">
            <span className="block text-sm font-semibold text-content">{seccion.titulo}</span>
            <span className="block text-xs text-content-secondary">{seccion.descripcion}</span>
          </legend>
          {seccion.campos.map(renderCampo)}
        </fieldset>
      ))}
      <div className="flex flex-col-reverse gap-2 border-t border-separator pt-4 sm:flex-row">
        <Button className="sm:flex-1" disabled={isSubmitting} onClick={onBack} type="button" variant="secondary">
          Volver
        </Button>
        <Button className="sm:flex-1" isLoading={isSubmitting} loadingLabel="Enviando inscripción..." type="submit">
          Confirmar inscripción
        </Button>
      </div>
    </form>
  );
}
