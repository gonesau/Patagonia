import type { FormEventHandler } from "react";
import { CreditCard } from "lucide-react";
import type { UseFormReturn } from "react-hook-form";
import { EntityFormModal } from "@/components/entity/EntityFormModal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { MultiSelectChips, type MultiSelectOption } from "@/components/ui/MultiSelectChips";
import { Select } from "@/components/ui/Select";
import { getEstadoTour } from "@/types/estadoTour.types";
import type { TourOcurrencia, TourPlantilla } from "@/types/tour.types";
import type { Transporte } from "@/types/transporte.types";
import type { TourFormValues } from "@/utils/validaciones";

interface TourFormModalProps {
  isOpen: boolean;
  selectedTourToEdit: TourOcurrencia | null;
  form: UseFormReturn<TourFormValues>;
  plantillas: TourPlantilla[];
  guiaOptions: MultiSelectOption[];
  selectedGuideIds: string[];
  transporteOptions: Transporte[];
  capacidadAdvertencia: string | null;
  onClose: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onRequestToggleCancel: (tour: TourOcurrencia) => void;
  errorMessage?: string | null;
}

export function TourFormModal({
  isOpen,
  selectedTourToEdit,
  form,
  plantillas,
  guiaOptions,
  selectedGuideIds,
  transporteOptions,
  capacidadAdvertencia,
  onClose,
  onSubmit,
  onRequestToggleCancel,
  errorMessage = null,
}: TourFormModalProps) {
  const isEditing = Boolean(selectedTourToEdit);

  return (
    <EntityFormModal
      isOpen={isOpen}
      title={isEditing ? "Editar tour" : "Agregar tour"}
      errorMessage={errorMessage}
      isSubmitting={form.formState.isSubmitting}
      submitLabel={isEditing ? "Actualizar tour" : "Guardar tour"}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <div className="grid gap-3 md:grid-cols-2">
        <Select
          isRequired
          label="Plantilla"
          options={plantillas.map((item) => ({ value: item.id, label: item.nombre }))}
          placeholderOption="Selecciona una plantilla"
          {...form.register("plantillaId")}
          error={form.formState.errors.plantillaId?.message}
        />
        <Input isRequired label="Nombre del tour" {...form.register("nombre")} error={form.formState.errors.nombre?.message} />
        <div>
          <MultiSelectChips
            emptyMessage="Sin guías que coincidan con la búsqueda."
            error={form.formState.errors.guiaIds?.message}
            isRequired
            label="Guías"
            onChange={(ids) => {
              form.setValue("guiaIds", ids, { shouldDirty: true, shouldValidate: true });
              form.setValue("guiaId", ids[0] ?? "", { shouldDirty: true, shouldValidate: true });
            }}
            options={guiaOptions}
            placeholder="Buscar por nombre o apellido..."
            value={selectedGuideIds}
          />
          <input type="hidden" {...form.register("guiaId")} />
        </div>
        <div className="flex flex-col gap-1">
          <Select
            label="Transporte"
            options={transporteOptions.map((item) => ({
              value: item.id,
              label: `${item.placa} — ${item.empresa} (cap. ${item.capacidad})`,
            }))}
            placeholderOption="Sin asignar"
            {...form.register("transporteId")}
            error={form.formState.errors.transporteId?.message}
          />
          {capacidadAdvertencia ? (
            <p className="text-xs font-medium text-signal-warning" role="status">
              {capacidadAdvertencia}
            </p>
          ) : null}
        </div>
        <div aria-labelledby="tour-estado-label" className="flex flex-col gap-1 text-sm" role="group">
          <span className="font-medium" id="tour-estado-label">
            Estado
          </span>
          {selectedTourToEdit ? (
            <div className="flex flex-col gap-3 rounded-md border border-separator bg-card-muted px-3 py-2 sm:flex-row sm:items-center">
              <p className="flex-1 text-sm text-content">
                El estado no se edita aquí: es Programado (aún no inicia), En curso (entre inicio y fin), Realizado
                (ya pasó la fecha de fin) o Cancelado (marcado manualmente).{" "}
                {selectedTourToEdit.cancelado
                  ? "Este tour está cancelado."
                  : `Estado actual: ${getEstadoTour(selectedTourToEdit.estado).nombre}.`}
              </p>
              <Button
                type="button"
                variant={selectedTourToEdit.cancelado ? "ghost" : "danger"}
                onClick={() => onRequestToggleCancel(selectedTourToEdit)}
              >
                {selectedTourToEdit.cancelado ? "Revertir cancelación" : "Cancelar tour"}
              </Button>
            </div>
          ) : (
            <p className="rounded-md border border-separator bg-card-muted px-3 py-2 text-sm text-content-secondary">
              Al guardar, el estado será Programado, En curso o Realizado según la fecha y hora actuales
              respecto al inicio y fin del tour. Cancelado solo si cancelás el tour después.
            </p>
          )}
        </div>
        <Input isRequired label="Punto de encuentro" {...form.register("puntoEncuentro")} error={form.formState.errors.puntoEncuentro?.message} />
        <Input
          isRequired
          label="Fecha y hora de inicio"
          type="datetime-local"
          {...form.register("fechaInicio")}
          error={form.formState.errors.fechaInicio?.message}
        />
        <Input
          isRequired
          label="Fecha y hora de fin"
          type="datetime-local"
          {...form.register("fechaFin")}
          error={form.formState.errors.fechaFin?.message}
        />
        <Input
          isRequired
          label="Cupo máximo"
          type="number"
          inputMode="numeric"
          min={1}
          {...form.register("cupoMaximo", { valueAsNumber: true })}
          error={form.formState.errors.cupoMaximo?.message}
        />
        <Input
          isRequired
          label="Cupo mínimo"
          type="number"
          inputMode="numeric"
          min={0}
          {...form.register("cupoMinimo", { valueAsNumber: true })}
          error={form.formState.errors.cupoMinimo?.message}
        />
        <Input
          isRequired
          label="Precio de venta (USD)"
          type="number"
          inputMode="decimal"
          min={0}
          step="0.01"
          {...form.register("precioVenta", { valueAsNumber: true })}
          error={form.formState.errors.precioVenta?.message}
        />
        <Input
          label="Costo transporte (USD)"
          type="number"
          inputMode="decimal"
          min={0}
          step="0.01"
          {...form.register("costoTransporte", { valueAsNumber: true })}
          error={form.formState.errors.costoTransporte?.message}
        />
        <Input
          label="Otros costos extras (USD)"
          type="number"
          inputMode="decimal"
          min={0}
          step="0.01"
          {...form.register("costosExtras", { valueAsNumber: true })}
          error={form.formState.errors.costosExtras?.message}
        />
        <div className="flex items-start gap-2 md:col-span-2">
          <CreditCard aria-hidden="true" className="mt-8 shrink-0 text-accent" size={20} />
          <div className="min-w-0 flex-1">
            <Input
              label="Link de pago Wompi"
              type="url"
              inputMode="url"
              autoComplete="off"
              placeholder="https://checkout.wompi.sv/l/..."
              hint="Opcional. Pegá el link generado en tu panel de Wompi para este viaje; se mostrará al viajero al inscribirse."
              {...form.register("linkPagoWompi")}
              error={form.formState.errors.linkPagoWompi?.message}
            />
          </div>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" {...form.register("recordatoriosAutomaticosHabilitados")} />
        Habilitar recordatorios automáticos (7 y 1 día antes)
      </label>
    </EntityFormModal>
  );
}
