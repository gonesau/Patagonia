import type { FormEventHandler, ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import { EntityFormModal } from "@/components/entity/EntityFormModal";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import type { EstadoGuia } from "@/types/estadoGuia.types";
import { formatDui, formatPhone } from "@/utils/inputMasks";
import type { GuiaFormValues } from "@/utils/validaciones";

interface GuiaFormModalProps {
  isOpen: boolean;
  isEditing: boolean;
  form: UseFormReturn<GuiaFormValues>;
  estadosGuia: EstadoGuia[];
  onClose: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  errorMessage?: string | null;
  children?: ReactNode;
}

export function GuiaFormModal({
  isOpen,
  isEditing,
  form,
  estadosGuia,
  onClose,
  onSubmit,
  errorMessage = null,
  children,
}: GuiaFormModalProps) {
  return (
    <EntityFormModal
      isOpen={isOpen}
      title={isEditing ? "Editar guía" : "Agregar guía"}
      errorMessage={errorMessage}
      isSubmitting={form.formState.isSubmitting}
      submitLabel={isEditing ? "Actualizar guía" : "Guardar guía"}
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
          hint="Formato 00000000-0"
          inputMode="numeric"
          isRequired
          label="DUI"
          mask={formatDui}
          {...form.register("dui")}
          error={form.formState.errors.dui?.message}
        />
        <Input
          autoComplete="email"
          inputMode="email"
          isRequired
          label="Correo"
          type="email"
          {...form.register("email")}
          error={form.formState.errors.email?.message}
        />
        <Input
          autoComplete="tel"
          inputMode="tel"
          isRequired
          label="Teléfono"
          mask={formatPhone}
          type="tel"
          {...form.register("telefono")}
          error={form.formState.errors.telefono?.message}
        />
        <Input label="Especialidad" {...form.register("especialidad")} />
        <Input label="Grupo sanguíneo" {...form.register("grupoSanguineo")} />
        <div className="md:col-span-2">
          <Textarea label="Alergias" rows={2} {...form.register("alergias")} />
        </div>
        <div className="md:col-span-2">
          <Textarea label="Condiciones médicas" rows={2} {...form.register("condicionesMedicas")} />
        </div>
        <Input
          isRequired
          label="Contacto emergencia"
          {...form.register("contactoEmergenciaNombre")}
          error={form.formState.errors.contactoEmergenciaNombre?.message}
        />
        <Input
          inputMode="tel"
          isRequired
          label="Tel. emergencia"
          mask={formatPhone}
          type="tel"
          {...form.register("contactoEmergenciaTel")}
          error={form.formState.errors.contactoEmergenciaTel?.message}
        />
        <Select
          isRequired
          label="Estado"
          options={estadosGuia.map((item) => ({ value: item.nombre, label: item.nombre }))}
          placeholderOption="Selecciona estado"
          {...form.register("estado")}
          error={form.formState.errors.estado?.message}
        />
      </div>
      {children}
    </EntityFormModal>
  );
}
