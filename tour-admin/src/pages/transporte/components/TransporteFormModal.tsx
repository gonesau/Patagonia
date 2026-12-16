import type { FormEventHandler } from "react";
import type { UseFormReturn } from "react-hook-form";
import { EntityFormModal } from "@/components/entity/EntityFormModal";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import type { TipoVehiculo } from "@/types/tipoVehiculo.types";
import { formatPhone, formatPlate } from "@/utils/inputMasks";
import type { TransporteFormValues } from "@/utils/validaciones";

interface TransporteFormModalProps {
  isOpen: boolean;
  isEditing: boolean;
  form: UseFormReturn<TransporteFormValues>;
  tiposVehiculo: TipoVehiculo[];
  selectedVehicleTypeId: string;
  onClose: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  errorMessage?: string | null;
}

export function TransporteFormModal({
  isOpen,
  isEditing,
  form,
  tiposVehiculo,
  selectedVehicleTypeId,
  onClose,
  onSubmit,
  errorMessage = null,
}: TransporteFormModalProps) {
  return (
    <EntityFormModal
      isOpen={isOpen}
      title={isEditing ? "Editar unidad" : "Agregar unidad"}
      errorMessage={errorMessage}
      isSubmitting={form.formState.isSubmitting}
      submitLabel={isEditing ? "Actualizar unidad" : "Guardar unidad"}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <div className="grid gap-3 md:grid-cols-2">
        <Input isRequired label="Empresa" {...form.register("empresa")} error={form.formState.errors.empresa?.message} />
        <Select
          isRequired
          label="Tipo de vehículo"
          options={tiposVehiculo.map((item) => ({ value: item.id, label: item.nombre }))}
          placeholderOption="Selecciona tipo"
          value={selectedVehicleTypeId}
          onChange={(event) => {
            const selected = tiposVehiculo.find((item) => item.id === event.target.value);
            form.setValue("tipoVehiculoId", event.target.value, { shouldDirty: true, shouldValidate: true });
            form.setValue("tipoVehiculoNombreSnapshot", selected?.nombre ?? "", { shouldDirty: true });
          }}
          error={form.formState.errors.tipoVehiculoId?.message}
        />
        <input type="hidden" {...form.register("tipoVehiculoNombreSnapshot")} />
        <Input isRequired label="Motorista" {...form.register("motorista")} error={form.formState.errors.motorista?.message} />
        <Input
          inputMode="tel"
          label="Teléfono motorista"
          mask={formatPhone}
          type="tel"
          {...form.register("telefonoMotorista")}
          error={form.formState.errors.telefonoMotorista?.message}
        />
        <Input isRequired label="Marca" {...form.register("marca")} error={form.formState.errors.marca?.message} />
        <Input isRequired label="Modelo" {...form.register("modelo")} error={form.formState.errors.modelo?.message} />
        <Input isRequired label="Placa" mask={formatPlate} {...form.register("placa")} error={form.formState.errors.placa?.message} />
        <Input
          inputMode="numeric"
          isRequired
          label="Año"
          type="number"
          {...form.register("anio", { valueAsNumber: true })}
          error={form.formState.errors.anio?.message}
        />
        <Input
          inputMode="numeric"
          isRequired
          label="Capacidad"
          min={1}
          type="number"
          {...form.register("capacidad", { valueAsNumber: true })}
          error={form.formState.errors.capacidad?.message}
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" {...form.register("activo")} />
        Unidad activa
      </label>
    </EntityFormModal>
  );
}
