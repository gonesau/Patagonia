import type { ItinerarioTipoItem } from "./itinerarioTipo.types";
import type { SoftDeleteFields } from "./softDelete.types";
import type { EstadoTourId } from "./estadoTour.types";

/** Cuatro niveles fijos de dificultad de plantilla (sin catálogo en Firestore). */
export type TourDificultad = "facil" | "moderado" | "dificil" | "extremo";

/** Categoría fija de plantilla/ocurrencia de tour. */
export type TourCategoria = "cascada" | "volcanes" | "cerros" | "ciudad" | "otras_actividades";

export interface TourPlantilla extends SoftDeleteFields {
  id: string;
  nombre: string;
  descripcion: string;
  distanciaKm?: number;
  elevacionM?: number;
  alturaMaximaMsnm?: number;
  terrenos?: string[];
  puntajeDificultad?: number;
  dificultadCalculada?: TourDificultad;
  /** Opcional; datos legacy. Debe coincidir con `dificultad` cuando se persiste desde la app. */
  dificultadId?: string;
  dificultad: TourDificultad | "";
  categoria: TourCategoria | "";
  wikiloc?: string;
  equipoRecomendado?: string;
  queLlevar?: string;
  /** Array estructurado o string legacy según el documento en Firestore. */
  itinerarioTipo?: ItinerarioTipoItem[] | string;
  serviciosExtras?: string;
  politicaCancelacion?: string;
  tiempoEstimado?: string;
  precioBase: number;
  activa: boolean;
  creadoEn: Date;
  creadoPor: string;
}

export interface TourOcurrencia extends SoftDeleteFields {
  id: string;
  plantillaId: string;
  nombre: string;
  /** Derivado en lectura por `toursService` (fechas y `cancelado`). */
  estado: EstadoTourId;
  /** Bandera de cancelación manual. Cuando es `true`, el estado calculado es siempre `'cancelado'`. */
  cancelado?: boolean;
  activo?: boolean;
  guiaId: string;
  guiaIds?: string[];
  fechaInicio: Date;
  fechaFin: Date;
  transporteId?: string;
  cupoMaximo: number;
  cupoMinimo: number;
  /** Mantenido por la Cloud Function `onInscripcionEscrita`; ausente en tours anteriores a ella. */
  inscritosActivos?: number;
  precioVenta: number;
  puntoEncuentro: string;
  coordenadasEncuentro?: { lat: number; lng: number };
  /** Copiados desde plantilla al crear/editar; no modifican la plantilla maestra. */
  distanciaKm?: number;
  elevacionM?: number;
  dificultad?: string;
  categoria?: TourCategoria;
  wikiloc?: string;
  equipoRecomendado?: string;
  queLlevar?: string;
  itinerarioTipo?: ItinerarioTipoItem[] | string;
  serviciosExtras?: string;
  politicaCancelacion?: string;
  costoTransporte?: number;
  costosExtras?: number;
  /** Link de cobro de Wompi específico de esta ocurrencia; opcional. */
  linkPagoWompi?: string;
  driveFolderUrl?: string;
  driveFolderId?: string;
  recordatorio7dEnviado: boolean;
  recordatorio1dEnviado: boolean;
  /** Si false, el scheduler no envía recordatorios automáticos (7d/1d). */
  recordatoriosAutomaticosHabilitados?: boolean;
  creadoEn: Date;
  creadoPor: string;
  actualizadoEn: Date;
}
