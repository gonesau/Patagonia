import { useCallback, useEffect, useRef, useState } from "react";
import { History } from "lucide-react";
import type { QueryDocumentSnapshot, DocumentData } from "firebase/firestore";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PageHeader } from "@/components/layout/PageHeader";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Table } from "@/components/ui/Table";
import { TableActions } from "@/components/ui/TableActions";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { nivelesExperienciaService } from "@/services/nivelesExperienciaService";
import { relacionesEmergenciaService } from "@/services/relacionesEmergenciaService";
import { vagosService } from "@/services/vagosService";
import { inscripcionesVagoService } from "@/services/inscripcionesVagoService";
import { toursService } from "@/services/toursService";
import { toServiceErrorMessage } from "@/services/serviceErrors";
import { softDeleteWithUndo } from "@/services/softDeleteFeedback";
import { notify } from "@/services/notify";
import { calculateAgeLabel, toValidDate } from "@/utils/dateValue";
import { formatDui, formatPhone, normalizeDui, normalizePhone } from "@/utils/inputMasks";
import { vagoFormSchema, type VagoFormValues } from "@/utils/validaciones";
import type { NivelExperiencia } from "@/types/nivelExperiencia.types";
import type { RelacionEmergencia } from "@/types/relacionEmergencia.types";
import type { Vago } from "@/types/vago.types";
import { VagoDetailModal } from "./components/VagoDetailModal";
import { VagoFormModal } from "./components/VagoFormModal";
import { VagoHistorialModal } from "./components/VagoHistorialModal";

const defaultValues: VagoFormValues = {
  nombre: "",
  apellido: "",
  email: "",
  telefono: "",
  telefonoWhatsapp: "",
  dui: "",
  genero: "",
  fechaNacimiento: "",
  contactoEmergenciaNombre: "",
  contactoEmergenciaRelacionId: "",
  contactoEmergenciaRelacion: "",
  contactoEmergenciaTel: "",
  nivelExperienciaId: "",
  nivelExperiencia: "",
  restriccionesMedicas: "",
  notasInternas: "",
};

