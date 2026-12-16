import { useState } from "react";
import { Calendar } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
import { Spinner } from "@/components/ui/Spinner";
import { Table } from "@/components/ui/Table";
import { TableActions } from "@/components/ui/TableActions";
import { useAuth } from "@/hooks/useAuth";
import { invalidateGuiasQueries } from "@/hooks/queries/invalidateEntityQueries";
import { useEstadosGuiaActivosQuery, useGuiasQuery } from "@/hooks/queries/useCatalogQueries";
import { guiasService } from "@/services/guiasService";
import { guiaDocumentosService } from "@/services/guiaDocumentosService";
import { notify } from "@/services/notify";
import { softDeleteWithUndo } from "@/services/softDeleteFeedback";
import { toursService } from "@/services/toursService";
import { uploadAdminFile } from "@/services/storageUploadService";
import { toServiceErrorMessage } from "@/services/serviceErrors";
import { formatDui, formatPhone, normalizeDui, normalizePhone } from "@/utils/inputMasks";
import { guiaFormSchema, type GuiaFormValues } from "@/utils/validaciones";
import type { Guia } from "@/types/guia.types";
import type { GuiaDocumento, TipoDocumentoGuia } from "@/types/guiaDocumento.types";
import type { TourOcurrencia } from "@/types/tour.types";
import { GuiaDetailModal } from "./components/GuiaDetailModal";
import { GuiaFormModal } from "./components/GuiaFormModal";

const defaultValues: GuiaFormValues = {
  nombre: "",
  apellido: "",
  dui: "",
  email: "",
  telefono: "",
  estado: "activo",
  especialidad: "",
  grupoSanguineo: "",
  alergias: "",
  condicionesMedicas: "",
  contactoEmergenciaNombre: "",
  contactoEmergenciaTel: "",
};

const tiposDoc: { value: TipoDocumentoGuia; label: string }[] = [
  { value: "dui", label: "DUI" },
  { value: "primeros_auxilios", label: "Primeros auxilios" },
  { value: "carnet_guia", label: "Carnet de guía" },
  { value: "certificacion", label: "Certificación" },
  { value: "otro", label: "Otro" },
];

function diasHastaVencimiento(vence: Date | undefined): number | null {
  if (!vence) {
    return null;
  }
  const ms = new Date(vence).getTime() - Date.now();
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
}

