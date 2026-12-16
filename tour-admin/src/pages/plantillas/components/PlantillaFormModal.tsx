import type { FormEventHandler } from "react";
import type { UseFormReturn } from "react-hook-form";
import { EntityFormModal } from "@/components/entity/EntityFormModal";
import { ItinerarioTipoEditor } from "@/components/forms/ItinerarioTipoEditor";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import type { Terreno } from "@/types/terreno.types";
import type { TourDificultad } from "@/types/tour.types";
import { OPCIONES_CATEGORIA_TOUR } from "@/utils/tourCategoria";
import {
  OPCIONES_DIFICULTAD_PLANTILLA,
  obtenerEtiquetaDificultad,
  type ResultadoClasificacion,
} from "@/utils/dificultad";
import type { PlantillaFormValues } from "@/utils/validaciones";

interface PlantillaFormModalProps {
  isOpen: boolean;
  isEditing: boolean;
  form: UseFormReturn<PlantillaFormValues>;
  terrenos: Terreno[];
  sugerenciaDificultad: ResultadoClasificacion;
  onAplicarSugerencia: () => void;
  onClose: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  errorMessage?: string | null;
}

export function PlantillaFormModal({
  isOpen,
  isEditing,
  form,
  terrenos,
  sugerenciaDificultad,
  onAplicarSugerencia,
  onClose,
  onSubmit,
  errorMessage = null,
}: PlantillaFormModalProps) {
  return (
    <EntityFormModal
      isOpen={isOpen}
      title={isEditing ? "Editar plantilla" : "Agregar plantilla"}
      errorMessage={errorMessage}
      isSubmitting={form.formState.isSubmitting}
      submitLabel={isEditing ? "Actualizar plantilla" : "Guardar plantilla"}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <Input isRequired label="Nombre" {...form.register("nombre")} error={form.formState.errors.nombre?.message} />
      <Textarea
        isRequired
        label="Descripción"
        rows={4}
        {...form.register("descripcion")}
        error={form.formState.errors.descripcion?.message}
      />
      <Select
        isRequired
        label="Categoría"
        options={OPCIONES_CATEGORIA_TOUR.map((opcion) => ({ value: opcion.clave, label: opcion.etiqueta }))}
        placeholderOption="Selecciona categoría"
        value={form.watch("categoria") ?? ""}
        onChange={(event) => {
          form.setValue("categoria", event.target.value, { shouldDirty: true, shouldValidate: true });
        }}
        error={form.formState.errors.categoria?.message}
      />
      <div className="grid gap-3 md:grid-cols-2">
        <Input
          inputMode="decimal"
          label="Distancia (km)"
          min={0}
          type="number"
          step="0.1"
          {...form.register("distanciaKm", { valueAsNumber: true })}
          error={form.formState.errors.distanciaKm?.message}
        />
        <Input label="Tiempo estimado" placeholder="Ej. 6 horas" {...form.register("tiempoEstimado")} />
        <Input
          inputMode="numeric"
          label="Elevación acumulada (m)"
          min={0}
          type="number"
          {...form.register("elevacionM", { valueAsNumber: true })}
          error={form.formState.errors.elevacionM?.message}
        />
        <Input
          inputMode="numeric"
          label="Altura máxima (msnm)"
          min={0}
          type="number"
          {...form.register("alturaMaximaMsnm", { valueAsNumber: true })}
          error={form.formState.errors.alturaMaximaMsnm?.message}
        />
        <Input
          isRequired
          label="Precio base (USD)"
          type="number"
          inputMode="decimal"
          min={0}
          step="0.01"
          {...form.register("precioBase", { valueAsNumber: true })}
          error={form.formState.errors.precioBase?.message}
        />
        <fieldset className="md:col-span-2 rounded-md border border-separator p-3">
          <legend className="px-1 text-sm font-medium text-content">Tipo de terreno</legend>
          <p className="mb-2 text-xs text-content-secondary">
            Selecciona uno o varios terrenos; el sistema utilizará el factor más exigente para calcular la dificultad.
          </p>
          {terrenos.length === 0 ? (
            <p className="text-xs text-content-secondary">No hay terrenos activos en el catálogo. Configúralos en Administración.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {terrenos.map((terreno) => (
                <label key={terreno.id} className="flex items-start gap-2 text-sm">
                  <input type="checkbox" value={terreno.id} className="mt-1" {...form.register("terrenos")} />
                  <span>
                    <span className="font-medium">{terreno.nombre}</span>
                    {terreno.descripcion ? (
                      <span className="block text-xs text-content-secondary">{terreno.descripcion}</span>
                    ) : null}
                  </span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <div className="md:col-span-2 rounded-md border border-dashed border-accent/40 bg-accent/5 p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs uppercase tracking-wide text-content-secondary">Clasificación sugerida automática</p>
              <p className="font-medium text-content">
                {obtenerEtiquetaDificultad(sugerenciaDificultad.dificultad)}{" "}
                <span className="text-xs text-content-secondary">(clave: {sugerenciaDificultad.dificultad})</span>
              </p>
              <p className="text-xs text-content-secondary">
                Puntaje: {sugerenciaDificultad.puntaje} · Factor terreno: {sugerenciaDificultad.factorTerrenoMax.toFixed(1)} ·
                Bono altitud: +{sugerenciaDificultad.bonoAltitud}
              </p>
            </div>
            <Button type="button" variant="ghost" onClick={onAplicarSugerencia}>
              Aplicar sugerencia
            </Button>
          </div>
        </div>
        <div className="md:col-span-2">
          <Select
            isRequired
            label="Dificultad final"
            options={OPCIONES_DIFICULTAD_PLANTILLA.map((opcion) => ({ value: opcion.clave, label: opcion.etiqueta }))}
            placeholderOption="Selecciona dificultad"
            value={form.watch("dificultad") ?? ""}
            onChange={(event) => {
              const clave = event.target.value as TourDificultad | "";
              form.setValue("dificultad", clave, { shouldDirty: true, shouldValidate: true });
              form.setValue("dificultadId", clave, { shouldDirty: true });
            }}
            error={form.formState.errors.dificultad?.message}
          />
        </div>
        <Input
          inputMode="url"
          label="Wikiloc (URL)"
          placeholder="https://es.wikiloc.com/..."
          {...form.register("wikiloc")}
        />
        <div className="md:col-span-2">
          <Textarea label="Equipo recomendado" {...form.register("equipoRecomendado")} />
        </div>
        <div className="md:col-span-2">
          <Textarea label="Qué llevar" {...form.register("queLlevar")} />
        </div>
        <ItinerarioTipoEditor
          control={form.control}
          disabled={form.formState.isSubmitting}
          errors={form.formState.errors}
          legacyText={form.watch("itinerarioTipoLegacy")}
          register={form.register}
        />
        <div className="md:col-span-2">
          <Textarea label="Qué incluimos" {...form.register("serviciosExtras")} />
        </div>
        <div className="md:col-span-2">
          <Textarea label="Política de cancelación" {...form.register("politicaCancelacion")} />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" {...form.register("activa")} />
        Plantilla activa
      </label>
    </EntityFormModal>
  );
}
