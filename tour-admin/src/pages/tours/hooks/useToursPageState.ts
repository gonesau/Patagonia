import { useCallback, useEffect, useMemo, useState } from "react";
import type { QueryDocumentSnapshot, DocumentData } from "firebase/firestore";
import { invalidateOperationalQueries } from "@/hooks/queries/invalidateEntityQueries";
import {
  useGuiasQuery,
  useMetodosPagoActivosQuery,
  usePlantillasPageQuery,
} from "@/hooks/queries/useCatalogQueries";
import { usePermissions } from "@/hooks/usePermissions";
import { toursService } from "@/services/toursService";
import { vagosService } from "@/services/vagosService";
import { inscripcionesService } from "@/services/inscripcionesService";
import { pagosService } from "@/services/pagosService";
import { devolucionesService } from "@/services/devolucionesService";
import { resolverEstadoPago } from "@/domain/ledgerInscripcion";
import type { ComprobanteAdjunto } from "@/types/comprobante.types";
import type { Devolucion } from "@/types/devolucion.types";
import { toServiceErrorMessage } from "@/services/serviceErrors";
import type { TourOcurrencia, TourPlantilla } from "@/types/tour.types";
import type { Guia } from "@/types/guia.types";
import type { Vago } from "@/types/vago.types";
import type { Inscripcion } from "@/types/inscripcion.types";
import type { Pago } from "@/types/pago.types";
import type { MetodoPagoCatalogo } from "@/types/metodoPago.types";
import type { UsuarioSistema } from "@/types/usuario.types";
import { SUBMIT_OK, submitFailure, type SubmitResult } from "@/types/submitResult.types";

const TOURS_PAGE_SIZE = 20;

export interface CreatePagoPayload {
  inscripcionId: string;
  monto: number;
  metodoPagoId: string;
  metodoPagoNombre?: string;
  comprobanteUrl?: string;
  comprobantes?: ComprobanteAdjunto[];
  registradoPor: string;
  notas?: string;
}

export interface CreateDevolucionPayload {
  inscripcionId: string;
  monto: number;
  metodoPagoId: string;
  metodoPagoNombre?: string;
  motivo: string;
  pagoOrigenId?: string;
  comprobanteUrl?: string;
  comprobantes?: ComprobanteAdjunto[];
  registradoPor: string;
  usuarioEmail?: string;
}

export interface CreateInscripcionConPagoPayload {
  vago: Vago;
  montoTotal: number;
  userId: string;
  pagoInicial?: {
    monto: number;
    metodoPagoId: string;
    metodoPagoNombre?: string;
    comprobanteUrl?: string;
    comprobantes?: ComprobanteAdjunto[];
  };
}

interface UseToursPageStateResult {
  tours: TourOcurrencia[];
  plantillas: TourPlantilla[];
  guias: Guia[];
  vagos: Vago[];
  inscripciones: Inscripcion[];
  pagos: Pago[];
  devoluciones: Devolucion[];
  metodosPagoCatalog: MetodoPagoCatalogo[];
  selectedTourId: string;
  errorMessage: string | null;
  isLoadingTours: boolean;
  hasMoreTours: boolean;
  isLoadingMoreTours: boolean;
  isSubmittingInscripcion: boolean;
  isSubmittingPago: boolean;
  isSubmittingDevolucion: boolean;
  isSubmittingMonto: boolean;
  setSelectedTourId: (tourId: string) => void;
  setErrorMessage: (message: string | null) => void;
  reloadTours: () => Promise<void>;
  loadMoreTours: () => Promise<void>;
  createInscripcionConPagoInicial: (payload: CreateInscripcionConPagoPayload) => Promise<SubmitResult>;
  createPago: (payload: CreatePagoPayload) => Promise<SubmitResult>;
  createDevolucion: (payload: CreateDevolucionPayload) => Promise<SubmitResult>;
  updateMontoAcordado: (inscripcionId: string, nuevoMonto: number) => Promise<SubmitResult>;
  cancelInscripcion: (inscripcionId: string) => Promise<boolean>;
  loadDetailData: (tourId: string) => Promise<void>;
}

function resolveEstadoPago(montoPagado: number, montoTotal: number): Inscripcion["estadoPago"] {
  return resolverEstadoPago(montoPagado, montoTotal);
}

