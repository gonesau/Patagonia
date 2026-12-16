import { deleteField } from "firebase/firestore";
import { useMemo, useState } from "react";
import { History } from "lucide-react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Spinner } from "@/components/ui/Spinner";
import { Table } from "@/components/ui/Table";
import { TableActions } from "@/components/ui/TableActions";
import { useAuth } from "@/hooks/useAuth";
import { invalidatePlantillasQueries } from "@/hooks/queries/invalidateEntityQueries";
import { usePlantillasQuery, useTerrenosActivosQuery } from "@/hooks/queries/useCatalogQueries";
import { plantillasService } from "@/services/plantillasService";
import { softDeleteWithUndo } from "@/services/softDeleteFeedback";
import { notify } from "@/services/notify";
import { toursService } from "@/services/toursService";
import { calculateTourMargin } from "@/utils/financiero.utils";
import { pagosService } from "@/services/pagosService";
import { devolucionesService } from "@/services/devolucionesService";
import { calcularNetoCaja } from "@/domain/ledgerInscripcion";
import { comprasService } from "@/services/comprasService";
import { toServiceErrorMessage } from "@/services/serviceErrors";
import { resolveInscritosActivos } from "@/utils/inscritosActivos";
import {
  createEmptyItinerarioTipoItem,
  normalizeItinerarioTipoFromFirestore,
  resolveItinerarioTipoForPersist,
} from "@/utils/itinerarioTipo.utils";
import { plantillaFormSchema, type PlantillaFormValues } from "@/utils/validaciones";
import {
  calcularDificultadSugerida,
  normalizarDificultadDesdeTexto,
  obtenerEtiquetaDificultad,
} from "@/utils/dificultad";
import { isTourCategoriaValue, obtenerEtiquetaCategoria } from "@/utils/tourCategoria";
import type { TourCategoria, TourDificultad, TourPlantilla } from "@/types/tour.types";
import { PlantillaDetailModal } from "./components/PlantillaDetailModal";
import { PlantillaFormModal } from "./components/PlantillaFormModal";
import { PlantillaHistorialModal } from "./components/PlantillaHistorialModal";

const defaultValues: PlantillaFormValues = {
  nombre: "",
  descripcion: "",
  categoria: "",
  dificultad: "",
  dificultadId: "",
  distanciaKm: undefined,
  elevacionM: undefined,
  alturaMaximaMsnm: undefined,
  terrenos: [],
  wikiloc: "",
  equipoRecomendado: "",
  queLlevar: "",
  itinerarioTipo: [createEmptyItinerarioTipoItem()],
  itinerarioTipoLegacy: undefined,
  serviciosExtras: "",
  politicaCancelacion: "",
  tiempoEstimado: "",
  precioBase: 0,
  activa: true,
};

