import { ESTADOS_TOUR, type EstadoTourId } from "@/types/estadoTour.types";
import { readColorToken, type ColorTokenName } from "./colorTokens";

interface EstadoTourStyle {
  colorToken: ColorTokenName;
  badgeClassName: string;
}

const ESTADO_TOUR_STYLES: Record<EstadoTourId, EstadoTourStyle> = {
  programado: { colorToken: "signal-info", badgeClassName: "bg-signal-info/10 text-signal-info" },
  en_curso: { colorToken: "signal-success", badgeClassName: "bg-signal-success/10 text-signal-success" },
  realizado: { colorToken: "content-secondary", badgeClassName: "bg-content-secondary/10 text-content-secondary" },
  cancelado: { colorToken: "signal-danger", badgeClassName: "bg-signal-danger/10 text-signal-danger" },
};

function isEstadoTourId(value: string): value is EstadoTourId {
  return value in ESTADO_TOUR_STYLES;
}

function resolveStyle(estado: string): EstadoTourStyle {
  return isEstadoTourId(estado) ? ESTADO_TOUR_STYLES[estado] : ESTADO_TOUR_STYLES.programado;
}

export function getEstadoTourBadgeClassName(estado: string): string {
  return resolveStyle(estado).badgeClassName;
}

export function getEstadoTourColor(estado: string): string {
  return readColorToken(resolveStyle(estado).colorToken);
}

export function getEstadoTourColorByNombre(nombre: string): string {
  const estado = ESTADOS_TOUR.find((item) => item.nombre === nombre);
  return getEstadoTourColor(estado?.id ?? "programado");
}
