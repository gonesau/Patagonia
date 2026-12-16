import type { FormEventHandler } from "react";
import type { UseFormReturn } from "react-hook-form";
import { EntityFormModal } from "@/components/entity/EntityFormModal";
import { Input } from "@/components/ui/Input";
import { Select, type SelectOption } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import type { NivelExperiencia } from "@/types/nivelExperiencia.types";
import type { RelacionEmergencia } from "@/types/relacionEmergencia.types";
import { formatDui, formatPhone } from "@/utils/inputMasks";
import type { VagoFormValues } from "@/utils/validaciones";

const GENERO_OPTIONS: SelectOption[] = [
  { value: "masculino", label: "Masculino" },
  { value: "femenino", label: "Femenino" },
  { value: "otro", label: "Otro" },
];

interface VagoFormModalProps {
  isOpen: boolean;
  isEditing: boolean;
  form: UseFormReturn<VagoFormValues>;
  relacionesEmergencia: RelacionEmergencia[];
  nivelesExperiencia: NivelExperiencia[];
  selectedRelationId: string;
  selectedExperienceId: string;
  onClose: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  errorMessage?: string | null;
}

export function VagoFormModal({
  isOpen,
  isEditing,
  form,
  relacionesEmergencia,
  nivelesExperiencia,
  selectedRelationId,
  selectedExperienceId,
  onClose,
  onSubmit,
  errorMessage = null,
}: VagoFormModalProps) {
  return (
    <EntityFormModal
      isOpen={isOpen}
      title={isEditing ? "Editar vago" : "Agregar vago"}
      errorMessage={errorMessage}
      isSubmitting={form.formState.isSubmitting}
      submitLabel={isEditing ? "Actualizar vago" : "Guardar vago"}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <div className="grid gap-3 md:grid-cols-2">
        <Input
          autoComplete="given-name"
          isRequired
          label="Nombre"
          {...form.register("nombre")}
          error={form.formState.errors.nombre?.message}
        />
        <Input
          autoComplete="family-name"
          isRequired
          label="Apellido"
          {...form.register("apellido")}
          error={form.formState.errors.apellido?.message}
        />
        <Input
          label="Correo (opcional)"
          type="email"
          inputMode="email"
          autoComplete="email"
          {...form.register("email")}
          error={form.formState.errors.email?.message}
        />
        <Input
          isRequired
          label="Teléfono"
          hint="8 dígitos, por ejemplo 7012-3456"
          type="tel"
          inputMode="tel"
          mask={formatPhone}
          {...form.register("telefono")}
          error={form.formState.errors.telefono?.message}
        />
        <Input
          label="WhatsApp (opcional)"
          type="tel"
          inputMode="tel"
          mask={formatPhone}
          {...form.register("telefonoWhatsapp")}
          error={form.formState.errors.telefonoWhatsapp?.message}
        />
        <Input
          hint="Formato 00000000-0"
          inputMode="numeric"
          label="DUI (opcional)"
          mask={formatDui}
          {...form.register("dui")}
          error={form.formState.errors.dui?.message}
        />
        <Select label="Género (opcional)" options={GENERO_OPTIONS} placeholderOption="Seleccionar..." {...form.register("genero")} />
        <Input autoComplete="bday" label="Fecha de nacimiento" type="date" {...form.register("fechaNacimiento")} />
        <Input
          label="Contacto de emergencia (opcional)"
          {...form.register("contactoEmergenciaNombre")}
          error={form.formState.errors.contactoEmergenciaNombre?.message}
        />
        <input type="hidden" {...form.register("contactoEmergenciaRelacion")} />
        <Select
          label="Relación contacto emergencia (opcional)"
          options={relacionesEmergencia.map((item) => ({ value: item.id, label: item.nombre }))}
          placeholderOption="Selecciona una relación"
          value={selectedRelationId}
          onChange={(event) => {
            const selected = relacionesEmergencia.find((item) => item.id === event.target.value);
            form.setValue("contactoEmergenciaRelacionId", event.target.value);
            form.setValue("contactoEmergenciaRelacion", selected?.nombre ?? "");
          }}
        />
        <Input
          inputMode="tel"
          label="Teléfono emergencia (opcional)"
          mask={formatPhone}
          type="tel"
          {...form.register("contactoEmergenciaTel")}
          error={form.formState.errors.contactoEmergenciaTel?.message}
        />
        <Select
          label="Nivel de experiencia (opcional)"
          options={nivelesExperiencia.map((item) => ({ value: item.id, label: item.nombre }))}
          placeholderOption="Selecciona un nivel"
          value={selectedExperienceId}
          onChange={(event) => {
            const selected = nivelesExperiencia.find((item) => item.id === event.target.value);
            form.setValue("nivelExperienciaId", event.target.value);
            form.setValue("nivelExperiencia", selected?.nombre ?? "");
          }}
        />
        <div className="md:col-span-2">
          <Textarea label="Restricciones médicas o físicas" {...form.register("restriccionesMedicas")} />
        </div>
        <div className="md:col-span-2">
          <Textarea label="Notas internas" {...form.register("notasInternas")} />
        </div>
      </div>
    </EntityFormModal>
  );
}