function toDateInputValue(value: unknown): string {
  const date = toValidDate(value);
  if (!date) {
    return "";
  }
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function calculateAge(value: unknown): string {
  return calculateAgeLabel(value, "N/A");
}
const SEARCH_DEBOUNCE_MS = 300;
const VAGOS_PAGE_SIZE = 20;

function normalizeTerm(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function VagosPage() {
  const { profile } = useAuth();
  const guiaId = profile?.guiaId ?? "";
  const { can, canViewFinancial, restrictsAssignedTours } = usePermissions();
  const [vagos, setVagos] = useState<Vago[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot<DocumentData> | undefined>(undefined);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [relacionesEmergencia, setRelacionesEmergencia] = useState<RelacionEmergencia[]>([]);
  const [nivelesExperiencia, setNivelesExperiencia] = useState<NivelExperiencia[]>([]);
  const [selectedVago, setSelectedVago] = useState<Vago | null>(null);
  const [vagoDetail, setVagoDetail] = useState<Vago | null>(null);
  const [vagoToDelete, setVagoToDelete] = useState<Vago | null>(null);
  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const [historialVago, setHistorialVago] = useState<Vago | null>(null);
  const [historialRows, setHistorialRows] = useState<Array<[string, string, string, string, string, string]>>([]);
  const [isHistorialLoading, setIsHistorialLoading] = useState(false);
  const [historialNotAvailable, setHistorialNotAvailable] = useState(false);
  const [filtroNivelId, setFiltroNivelId] = useState<string>("");
  const filtroNivelIdRef = useRef<string>("");
  const debounceTimerRef = useRef<number | null>(null);
  const loadRequestIdRef = useRef(0);

  const form = useForm<VagoFormValues>({
    resolver: zodResolver(vagoFormSchema),
    defaultValues,
    mode: "onBlur",
    reValidateMode: "onChange",
  });
  const selectedRelationId = useWatch({ control: form.control, name: "contactoEmergenciaRelacionId" }) ?? "";
  const selectedExperienceId = useWatch({ control: form.control, name: "nivelExperienciaId" }) ?? "";

  const loadVagos = useCallback(
    async (
      term = "",
      nextCursor?: QueryDocumentSnapshot<DocumentData>,
      nivelFiltro?: string,
    ) => {
      const requestId = ++loadRequestIdRef.current;
      const nivelActivo = nivelFiltro !== undefined ? nivelFiltro : filtroNivelIdRef.current;
      try {
        if (nextCursor) {
          setIsLoadingMore(true);
        } else {
          setIsLoading(true);
        }
        setErrorMessage(null);
        const hasSearch = Boolean(normalizeTerm(term));
        // A restricted role never falls back to the unrestricted listing (the rules would deny it);
        // without a guiaId the service returns an empty page.
        const result = restrictsAssignedTours
          ? await vagosService.listPageAssignedToGuia(guiaId, {
              searchTerm: term,
              pageSize: VAGOS_PAGE_SIZE,
              cursor: nextCursor,
            })
          : await vagosService.listPage({
              searchTerm: term,
              pageSize: VAGOS_PAGE_SIZE,
              cursor: nextCursor,
              nivelExperienciaId: !hasSearch && nivelActivo ? nivelActivo : undefined,
            });

        if (requestId !== loadRequestIdRef.current) {
          return;
        }
        let items = result.items;
        if (nivelActivo && hasSearch) {
          items = items.filter((v) => v.nivelExperienciaId === nivelActivo);
        }
        if (nextCursor) {
          setVagos((current) => [...current, ...items]);
        } else {
          setVagos(items);
        }
        setCursor(result.nextCursor);
        setHasMore(Boolean(result.nextCursor));
      } catch (error) {
        if (requestId !== loadRequestIdRef.current) {
          return;
        }
        setErrorMessage(toServiceErrorMessage(error));
      } finally {
        if (requestId === loadRequestIdRef.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [guiaId, restrictsAssignedTours],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void (async () => {
        await Promise.all([
          loadVagos(),
          relacionesEmergenciaService.listActive().then(setRelacionesEmergencia),
          nivelesExperienciaService.listActive().then(setNivelesExperiencia),
        ]);
      })();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [loadVagos]);

  const openHistorial = async (vago: Vago) => {
    setHistorialVago(vago);
    setHistorialRows([]);
    setErrorMessage(null);
    // The cross-tour query is only allowed for unrestricted roles with finance access.
    const isHistorialAvailable = canViewFinancial && !restrictsAssignedTours;
    setHistorialNotAvailable(!isHistorialAvailable);
    if (!isHistorialAvailable) {
      return;
    }
    setIsHistorialLoading(true);
    try {
      const rows = await inscripcionesVagoService.listByVagoId(vago.id);
      const uniqueTourIds = [...new Set(rows.map((r) => r.tourId))];
      const toursEntries = await Promise.all(
        uniqueTourIds.map(async (tourId) => [tourId, await toursService.getById(tourId)] as const),
      );
      const toursMap = new Map(toursEntries);
      const table = rows.map((r) => {
        const tour = toursMap.get(r.tourId);
        const ins = r.inscripcion;
        const saldo = Math.max(ins.montoTotal - ins.montoPagado, 0);
        return [
          tour?.nombre ?? r.tourId,
          tour ? new Date(tour.fechaInicio).toLocaleDateString("es-SV") : "—",
          ins.montoTotal.toFixed(2),
          ins.montoPagado.toFixed(2),
          saldo.toFixed(2),
          ins.estadoPago,
        ] as [string, string, string, string, string, string];
      });
      setHistorialRows(table);
    } catch (error) {
      setErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsHistorialLoading(false);
    }
  };

  const openCreateModal = () => {
    if (!can("create", "vagos") || restrictsAssignedTours) {
      setErrorMessage("No tienes permisos para crear vagos.");
      return;
    }
    setSelectedVago(null);
    form.reset(defaultValues);
    setIsFormModalOpen(true);
  };

  const openEditModal = (vago: Vago) => {
    if (!can("update", "vagos") || restrictsAssignedTours) {
      setErrorMessage("No tienes permisos para editar vagos.");
      return;
    }
    setSelectedVago(vago);
    form.reset({
      nombre: vago.nombre,
      apellido: vago.apellido,
      email: vago.email,
      telefono: vago.telefono ? formatPhone(vago.telefono) : "",
      telefonoWhatsapp: vago.telefonoWhatsapp ? formatPhone(vago.telefonoWhatsapp) : "",
      dui: vago.dui ? formatDui(vago.dui) : "",
      genero: vago.genero ?? "",
      fechaNacimiento: toDateInputValue(vago.fechaNacimiento),
      contactoEmergenciaNombre: vago.contactoEmergenciaNombre,
      contactoEmergenciaRelacionId: vago.contactoEmergenciaRelacionId ?? "",
      contactoEmergenciaRelacion: vago.contactoEmergenciaRelacion,
      contactoEmergenciaTel: vago.contactoEmergenciaTel ? formatPhone(vago.contactoEmergenciaTel) : "",
      nivelExperienciaId: vago.nivelExperienciaId ?? "",
      nivelExperiencia: vago.nivelExperiencia,
      restriccionesMedicas: vago.restriccionesMedicas ?? "",
      notasInternas: vago.notasInternas ?? "",
    });
    setIsFormModalOpen(true);
  };

  const closeFormModal = () => {
    setIsFormModalOpen(false);
    setSelectedVago(null);
    form.reset(defaultValues);
  };

  const submitVago = async (values: VagoFormValues) => {
    try {
      setErrorMessage(null);
      const fechaNacimiento =
        values.fechaNacimiento && values.fechaNacimiento.length > 0
          ? new Date(`${values.fechaNacimiento}T12:00:00`)
          : undefined;
      const normalizedValues = {
        ...values,
        email: values.email?.trim() || undefined,
        telefono: values.telefono?.trim() ? normalizePhone(values.telefono) : undefined,
        telefonoWhatsapp: values.telefonoWhatsapp?.trim()
          ? normalizePhone(values.telefonoWhatsapp)
          : undefined,
        dui: values.dui?.trim() ? normalizeDui(values.dui) : undefined,
        fechaNacimiento,
        contactoEmergenciaNombre: values.contactoEmergenciaNombre?.trim() || undefined,
        contactoEmergenciaRelacion: values.contactoEmergenciaRelacion?.trim() || undefined,
        contactoEmergenciaTel: values.contactoEmergenciaTel?.trim()
          ? normalizePhone(values.contactoEmergenciaTel)
          : undefined,
        nivelExperiencia: values.nivelExperiencia?.trim() || undefined,
      };
      if (selectedVago) {
        await vagosService.update(selectedVago.id, normalizedValues);
        notify.success("Vago actualizado exitosamente.");
      } else {
        await vagosService.create({
          ...normalizedValues,
          activo: true,
          creadoPor: profile?.id ?? "sistema",
        });
        notify.success("Vago registrado exitosamente.");
      }
      closeFormModal();
      await loadVagos(searchTerm);
    } catch (error) {
      setErrorMessage(toServiceErrorMessage(error));
    }
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => form.handleSubmit(submitVago)(event);

  const handleDelete = async () => {
    if (!vagoToDelete) {
      return;
    }

    try {
      setIsDeleting(true);
      setErrorMessage(null);
      const deleted = vagoToDelete;
      setVagoToDelete(null);
      await softDeleteWithUndo({
        collection: "vagos",
        docId: deleted.id,
        context: {
          usuarioId: profile?.id ?? "sistema",
          usuarioEmail: profile?.email ?? "",
        },
        successMessage: "Vago eliminado del listado activo.",
        onAfterChange: () => loadVagos(searchTerm),
      });
    } catch (error) {
      setErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsDeleting(false);
    }
  };

  const formErrorMessage =
    isFormModalOpen ? errorMessage || form.formState.errors.root?.message || null : null;

  return (
    <>
      <PageHeader title="Gestión de Vagos" description="Registro y búsqueda de viajeros." />
      <Card>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap">
            <div className="md:w-96">
              <Input
                label="Buscar por nombre, correo o teléfono"
                value={searchTerm}
                onChange={(event) => {
                  const nextTerm = event.target.value;
                  setSearchTerm(nextTerm);
                  if (debounceTimerRef.current) {
                    window.clearTimeout(debounceTimerRef.current);
                  }
                  debounceTimerRef.current = window.setTimeout(() => {
                    void loadVagos(nextTerm);
                  }, SEARCH_DEBOUNCE_MS);
                }}
              />
            </div>
            <div className="md:w-56">
              <Select
                label="Filtrar por nivel"
                options={nivelesExperiencia.map((item) => ({ value: item.id, label: item.nombre }))}
                placeholderOption="Todos"
                value={filtroNivelId}
                onChange={(event) => {
                  const value = event.target.value;
                  filtroNivelIdRef.current = value;
                  setFiltroNivelId(value);
                  setCursor(undefined);
                  void loadVagos(searchTerm, undefined, value);
                }}
              />
            </div>
          </div>
          {can("create", "vagos") && !restrictsAssignedTours ? (
            <Button onClick={openCreateModal}>Agregar vago</Button>
          ) : null}
        </div>
        {errorMessage && !isFormModalOpen ? <AlertMessage type="error" message={errorMessage} className="mb-3" /> : null}
        {isLoading ? (
          <p className="text-sm text-content-secondary">Cargando vagos...</p>
        ) : (
          <>
            <Table
              emptyMessage="No hay vagos registrados."
              headers={["Nombre", "Teléfono", "Correo", "Edad", "Acciones"]}
              rows={vagos.map((vago) => ({
                key: vago.id,
                cells: [
                  `${vago.nombre} ${vago.apellido}`,
                  vago.telefono ? formatPhone(vago.telefono) : "—",
                  vago.email ?? "—",
                  calculateAge(vago.fechaNacimiento),
                  <div key={`actions-${vago.id}`} className="flex flex-wrap items-center gap-1">
                    <Button
                      aria-label={`Historial de ${vago.nombre} ${vago.apellido}`}
                      size="icon"
                      type="button"
                      variant="ghost"
                      title="Historial"
                      onClick={() => void openHistorial(vago)}
                    >
                      <History aria-hidden="true" size={16} strokeWidth={1.8} />
                    </Button>
                    <TableActions
                      deleteLabel="Desactivar"
                      onDelete={can("delete", "vagos") && !restrictsAssignedTours ? () => setVagoToDelete(vago) : undefined}
                      onEdit={can("update", "vagos") && !restrictsAssignedTours ? () => openEditModal(vago) : undefined}
                      onView={() => setVagoDetail(vago)}
                    />
                  </div>,
                ],
              }))}
            />
            {hasMore ? (
              <div className="mt-3 flex justify-end">
                <Button variant="ghost" disabled={isLoadingMore} onClick={() => void loadVagos(searchTerm, cursor)}>
                  {isLoadingMore ? "Cargando..." : "Cargar más"}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </Card>
      <VagoFormModal
        isOpen={isFormModalOpen}
        isEditing={Boolean(selectedVago)}
        form={form}
        relacionesEmergencia={relacionesEmergencia}
        nivelesExperiencia={nivelesExperiencia}
        selectedRelationId={selectedRelationId}
        selectedExperienceId={selectedExperienceId}
        errorMessage={formErrorMessage}
        onClose={closeFormModal}
        onSubmit={(event) => void onSubmit(event)}
      />
      <VagoHistorialModal
        vago={historialVago}
        rows={historialRows}
        isLoading={isHistorialLoading}
        isNotAvailable={historialNotAvailable}
        onClose={() => {
          setHistorialVago(null);
          setHistorialNotAvailable(false);
        }}
      />
      <ConfirmDialog
        confirmLabel="Desactivar"
        confirmingLabel="Desactivando..."
        isConfirming={isDeleting}
        isDestructive
        isOpen={Boolean(vagoToDelete)}
        message={`Se marcará como inactivo a ${vagoToDelete?.nombre ?? ""} ${vagoToDelete?.apellido ?? ""}. El historial se conserva.`}
        title="Desactivar vago"
        onCancel={() => setVagoToDelete(null)}
        onConfirm={() => void handleDelete()}
      />
      <VagoDetailModal vago={vagoDetail} onClose={() => setVagoDetail(null)} />
    </>
  );
}