export function GuiasPage() {
  const { profile } = useAuth();
  const guiasQuery = useGuiasQuery();
  const estadosGuiaQuery = useEstadosGuiaActivosQuery();
  const guias = guiasQuery.data ?? [];
  const estadosGuia = estadosGuiaQuery.data ?? [];
  const isLoading = guiasQuery.isLoading || estadosGuiaQuery.isLoading;
  const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(null);
  const queryErrorMessage =
    guiasQuery.error || estadosGuiaQuery.error
      ? toServiceErrorMessage(guiasQuery.error ?? estadosGuiaQuery.error)
      : null;
  const errorMessage = actionErrorMessage ?? queryErrorMessage;
  const [selectedGuia, setSelectedGuia] = useState<Guia | null>(null);
  const [guiaDetail, setGuiaDetail] = useState<Guia | null>(null);
  const [guiaToDelete, setGuiaToDelete] = useState<Guia | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [documentoToDelete, setDocumentoToDelete] = useState<GuiaDocumento | null>(null);
  const [isDeletingDocumento, setIsDeletingDocumento] = useState<boolean>(false);
  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const [documentos, setDocumentos] = useState<GuiaDocumento[]>([]);
  const [docTipo, setDocTipo] = useState<TipoDocumentoGuia>("otro");
  const [docNombre, setDocNombre] = useState("");
  const [docVence, setDocVence] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [agendaGuia, setAgendaGuia] = useState<Guia | null>(null);
  const [agendaTours, setAgendaTours] = useState<TourOcurrencia[]>([]);
  const [isAgendaLoading, setIsAgendaLoading] = useState(false);

  const form = useForm<GuiaFormValues>({
    resolver: zodResolver(guiaFormSchema),
    defaultValues,
    mode: "onBlur",
    reValidateMode: "onChange",
  });

  const loadDocumentos = async (guiaId: string) => {
    setDocumentos(await guiaDocumentosService.list(guiaId));
  };

  const openCreateModal = () => {
    setSelectedGuia(null);
    setDocumentos([]);
    form.reset(defaultValues);
    setIsFormModalOpen(true);
  };

  const openEditModal = async (guia: Guia) => {
    setSelectedGuia(guia);
    form.reset({
      nombre: guia.nombre,
      apellido: guia.apellido,
      dui: formatDui(guia.dui),
      email: guia.email,
      telefono: formatPhone(guia.telefono),
      estado: guia.estado,
      especialidad: guia.especialidad ?? "",
      grupoSanguineo: guia.grupoSanguineo ?? "",
      alergias: guia.alergias ?? "",
      condicionesMedicas: guia.condicionesMedicas ?? "",
      contactoEmergenciaNombre: guia.contactoEmergenciaNombre,
      contactoEmergenciaTel: formatPhone(guia.contactoEmergenciaTel),
    });
    await loadDocumentos(guia.id);
    setIsFormModalOpen(true);
  };

  const closeFormModal = () => {
    setIsFormModalOpen(false);
    setSelectedGuia(null);
    setDocumentos([]);
    form.reset(defaultValues);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      setActionErrorMessage(null);
      const normalizedValues = {
        ...values,
        dui: normalizeDui(values.dui),
        telefono: normalizePhone(values.telefono),
        contactoEmergenciaTel: normalizePhone(values.contactoEmergenciaTel),
        especialidad: values.especialidad?.trim() || undefined,
        grupoSanguineo: values.grupoSanguineo?.trim() || undefined,
        alergias: values.alergias?.trim() || undefined,
        condicionesMedicas: values.condicionesMedicas?.trim() || undefined,
      };
      if (selectedGuia) {
        await guiasService.update(selectedGuia.id, normalizedValues);
        notify.success("Guía actualizado exitosamente.");
      } else {
        await guiasService.create(normalizedValues);
        notify.success("Guía registrado exitosamente.");
      }
      closeFormModal();
      await invalidateGuiasQueries();
    } catch (error) {
      setActionErrorMessage(toServiceErrorMessage(error));
    }
  });

  const handleSubirDocumento = async () => {
    if (!selectedGuia || !docFile || !docNombre.trim()) {
      return;
    }
    setIsUploadingDoc(true);
    setActionErrorMessage(null);
    try {
      const path = `guias/${selectedGuia.id}/documentos/${Date.now()}_${docFile.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const archivoUrl = await uploadAdminFile(path, docFile);
      await guiaDocumentosService.create(selectedGuia.id, {
        tipo: docTipo,
        nombre: docNombre.trim(),
        archivoUrl,
        venceEn: docVence ? new Date(docVence) : undefined,
      });
      setDocNombre("");
      setDocVence("");
      setDocFile(null);
      await loadDocumentos(selectedGuia.id);
      notify.success("Documento cargado.");
    } catch (error) {
      setActionErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const handleConfirmEliminarDocumento = async () => {
    if (!selectedGuia || !documentoToDelete) {
      return;
    }
    try {
      setIsDeletingDocumento(true);
      await guiaDocumentosService.remove(selectedGuia.id, documentoToDelete.id);
      setDocumentoToDelete(null);
      await loadDocumentos(selectedGuia.id);
      notify.success("Documento eliminado.");
    } catch (error) {
      setActionErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsDeletingDocumento(false);
    }
  };

  const openAgenda = async (guia: Guia) => {
    setAgendaGuia(guia);
    setIsAgendaLoading(true);
    try {
      const tours = await toursService.list(guia.id);
      setAgendaTours(tours);
    } catch (error) {
      setActionErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsAgendaLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!guiaToDelete) {
      return;
    }

    try {
      setIsDeleting(true);
      setActionErrorMessage(null);
      const deleted = guiaToDelete;
      setGuiaToDelete(null);
      await softDeleteWithUndo({
        collection: "guias",
        docId: deleted.id,
        context: {
          usuarioId: profile?.id ?? "sistema",
          usuarioEmail: profile?.email ?? "",
        },
        successMessage: "Guía eliminado del listado operativo.",
        onAfterChange: invalidateGuiasQueries,
      });
    } catch (error) {
      setActionErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <PageHeader title="Gestión de Guías" description="Registro de guías con estado operativo y datos críticos." />
      <Card>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-heading text-lg">Listado de guías</h3>
          <Button onClick={openCreateModal}>Agregar guía</Button>
        </div>
        {errorMessage && !isFormModalOpen ? <p className="mb-3 text-sm text-signal-danger">{errorMessage}</p> : null}
        {isLoading ? (
          <Spinner label="Cargando guías..." />
        ) : (
          <Table
            emptyMessage="No hay guías registrados."
            headers={["Nombre", "DUI", "Correo", "Teléfono", "Estado", "Acciones"]}
            rows={guias.map((guia) => ({
              key: guia.id,
              cells: [
                `${guia.nombre} ${guia.apellido}`,
                formatDui(guia.dui),
                guia.email,
                formatPhone(guia.telefono),
                guia.estado,
                <div key={`act-${guia.id}`} className="flex flex-wrap items-center gap-1">
                  <Button
                    aria-label={`Agenda de ${guia.nombre} ${guia.apellido}`}
                    size="icon"
                    type="button"
                    variant="ghost"
                    title="Agenda"
                    onClick={() => void openAgenda(guia)}
                  >
                    <Calendar aria-hidden="true" size={16} strokeWidth={1.8} />
                  </Button>
                  <TableActions
                    deleteLabel="Desactivar"
                    onDelete={() => setGuiaToDelete(guia)}
                    onEdit={() => void openEditModal(guia)}
                    onView={() => setGuiaDetail(guia)}
                  />
                </div>,
              ],
            }))}
          />
        )}
      </Card>
      <GuiaFormModal
        isOpen={isFormModalOpen}
        isEditing={Boolean(selectedGuia)}
        form={form}
        estadosGuia={estadosGuia}
        errorMessage={isFormModalOpen ? errorMessage : null}
        onClose={closeFormModal}
        onSubmit={(event) => void onSubmit(event)}
      >
        {selectedGuia ? (
          <div className="rounded-md border border-separator p-3">
            <h4 className="mb-2 font-heading text-base">Documentos</h4>
            <div className="mb-3 grid gap-2 md:grid-cols-2">
              <Select
                label="Tipo"
                options={tiposDoc}
                value={docTipo}
                onChange={(event) => setDocTipo(event.target.value as TipoDocumentoGuia)}
              />
              <Input label="Nombre descriptivo" value={docNombre} onChange={(event) => setDocNombre(event.target.value)} />
              <Input label="Vence (opcional)" type="date" value={docVence} onChange={(event) => setDocVence(event.target.value)} />
              <label className="flex flex-col gap-1 text-sm">
                <span>Archivo (PDF/JPG/PNG)</span>
                <input
                  accept=".pdf,image/*"
                  className="text-sm"
                  type="file"
                  onChange={(event) => setDocFile(event.target.files?.[0] ?? null)}
                />
              </label>
              <div className="md:col-span-2">
                <Button type="button" disabled={isUploadingDoc} onClick={() => void handleSubirDocumento()}>
                  {isUploadingDoc ? "Subiendo..." : "Subir documento"}
                </Button>
              </div>
            </div>
            <Table
              emptyMessage="Sin documentos."
              headers={["Tipo", "Nombre", "Vence", "Alerta", "Acción"]}
              mobilePageSize={5}
              rows={documentos.map((d) => {
                const dias = diasHastaVencimiento(d.venceEn);
                const alerta =
                  dias === null
                    ? "—"
                    : dias < 0
                      ? "Vencido"
                      : dias <= 7
                        ? "Urgente"
                        : dias <= 30
                          ? "Próximo"
                          : "OK";
                return {
                  key: d.id,
                  cells: [
                    d.tipo,
                    d.nombre,
                    d.venceEn ? new Date(d.venceEn).toLocaleDateString("es-SV") : "—",
                    alerta,
                    <Button
                      key={`del-${d.id}`}
                      aria-label={`Quitar documento ${d.nombre}`}
                      type="button"
                      variant="ghost"
                      onClick={() => setDocumentoToDelete(d)}
                    >
                      Quitar
                    </Button>,
                  ],
                };
              })}
            />
          </div>
        ) : null}
      </GuiaFormModal>
      <Modal
        isOpen={Boolean(agendaGuia)}
        onClose={() => setAgendaGuia(null)}
        size="lg"
        fullScreenOnMobile
        title={agendaGuia ? `Agenda — ${agendaGuia.nombre} ${agendaGuia.apellido}` : "Agenda"}
      >
        {isAgendaLoading ? <p className="text-sm text-content-secondary">Cargando...</p> : null}
        <Table
          emptyMessage="No hay ocurrencias asignadas."
          headers={["Tour", "Fecha", "Estado"]}
          mobilePageSize={5}
          rows={agendaTours.map((t) => ({
            key: t.id,
            cells: [t.nombre, new Date(t.fechaInicio).toLocaleString("es-SV"), t.estado],
          }))}
        />
      </Modal>
      <ConfirmDialog
        confirmLabel="Desactivar"
        confirmingLabel="Desactivando..."
        isConfirming={isDeleting}
        isDestructive
        isOpen={Boolean(guiaToDelete)}
        message={`Se marcará como inactivo a ${guiaToDelete?.nombre ?? ""} ${guiaToDelete?.apellido ?? ""}. El historial asociado se conservará.`}
        title="Desactivar guía"
        onCancel={() => setGuiaToDelete(null)}
        onConfirm={() => void handleDelete()}
      />
      <ConfirmDialog
        confirmLabel="Quitar documento"
        confirmingLabel="Quitando..."
        isConfirming={isDeletingDocumento}
        isDestructive
        isOpen={Boolean(documentoToDelete)}
        message={`Se quitará el documento "${documentoToDelete?.nombre ?? ""}" de este guía.`}
        title="Quitar documento"
        onCancel={() => setDocumentoToDelete(null)}
        onConfirm={() => void handleConfirmEliminarDocumento()}
      />
      <GuiaDetailModal guia={guiaDetail} onClose={() => setGuiaDetail(null)} />
    </>
  );
}