export function useToursPageState(profile: UsuarioSistema | null): UseToursPageStateResult {
  const { can, restrictsAssignedTours, canViewFinancial } = usePermissions();
  const canManageTourCatalog = can("view", "plantillas") || can("create", "tours") || can("update", "tours");
  const isAdmin = canManageTourCatalog && !restrictsAssignedTours;
  const plantillasQuery = usePlantillasPageQuery(200, can("view", "plantillas") || canManageTourCatalog);
  const guiasQuery = useGuiasQuery(can("view", "guias") || canManageTourCatalog);
  const metodosPagoQuery = useMetodosPagoActivosQuery(Boolean(profile));
  const plantillas = useMemo(
    () => (plantillasQuery.data ?? []).filter((item) => item.activa),
    [plantillasQuery.data],
  );
  const guias = guiasQuery.data ?? [];
  const metodosPagoCatalog: MetodoPagoCatalogo[] = metodosPagoQuery.data ?? [];
  const [tours, setTours] = useState<TourOcurrencia[]>([]);
  const [vagos, setVagos] = useState<Vago[]>([]);
  const [inscripciones, setInscripciones] = useState<Inscripcion[]>([]);
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [devoluciones, setDevoluciones] = useState<Devolucion[]>([]);
  const [selectedTourId, setSelectedTourId] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoadingTours, setIsLoadingTours] = useState<boolean>(true);
  const [hasMoreTours, setHasMoreTours] = useState<boolean>(false);
  const [isLoadingMoreTours, setIsLoadingMoreTours] = useState<boolean>(false);
  const [isSubmittingInscripcion, setIsSubmittingInscripcion] = useState<boolean>(false);
  const [isSubmittingPago, setIsSubmittingPago] = useState<boolean>(false);
  const [isSubmittingDevolucion, setIsSubmittingDevolucion] = useState<boolean>(false);
  const [isSubmittingMonto, setIsSubmittingMonto] = useState<boolean>(false);
  const [toursCursor, setToursCursor] = useState<QueryDocumentSnapshot<DocumentData> | undefined>(undefined);

  const loadVagosCatalog = useCallback(async () => {
    if (!isAdmin) {
      setVagos([]);
      return;
    }
    const vagosData = await vagosService.listPage({ pageSize: 200 });
    setVagos(vagosData.items.filter((item) => item.activo));
  }, [isAdmin]);

  const loadToursPage = useCallback(async (cursor?: QueryDocumentSnapshot<DocumentData>) => {
    const result = await toursService.listPage({
      guiaId: restrictsAssignedTours ? (profile?.guiaId ?? "") : undefined,
      pageSize: TOURS_PAGE_SIZE,
      cursor,
      viewerRole: profile?.rol,
    });
    return result;
  }, [profile, restrictsAssignedTours]);

  const reloadTours = useCallback(async () => {
    const result = await loadToursPage();
    setTours(result.items);
    setToursCursor(result.nextCursor);
    setHasMoreTours(Boolean(result.nextCursor));
    if (!selectedTourId && result.items[0]) {
      setSelectedTourId(result.items[0].id);
    }
  }, [loadToursPage, selectedTourId]);

  const loadMoreTours = async () => {
    if (!toursCursor || isLoadingMoreTours) {
      return;
    }
    try {
      setIsLoadingMoreTours(true);
      const result = await loadToursPage(toursCursor);
      setTours((current) => [...current, ...result.items]);
      setToursCursor(result.nextCursor);
      setHasMoreTours(Boolean(result.nextCursor));
    } catch (error) {
      setErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsLoadingMoreTours(false);
    }
  };

  const loadDetailData = useCallback(async (tourId: string) => {
    const inscripcionesData = await inscripcionesService.listByTour(tourId, { canViewFinancials: canViewFinancial });
    setInscripciones(inscripcionesData);
    if (profile?.rol === "admin") {
      const [pagosData, devolucionesData] = await Promise.all([
        pagosService.listByTour(tourId),
        devolucionesService.listByTour(tourId),
      ]);
      setPagos(pagosData);
      setDevoluciones(devolucionesData);
    } else {
      setPagos([]);
      setDevoluciones([]);
    }
  }, [profile?.rol, canViewFinancial]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          setIsLoadingTours(true);
          setErrorMessage(null);
          await loadVagosCatalog();
          await reloadTours();
        } catch (error) {
          setErrorMessage(toServiceErrorMessage(error));
        } finally {
          setIsLoadingTours(false);
        }
      })();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadVagosCatalog, reloadTours]);

  const catalogErrorMessage =
    plantillasQuery.error || guiasQuery.error || metodosPagoQuery.error
      ? toServiceErrorMessage(plantillasQuery.error ?? guiasQuery.error ?? metodosPagoQuery.error)
      : null;

  useEffect(() => {
    if (!selectedTourId) {
      return;
    }
    const timer = window.setTimeout(() => {
      void loadDetailData(selectedTourId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDetailData, selectedTourId]);

  const createInscripcionConPagoInicial = async (
    payload: CreateInscripcionConPagoPayload,
  ): Promise<SubmitResult> => {
    if (!selectedTourId) {
      return submitFailure("Seleccioná un tour antes de inscribir.");
    }
    if (isSubmittingInscripcion) {
      return submitFailure("Ya hay una operación en curso.");
    }
    if (!payload.vago?.id) {
      return submitFailure("Buscá y seleccioná un vago para inscribir.");
    }
    if (!Number.isFinite(payload.montoTotal) || payload.montoTotal <= 0) {
      return submitFailure("El monto acordado debe ser mayor a 0.");
    }
    const anticipo = payload.pagoInicial?.monto ?? 0;
    if (anticipo < 0) {
      return submitFailure("El monto del anticipo no puede ser negativo.");
    }
    if (anticipo > payload.montoTotal) {
      return submitFailure("El anticipo no puede ser mayor al monto acordado.");
    }
    if (anticipo > 0 && !canViewFinancial) {
      return submitFailure("Tu rol no tiene permisos financieros para registrar un pago inicial.");
    }
    if (anticipo > 0 && !payload.pagoInicial?.metodoPagoId) {
      return submitFailure("Seleccioná un método de pago para el anticipo.");
    }
    const selectedTour = tours.find((item) => item.id === selectedTourId);
    if (!selectedTour) {
      return submitFailure("No se encontró el tour seleccionado.");
    }
    try {
      setIsSubmittingInscripcion(true);
      const newInscripcionId = await inscripcionesService.createForTour(
        selectedTourId,
        payload.vago,
        payload.montoTotal,
        payload.userId,
        selectedTour.cupoMaximo,
        { canViewFinancials: canViewFinancial },
      );
      if (anticipo > 0 && payload.pagoInicial) {
        await pagosService.create({
          inscripcionId: newInscripcionId,
          tourId: selectedTourId,
          vagoId: payload.vago.id,
          monto: anticipo,
          metodoPago: payload.pagoInicial.metodoPagoNombre ?? "Sin especificar",
          metodoPagoId: payload.pagoInicial.metodoPagoId,
          fecha: new Date(),
          registradoPor: payload.userId,
          comprobanteUrl: payload.pagoInicial.comprobanteUrl,
          comprobantes: payload.pagoInicial.comprobantes,
        });
      }
      await loadDetailData(selectedTourId);
      void invalidateOperationalQueries();
      return SUBMIT_OK;
    } catch (error) {
      return submitFailure(toServiceErrorMessage(error));
    } finally {
      setIsSubmittingInscripcion(false);
    }
  };

  const createPago = async (payload: CreatePagoPayload): Promise<SubmitResult> => {
    if (!selectedTourId) {
      return submitFailure("Seleccioná un tour antes de registrar un pago.");
    }
    if (isSubmittingPago) {
      return submitFailure("Ya hay una operación en curso.");
    }
    if (!payload.inscripcionId) {
      return submitFailure("Seleccioná una inscripción válida.");
    }
    if (!Number.isFinite(payload.monto) || payload.monto <= 0) {
      return submitFailure("El monto del pago debe ser mayor a 0.");
    }
    if (!payload.metodoPagoId) {
      return submitFailure("Seleccioná un método de pago.");
    }
    const inscripcion = inscripciones.find((item) => item.id === payload.inscripcionId);
    if (!inscripcion) {
      return submitFailure("No se encontró la inscripción seleccionada.");
    }
    try {
      setIsSubmittingPago(true);
      await pagosService.create({
        inscripcionId: inscripcion.id,
        tourId: selectedTourId,
        vagoId: inscripcion.vagoId,
        monto: payload.monto,
        metodoPago: payload.metodoPagoNombre ?? "Sin especificar",
        metodoPagoId: payload.metodoPagoId,
        fecha: new Date(),
        registradoPor: payload.registradoPor,
        comprobanteUrl: payload.comprobanteUrl,
        comprobantes: payload.comprobantes,
        notas: payload.notas,
      });
      await loadDetailData(selectedTourId);
      void invalidateOperationalQueries();
      return SUBMIT_OK;
    } catch (error) {
      return submitFailure(toServiceErrorMessage(error));
    } finally {
      setIsSubmittingPago(false);
    }
  };

  const createDevolucion = async (payload: CreateDevolucionPayload): Promise<SubmitResult> => {
    if (!selectedTourId) {
      return submitFailure("Seleccioná un tour antes de registrar una devolución.");
    }
    if (isSubmittingDevolucion) {
      return submitFailure("Ya hay una operación en curso.");
    }
    const inscripcion = inscripciones.find((item) => item.id === payload.inscripcionId);
    if (!inscripcion) {
      return submitFailure("No se encontró la inscripción seleccionada.");
    }
    try {
      setIsSubmittingDevolucion(true);
      await devolucionesService.create({
        inscripcionId: inscripcion.id,
        tourId: selectedTourId,
        vagoId: inscripcion.vagoId,
        monto: payload.monto,
        motivo: payload.motivo,
        metodoPago: payload.metodoPagoNombre ?? "Sin especificar",
        metodoPagoId: payload.metodoPagoId,
        pagoOrigenId: payload.pagoOrigenId,
        fecha: new Date(),
        registradoPor: payload.registradoPor,
        usuarioEmail: payload.usuarioEmail,
        comprobanteUrl: payload.comprobanteUrl,
        comprobantes: payload.comprobantes,
      });
      await loadDetailData(selectedTourId);
      void invalidateOperationalQueries();
      return SUBMIT_OK;
    } catch (error) {
      return submitFailure(toServiceErrorMessage(error));
    } finally {
      setIsSubmittingDevolucion(false);
    }
  };

  const updateMontoAcordado = async (inscripcionId: string, nuevoMonto: number): Promise<SubmitResult> => {
    if (!selectedTourId || !profile || isSubmittingMonto) {
      return submitFailure("No fue posible actualizar el monto en este momento.");
    }
    try {
      setIsSubmittingMonto(true);
      await inscripcionesService.updateMontoAcordado(selectedTourId, inscripcionId, nuevoMonto, {
        usuarioId: profile.id,
        usuarioEmail: profile.email,
      });
      await loadDetailData(selectedTourId);
      void invalidateOperationalQueries();
      return SUBMIT_OK;
    } catch (error) {
      return submitFailure(toServiceErrorMessage(error));
    } finally {
      setIsSubmittingMonto(false);
    }
  };

  const cancelInscripcion = async (inscripcionId: string): Promise<boolean> => {
    if (!selectedTourId) return false;
    try {
      setErrorMessage(null);
      await inscripcionesService.cancelInscripcion(selectedTourId, inscripcionId);
      await loadDetailData(selectedTourId);
      void invalidateOperationalQueries();
      return true;
    } catch (error) {
      setErrorMessage(toServiceErrorMessage(error));
      return false;
    }
  };

  return {
    tours,
    plantillas,
    guias,
    vagos,
    inscripciones,
    pagos,
    devoluciones,
    metodosPagoCatalog,
    selectedTourId,
    errorMessage: errorMessage ?? catalogErrorMessage,
    isLoadingTours,
    hasMoreTours,
    isLoadingMoreTours,
    isSubmittingInscripcion,
    isSubmittingPago,
    isSubmittingDevolucion,
    isSubmittingMonto,
    setSelectedTourId,
    setErrorMessage,
    reloadTours,
    loadMoreTours,
    createInscripcionConPagoInicial,
    createPago,
    createDevolucion,
    updateMontoAcordado,
    cancelInscripcion,
    loadDetailData,
  };
}

// `resolveEstadoPago` se exporta para que la UI pueda mostrar al usuario el
// estado calculado antes de enviar el formulario.
export { resolveEstadoPago };
