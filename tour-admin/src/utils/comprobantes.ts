import type { ComprobanteAdjunto } from "@/types/comprobante.types";

export function resolveComprobanteFields(input: {
  comprobanteUrl?: string;
  comprobantes?: ComprobanteAdjunto[];
}): { comprobanteUrl?: string; comprobantes?: ComprobanteAdjunto[] } {
  if (input.comprobantes && input.comprobantes.length > 0) {
    return {
      comprobantes: input.comprobantes,
      comprobanteUrl: input.comprobantes[0]?.url,
    };
  }
  if (input.comprobanteUrl) {
    return { comprobanteUrl: input.comprobanteUrl };
  }
  return {};
}

export function omitUndefinedFields<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined)) as T;
}
