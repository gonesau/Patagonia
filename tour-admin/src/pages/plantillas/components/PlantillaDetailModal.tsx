import { EntityDetailModal, type EntityDetailField } from "@/components/entity/EntityDetailModal";
import type { TourPlantilla } from "@/types/tour.types";
import { formatItinerarioTipoForDetailView } from "@/utils/itinerarioTipo.utils";
import { isTourCategoriaValue, obtenerEtiquetaCategoria } from "@/utils/tourCategoria";
import { normalizarDificultadDesdeTexto, obtenerEtiquetaDificultad } from "@/utils/dificultad";

interface PlantillaDetailModalProps {
  plantilla: TourPlantilla | null;
  onClose: () => void;
}

function buildPlantillaDetailFields(plantilla: TourPlantilla): EntityDetailField[] {
  const dificultadClave = normalizarDificultadDesdeTexto(String(plantilla.dificultad));
  const fields: EntityDetailField[] = [
    {
      label: "Nombre",
      value: plantilla.nombre,
    },
    {
      label: "Descripción",
      value: <p className="whitespace-pre-wrap">{plantilla.descripcion}</p>,
    },
    {
      label: "Categoría",
      value:
        plantilla.categoria && isTourCategoriaValue(plantilla.categoria)
          ? obtenerEtiquetaCategoria(plantilla.categoria)
          : "—",
    },
    {
      label: "Dificultad",
      value: dificultadClave ? obtenerEtiquetaDificultad(dificultadClave) : String(plantilla.dificultad || "—"),
    },
    {
      label: "Precio Base",
      value: `$${plantilla.precioBase?.toFixed(2)}`,
    },
    {
      label: "Distancia",
      value: plantilla.distanciaKm ? `${plantilla.distanciaKm} km` : "—",
    },
    {
      label: "Tiempo Estimado",
      value: plantilla.tiempoEstimado || "—",
    },
    {
      label: "Elevación",
      value: plantilla.elevacionM ? `${plantilla.elevacionM} m` : "—",
    },
    {
      label: "Altura Máxima",
      value: plantilla.alturaMaximaMsnm ? `${plantilla.alturaMaximaMsnm} msnm` : "—",
    },
    {
      label: "Estado",
      value: plantilla.activa ? "Activa" : "Inactiva",
    },
  ];

  if (plantilla.wikiloc) {
    const isSafeWikiloc = plantilla.wikiloc.trim().toLowerCase().startsWith("https://");
    fields.push({
      label: "Wikiloc",
      value: isSafeWikiloc ? (
        <a href={plantilla.wikiloc.trim()} target="_blank" rel="noopener noreferrer" className="text-accent underline break-all">
          {plantilla.wikiloc}
        </a>
      ) : (
        <span className="break-all">{plantilla.wikiloc}</span>
      ),
    });
  }

  if (plantilla.equipoRecomendado) {
    fields.push({
      label: "Equipo Recomendado",
      value: <p className="whitespace-pre-wrap">{plantilla.equipoRecomendado}</p>,
    });
  }

  if (plantilla.queLlevar) {
    fields.push({
      label: "Qué llevar",
      value: <p className="whitespace-pre-wrap">{plantilla.queLlevar}</p>,
    });
  }

  if (plantilla.serviciosExtras) {
    fields.push({
      label: "Qué incluimos",
      value: <p className="whitespace-pre-wrap">{plantilla.serviciosExtras}</p>,
    });
  }

  const itinerarioDetalle = formatItinerarioTipoForDetailView(plantilla.itinerarioTipo);
  if (itinerarioDetalle) {
    fields.push({
      label: "Itinerario Tipo",
      value: <p className="whitespace-pre-wrap">{itinerarioDetalle}</p>,
    });
  }

  if (plantilla.politicaCancelacion) {
    fields.push({
      label: "Política de cancelación",
      value: <p className="whitespace-pre-wrap">{plantilla.politicaCancelacion}</p>,
    });
  }

  return fields;
}

export function PlantillaDetailModal({ plantilla, onClose }: PlantillaDetailModalProps) {
  return (
    <EntityDetailModal
      isOpen={Boolean(plantilla)}
      title="Detalles de la plantilla"
      fields={plantilla ? buildPlantillaDetailFields(plantilla) : []}
      onClose={onClose}
    />
  );
}