export function PlantillasPage() {
  const { profile } = useAuth();
  const plantillasQuery = usePlantillasQuery();
  const terrenosQuery = useTerrenosActivosQuery();
  const plantillas = plantillasQuery.data ?? [];
  const terrenos = useMemo(() => terrenosQuery.data ?? [], [terrenosQuery.data]);
  const isLoading = plantillasQuery.isLoading || terrenosQuery.isLoading;
  const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(null);
  const queryErrorMessage =
    plantillasQuery.error || terrenosQuery.error
      ? toServiceErrorMessage(plantillasQuery.error ?? terrenosQuery.error)
      : null;
  const errorMessage = actionErrorMessage ?? queryErrorMessage;
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [selectedPlantilla, setSelectedPlantilla] = useState<TourPlantilla | null>(null);
  const [plantillaDetail, setPlantillaDetail] = useState<TourPlantilla | null>(null);
  const [plantillaToDelete, setPlantillaToDelete] = useState<TourPlantilla | null>(null);
  const [historialPlantilla, setHistorialPlantilla] = useState<TourPlantilla | null>(null);
  const [historialOcurrencias, setHistorialOcurrencias] = useState<Array<[string, string, string, string, string]>>([]);
  const [isHistorialLoading, setIsHistorialLoading] = useState(false);
  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const form = useForm<PlantillaFormValues>({
    resolver: zodResolver(plantillaFormSchema) as Resolver<PlantillaFormValues>,
    defaultValues,
    mode: "onBlur",
    reValidateMode: "onChange",
  });

  const factoresPorTerrenoId = useMemo(
    () => Object.fromEntries(terrenos.map((terreno) => [terreno.id, terreno.factor])),
    [terrenos],
  );

  const camposCalculo = useWatch({
    control: form.control,
    name: ["distanciaKm", "elevacionM", "alturaMaximaMsnm", "terrenos"],
  });
  const [watchedDistanciaKm, watchedElevacionM, watchedAlturaMaxima, watchedTerrenos] = camposCalculo;

  const sugerenciaDificultad = useMemo(
    () =>
      calcularDificultadSugerida(
        {
          distanciaKm: watchedDistanciaKm,
          elevacionM: watchedElevacionM,
          alturaMaximaMsnm: watchedAlturaMaxima,
          terrenos: watchedTerrenos ?? [],
        },
        factoresPorTerrenoId,
      ),
    [watchedDistanciaKm, watchedElevacionM, watchedAlturaMaxima, watchedTerrenos, factoresPorTerrenoId],
  );

  const aplicarSugerencia = () => {
    const clave = sugerenciaDificultad.dificultad;
    form.setValue("dificultad", clave, { shouldDirty: true, shouldValidate: true });
    form.setValue("dificultadId", clave, { shouldDirty: true });
  };

  const openCreateModal = () => {
    setSelectedPlantilla(null);
    form.reset(defaultValues);
    setIsFormModalOpen(true);
  };

  const openEditModal = (plantilla: TourPlantilla) => {
    setSelectedPlantilla(plantilla);
    const claveFormulario =
      normalizarDificultadDesdeTexto(String(plantilla.dificultad ?? "")) ??
      normalizarDificultadDesdeTexto(String(plantilla.dificultadId ?? "")) ??
      "";
    const itinerarioNormalizado = normalizeItinerarioTipoFromFirestore(plantilla.itinerarioTipo);
    const itinerarioFormValues =
      itinerarioNormalizado.kind === "structured"
        ? {
            itinerarioTipo:
              itinerarioNormalizado.items.length > 0
                ? itinerarioNormalizado.items
                : [createEmptyItinerarioTipoItem()],
            itinerarioTipoLegacy: undefined,
          }
        : itinerarioNormalizado.kind === "legacy"
          ? {
              itinerarioTipo: [createEmptyItinerarioTipoItem()],
              itinerarioTipoLegacy: itinerarioNormalizado.text,
            }
          : {
              itinerarioTipo: [createEmptyItinerarioTipoItem()],
              itinerarioTipoLegacy: undefined,
            };
    const categoriaFormulario = isTourCategoriaValue(String(plantilla.categoria ?? ""))
      ? (plantilla.categoria as TourCategoria)
      : "";
    form.reset({
      nombre: plantilla.nombre,
      descripcion: plantilla.descripcion,
      categoria: categoriaFormulario,
      dificultad: claveFormulario as TourDificultad | "",
      dificultadId: claveFormulario,
      distanciaKm: plantilla.distanciaKm,
      elevacionM: plantilla.elevacionM,
      alturaMaximaMsnm: plantilla.alturaMaximaMsnm,
      terrenos: plantilla.terrenos ?? [],
      wikiloc: plantilla.wikiloc ?? "",
      equipoRecomendado: plantilla.equipoRecomendado ?? "",
      queLlevar: plantilla.queLlevar ?? "",
      ...itinerarioFormValues,
      serviciosExtras: plantilla.serviciosExtras ?? "",
      politicaCancelacion: plantilla.politicaCancelacion ?? "",
      tiempoEstimado: plantilla.tiempoEstimado ?? "",
      precioBase: plantilla.precioBase,
      activa: plantilla.activa,
    });
    setIsFormModalOpen(true);
  };

  const closeFormModal = () => {
    setIsFormModalOpen(false);
    setSelectedPlantilla(null);
    form.reset(defaultValues);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      setActionErrorMessage(null);
        const dificultadSeleccionada = values.dificultad as TourDificultad;
      const { itinerarioTipo, itinerarioTipoLegacy, ...restValues } = values;
      const itinerarioPersistido = resolveItinerarioTipoForPersist(
        itinerarioTipo ?? [],
        itinerarioTipoLegacy,
      );
      const itinerarioAnterior = selectedPlantilla
        ? normalizeItinerarioTipoFromFirestore(selectedPlantilla.itinerarioTipo)
        : { kind: "empty" as const };
      const tieneItinerarioAnterior = itinerarioAnterior.kind !== "empty";
      const payload: Record<string, unknown> = {
        ...restValues,
        dificultad: dificultadSeleccionada,
        dificultadId: dificultadSeleccionada,
        puntajeDificultad: sugerenciaDificultad.puntaje,
        dificultadCalculada: sugerenciaDificultad.dificultad,
      };
      if (itinerarioPersistido !== undefined) {
        payload.itinerarioTipo = itinerarioPersistido;
      } else if (selectedPlantilla && tieneItinerarioAnterior) {
        payload.itinerarioTipo = deleteField();
      }
      if (selectedPlantilla) {
        await plantillasService.update(selectedPlantilla.id, payload);
        notify.success("Plantilla actualizada exitosamente.");
      } else {
        await plantillasService.create({
          ...payload,
          creadoPor: profile?.id ?? "sistema",
        } as Omit<TourPlantilla, "id" | "creadoEn">);
        notify.success("Plantilla registrada exitosamente.");
      }
      closeFormModal();
      await invalidatePlantillasQueries();
    } catch (error) {
      setActionErrorMessage(toServiceErrorMessage(error));
    }
  });

  const openHistorialPlantilla = async (plantilla: TourPlantilla) => {
    setHistorialPlantilla(plantilla);
    setHistorialOcurrencias([]);
    setIsHistorialLoading(true);
    setActionErrorMessage(null);
    try {
      const ocurrencias = await toursService.listByPlantilla(plantilla.id, { includeInactive: true });
      const rows = await Promise.all(
        ocurrencias.map(async (tour) => {
          const [pagos, devoluciones, compras, inscritos] = await Promise.all([
            pagosService.listByTour(tour.id),
            devolucionesService.listByTour(tour.id),
            comprasService.listByTour(tour.id),
            resolveInscritosActivos(tour),
          ]);
          const ingresos = calcularNetoCaja(
            pagos.reduce((t, p) => t + p.monto, 0),
            devoluciones.reduce((t, item) => t + item.monto, 0),
          );
          const costoCompras = compras.reduce((t, c) => t + c.monto, 0);
          const margin = calculateTourMargin(ingresos, tour.costoTransporte ?? 0, costoCompras, tour.costosExtras ?? 0);
          return [
            new Date(tour.fechaInicio).toLocaleDateString("es-SV"),
            tour.estado,
            String(inscritos),
            ingresos.toFixed(2),
            margin.margenGanancia.toFixed(2),
          ] as [string, string, string, string, string];
        }),
      );
      setHistorialOcurrencias(rows);
    } catch (error) {
      setActionErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsHistorialLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!plantillaToDelete) {
      return;
    }

    try {
      setIsDeleting(true);
      setActionErrorMessage(null);
      const deleted = plantillaToDelete;
      setPlantillaToDelete(null);
      await softDeleteWithUndo({
        collection: "tour_plantillas",
        docId: deleted.id,
        context: {
          usuarioId: profile?.id ?? "sistema",
          usuarioEmail: profile?.email ?? "",
        },
        successMessage: "Plantilla eliminada del listado activo.",
        onAfterChange: invalidatePlantillasQueries,
      });
    } catch (error) {
      setActionErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <PageHeader title="Plantillas de Tour" description="Ficha maestra para crear ocurrencias reutilizables." />
      <Card>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-heading text-lg">Listado de plantillas</h3>
          <Button onClick={openCreateModal}>Agregar plantilla</Button>
        </div>
        {errorMessage && !isFormModalOpen ? <p className="mb-3 text-sm text-signal-danger">{errorMessage}</p> : null}
        {isLoading ? <Spinner className="mb-3" label="Cargando plantillas..." /> : null}
        <Table
          emptyMessage="No hay plantillas registradas."
          headers={["Nombre", "Categoría", "Dificultad", "Distancia y Tiempo", "Precio base", "Estado", "Acciones"]}
          rows={plantillas.map((item) => ({
            key: item.id,
            cells: [
              item.nombre,
              item.categoria && isTourCategoriaValue(item.categoria)
                ? obtenerEtiquetaCategoria(item.categoria)
                : "—",
              item.dificultad
                ? `${(() => {
                    const claveFila = normalizarDificultadDesdeTexto(String(item.dificultad));
                    return claveFila ? obtenerEtiquetaDificultad(claveFila) : String(item.dificultad);
                  })()}${
                    (() => {
                      const guardada = normalizarDificultadDesdeTexto(String(item.dificultad ?? ""));
                      const calculada = normalizarDificultadDesdeTexto(String(item.dificultadCalculada ?? ""));
                      return calculada && guardada && calculada !== guardada ? " *" : "";
                    })()
                  }`
                : "—",
              `${item.distanciaKm ? item.distanciaKm + " km" : "—"} / ${item.tiempoEstimado ?? "—"}`,
              `$${item.precioBase.toFixed(2)}`,
              item.activa ? "Activa" : "Inactiva",
              <div key={`act-${item.id}`} className="flex flex-wrap items-center gap-1">
                <Button size="icon" type="button" variant="ghost" title="Ocurrencias" onClick={() => void openHistorialPlantilla(item)}>
                  <History aria-hidden="true" size={16} strokeWidth={1.8} />
                </Button>
                <TableActions
                  deleteLabel="Desactivar"
                  onDelete={() => setPlantillaToDelete(item)}
                  onEdit={() => openEditModal(item)}
                  onView={() => setPlantillaDetail(item)}
                />
              </div>,
            ],
          }))}
        />
      </Card>
      <PlantillaFormModal
        isOpen={isFormModalOpen}
        isEditing={Boolean(selectedPlantilla)}
        form={form}
        terrenos={terrenos}
        sugerenciaDificultad={sugerenciaDificultad}
        errorMessage={isFormModalOpen ? errorMessage : null}
        onAplicarSugerencia={aplicarSugerencia}
        onClose={closeFormModal}
        onSubmit={(event) => void onSubmit(event)}
      />
      <PlantillaHistorialModal
        plantilla={historialPlantilla}
        rows={historialOcurrencias}
        isLoading={isHistorialLoading}
        onClose={() => setHistorialPlantilla(null)}
      />
      <ConfirmDialog
        confirmLabel="Desactivar"
        confirmingLabel="Desactivando..."
        isConfirming={isDeleting}
        isDestructive
        isOpen={Boolean(plantillaToDelete)}
        message={`Se marcará como inactiva la plantilla "${plantillaToDelete?.nombre ?? ""}". Las ocurrencias existentes se conservarán.`}
        title="Desactivar plantilla"
        onCancel={() => setPlantillaToDelete(null)}
        onConfirm={() => void handleDelete()}
      />
      <PlantillaDetailModal plantilla={plantillaDetail} onClose={() => setPlantillaDetail(null)} />
    </>
  );
}
