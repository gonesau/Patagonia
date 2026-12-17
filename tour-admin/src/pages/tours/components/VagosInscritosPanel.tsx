import { useMemo, useState } from "react";
import {
  Users,
  Mail,
  ImageIcon,
  FileDown,
  UserMinus,
  Pencil,
  CreditCard,
  Landmark,
  Banknote,
  type LucideIcon,
} from "lucide-react";
import { ETIQUETA_METODO_PAGO_PREFERIDO, type MetodoPagoPreferido } from "@/types/opcionesPago.types";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataCard } from "@/components/ui/DataCard";
import { Table, type TableRow } from "@/components/ui/Table";
import { Modal } from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Textarea";
import type { Inscripcion } from "@/types/inscripcion.types";
import { notificacionesService } from "@/services/notificacionesService";
import { vagosService } from "@/services/vagosService";
import type { Vago } from "@/types/vago.types";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { toServiceErrorMessage } from "@/services/serviceErrors";
import { calculateAgeLabel } from "@/utils/dateValue";

const EMPTY_VALUE = "—";

function calculateAge(value: unknown): string {
  return calculateAgeLabel(value, EMPTY_VALUE);
}

function saldoDe(item: Inscripcion): number {
  return Math.max(0, item.montoTotal - item.montoPagado);
}

function isMontoPorDefinir(item: Inscripcion): boolean {
  return item.montoTotal <= 0.01;
}

interface VagosInscritosPanelProps {
  tourId: string;
  inscripciones: Inscripcion[];
  isReadOnly: boolean;
  canViewFinancial: boolean;
  isExportingPdf: boolean;
  onRegistrarPago: (inscripcion: Inscripcion) => void;
  onRegistrarDevolucion: (inscripcion: Inscripcion) => void;
  onEditarMonto: (inscripcion: Inscripcion) => void;
  onDesinscribir: (inscripcionId: string) => Promise<void>;
  onExportarPdf: () => Promise<void>;
  onReloadTour: () => Promise<void>;
}

interface InscripcionActionsProps {
  item: Inscripcion;
  isReadOnly: boolean;
  canViewFinancial: boolean;
  isStacked: boolean;
  onRegistrarPago: (inscripcion: Inscripcion) => void;
  onRegistrarDevolucion: (inscripcion: Inscripcion) => void;
  onEditarMonto: (inscripcion: Inscripcion) => void;
  onRequestDesinscribir: (inscripcion: Inscripcion) => void;
}

function InscripcionActions({
  item,
  isReadOnly,
  canViewFinancial,
  isStacked,
  onRegistrarPago,
  onRegistrarDevolucion,
  onEditarMonto,
  onRequestDesinscribir,
}: InscripcionActionsProps) {
  const isCancelada = item.estado === "cancelado";
  const hasSaldo = saldoDe(item) > 0.01;
  const canRefund = item.montoPagado > 0.01;
  const canManageMoney = canViewFinancial && !isReadOnly && !isCancelada;
  const buttonWidth = isStacked ? "w-full sm:w-auto" : "";
  const pagoHint = isMontoPorDefinir(item) ? "Define el monto acordado para poder registrar pagos" : undefined;

  return (
    <div className={isStacked ? "flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap" : "flex flex-wrap items-center gap-2"}>
      {canManageMoney ? (
        <Button
          className={buttonWidth}
          disabled={!hasSaldo}
          onClick={() => onRegistrarPago(item)}
          size={isStacked ? "default" : "sm"}
          title={pagoHint}
          type="button"
        >
          Registrar pago
        </Button>
      ) : null}
      {canManageMoney ? (
        <Button
          className={buttonWidth}
          onClick={() => onEditarMonto(item)}
          size={isStacked ? "default" : "sm"}
          type="button"
          variant="tonal"
        >
          <Pencil aria-hidden="true" size={14} />
          {isMontoPorDefinir(item) ? "Definir monto" : "Editar monto"}
        </Button>
      ) : null}
      {canViewFinancial && canRefund && !isReadOnly ? (
        <Button
          className={buttonWidth}
          onClick={() => onRegistrarDevolucion(item)}
          size={isStacked ? "default" : "sm"}
          type="button"
          variant="secondary"
        >
          Devolver
        </Button>
      ) : null}
      {!isReadOnly && !isCancelada ? (
        <Button
          aria-label={`Desinscribir a ${item.vagoNombre}`}
          className={`${buttonWidth} text-content-secondary hover:text-signal-danger`}
          onClick={() => onRequestDesinscribir(item)}
          size={isStacked ? "default" : "icon"}
          title="Desinscribir"
          type="button"
          variant="ghost"
        >
          <UserMinus aria-hidden="true" size={16} />
          {isStacked ? "Desinscribir" : null}
        </Button>
      ) : null}
    </div>
  );
}

function MontoTotalCell({ item }: { item: Inscripcion }) {
  if (isMontoPorDefinir(item)) {
    return <Badge tone="warning">Monto por definir</Badge>;
  }
  return <>${item.montoTotal.toFixed(2)}</>;
}

const ICONO_METODO_PREFERIDO: Record<MetodoPagoPreferido, LucideIcon> = {
  tarjeta: CreditCard,
  transferencia: Landmark,
  efectivo: Banknote,
};

function MetodoPreferidoCell({ metodo }: { metodo?: MetodoPagoPreferido }) {
  if (!metodo || !(metodo in ETIQUETA_METODO_PAGO_PREFERIDO)) {
    return <span className="text-content-secondary">{EMPTY_VALUE}</span>;
  }
  const Icono = ICONO_METODO_PREFERIDO[metodo];
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icono aria-hidden="true" size={14} />
      <Badge tone="info">{ETIQUETA_METODO_PAGO_PREFERIDO[metodo]}</Badge>
    </span>
  );
}

function SaldoCell({ item }: { item: Inscripcion }) {
  const saldo = saldoDe(item);
  return <span className={saldo > 0.01 ? "font-medium text-signal-danger" : "text-content-secondary"}>${saldo.toFixed(2)}</span>;
}

function DetailItem({ label, value, isWide = false }: { label: string; value: string; isWide?: boolean }) {
  return (
    <div className={isWide ? "sm:col-span-2" : undefined}>
      <p className="font-semibold text-content-secondary">{label}</p>
      <p className="whitespace-pre-wrap">{value}</p>
    </div>
  );
}

function VagoDetail({ vago }: { vago: Vago }) {
  const emergencia = vago.contactoEmergenciaNombre
    ? [vago.contactoEmergenciaNombre, vago.contactoEmergenciaTel].filter(Boolean).join(" - ")
    : EMPTY_VALUE;

  return (
    <div className="grid max-h-[70vh] gap-x-6 gap-y-4 overflow-y-auto pr-2 text-sm text-content sm:grid-cols-2">
      <DetailItem isWide label="Nombre completo" value={`${vago.nombre} ${vago.apellido}`} />
      <DetailItem label="DUI" value={vago.dui || EMPTY_VALUE} />
      <DetailItem label="Género" value={vago.genero || EMPTY_VALUE} />
      <DetailItem label="Edad" value={calculateAge(vago.fechaNacimiento)} />
      <DetailItem label="Nivel de experiencia" value={vago.nivelExperiencia || vago.nivelExperienciaId || EMPTY_VALUE} />
      <DetailItem isWide label="Correo" value={vago.email || EMPTY_VALUE} />
      <DetailItem isWide label="Teléfono" value={vago.telefono || EMPTY_VALUE} />
      <DetailItem isWide label="Contacto de emergencia" value={emergencia} />
      {vago.restriccionesMedicas ? <DetailItem isWide label="Restricciones médicas" value={vago.restriccionesMedicas} /> : null}
      <DetailItem isWide label="Notas internas" value={vago.notasInternas || EMPTY_VALUE} />
    </div>
  );
}

export function VagosInscritosPanel({
  tourId,
  inscripciones,
  isReadOnly,
  canViewFinancial,
  isExportingPdf,
  onRegistrarPago,
  onRegistrarDevolucion,
  onEditarMonto,
  onDesinscribir,
  onExportarPdf,
  onReloadTour,
}: VagosInscritosPanelProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [reminderOpen, setReminderOpen] = useState(false);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [reminderBody, setReminderBody] = useState(
    "Mensaje de recordatorio: revisa el punto de encuentro y la hora de salida."
  );
  const [photosBody, setPhotosBody] = useState("Aquí tienes el enlace a las fotografías del tour.");
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedVagoDetail, setSelectedVagoDetail] = useState<Vago | null>(null);
  const [isLoadingVago, setIsLoadingVago] = useState(false);
  const [inscripcionToRemove, setInscripcionToRemove] = useState<Inscripcion | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  const handleViewVago = async (vagoId: string) => {
    setIsLoadingVago(true);
    setErrorMessage(null);
    try {
      const vago = await vagosService.getById(vagoId);
      if (vago) {
        setSelectedVagoDetail(vago);
      } else {
        setErrorMessage("No se encontró la información del vago.");
      }
    } catch (error) {
      setErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsLoadingVago(false);
    }
  };

  const activas = useMemo(
    () => inscripciones.filter((item) => item.estado !== "cancelado"),
    [inscripciones],
  );
  const visibles = useMemo(() => {
    const canceladasConCobro = inscripciones.filter(
      (item) => item.estado === "cancelado" && item.montoPagado > 0.01,
    );
    return [...activas, ...canceladasConCobro];
  }, [activas, inscripciones]);

  const handleSelectAll = (checked: boolean) => {
    setSelectedIds(checked ? new Set(activas.map((i) => i.id)) : new Set());
  };

  const handleSelectVisibleRows = (visibleRowKeys: string[], checked: boolean) => {
    const nextSelected = new Set(selectedIds);
    visibleRowKeys.forEach((id) => (checked ? nextSelected.add(id) : nextSelected.delete(id)));
    setSelectedIds(nextSelected);
  };

  const isPageFullySelected = (visibleRowKeys: string[]) =>
    visibleRowKeys.length > 0 && visibleRowKeys.every((id) => selectedIds.has(id));

  const handleSelectRow = (id: string, checked: boolean) => {
    const newSelected = new Set(selectedIds);
    if (checked) {
      newSelected.add(id);
    } else {
      newSelected.delete(id);
    }
    setSelectedIds(newSelected);
  };

  const sendBulk = async (send: (ids: string[]) => Promise<unknown>, close: () => void) => {
    setIsSending(true);
    setErrorMessage(null);
    try {
      await send(Array.from(selectedIds));
      close();
      setSelectedIds(new Set());
      await onReloadTour();
    } catch (error) {
      setErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsSending(false);
    }
  };

  const handleSendReminder = () =>
    sendBulk((ids) => notificacionesService.sendManualReminder(tourId, reminderBody, ids), () => setReminderOpen(false));

  const handleSendPhotos = () =>
    sendBulk((ids) => notificacionesService.sendPhotosLink(tourId, photosBody, ids), () => setPhotosOpen(false));

  const handleConfirmRemove = async () => {
    if (!inscripcionToRemove) {
      return;
    }
    setIsRemoving(true);
    try {
      await onDesinscribir(inscripcionToRemove.id);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(inscripcionToRemove.id);
        return next;
      });
      setInscripcionToRemove(null);
    } finally {
      setIsRemoving(false);
    }
  };

  const renderNameButton = (item: Inscripcion) => (
    <button
      className="min-h-9 text-left font-semibold text-accent underline-offset-2 hover:underline disabled:opacity-50"
      disabled={isLoadingVago}
      onClick={() => void handleViewVago(item.vagoId)}
      title="Ver detalles del vago"
      type="button"
    >
      {item.estado === "cancelado" ? `${item.vagoNombre} (cancelado)` : item.vagoNombre}
    </button>
  );

  const renderActions = (item: Inscripcion, isStacked: boolean) => (
    <InscripcionActions
      canViewFinancial={canViewFinancial}
      isReadOnly={isReadOnly}
      isStacked={isStacked}
      item={item}
      onEditarMonto={onEditarMonto}
      onRegistrarDevolucion={onRegistrarDevolucion}
      onRegistrarPago={onRegistrarPago}
      onRequestDesinscribir={setInscripcionToRemove}
    />
  );

  const selectionCheckbox = (item: Inscripcion) => (
    <input
      aria-label={`Seleccionar a ${item.vagoNombre}`}
      checked={selectedIds.has(item.id)}
      className="h-4 w-4 accent-accent"
      onChange={(event) => handleSelectRow(item.id, event.target.checked)}
      type="checkbox"
    />
  );

  const bulkFooter = (onCancel: () => void, onSend: () => Promise<void>) => (
    <>
      <Button onClick={onCancel} type="button" variant="secondary">
        Cancelar
      </Button>
      <Button isLoading={isSending} loadingLabel="Enviando..." onClick={() => void onSend()} type="button">
        Enviar a {selectedIds.size} vagos
      </Button>
    </>
  );

  return (
    <Card>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="flex items-center gap-2 font-heading text-xl">
          <Users aria-hidden="true" size={20} strokeWidth={1.8} />
          Vagos inscritos
        </h3>
        {!isReadOnly && selectedIds.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-md bg-accent/10 px-3 py-1.5 text-sm text-content">
            <span className="font-semibold">{selectedIds.size} seleccionados</span>
            <Button onClick={() => setReminderOpen(true)} size="sm" type="button" variant="secondary">
              <Mail aria-hidden="true" size={14} /> Enviar recordatorio
            </Button>
            <Button onClick={() => setPhotosOpen(true)} size="sm" type="button" variant="secondary">
              <ImageIcon aria-hidden="true" size={14} /> Enviar fotos
            </Button>
          </div>
        )}
      </div>

      {errorMessage && <AlertMessage type="error" message={errorMessage} className="mb-3" />}

      <Table
        emptyMessage="Aún no hay vagos inscritos en este tour."
        mobilePageSize={8}
        renderMobileToolbar={(visibleRowKeys) =>
          !isReadOnly && visibleRowKeys.length > 0 ? (
            <label className="flex min-h-11 items-center gap-2 rounded-md border border-separator bg-card-muted px-3 py-2 text-sm">
              <input
                checked={isPageFullySelected(visibleRowKeys)}
                className="h-4 w-4 accent-accent"
                onChange={(event) => handleSelectVisibleRows(visibleRowKeys, event.target.checked)}
                type="checkbox"
              />
              <span>Seleccionar todos en esta página ({visibleRowKeys.length})</span>
            </label>
          ) : null
        }
        headers={[
          ...(!isReadOnly
            ? [
                <input
                  aria-label="Seleccionar todos"
                  checked={activas.length > 0 && selectedIds.size === activas.length}
                  className="h-4 w-4 accent-accent"
                  key="select-all"
                  onChange={(e) => handleSelectAll(e.target.checked)}
                  title="Seleccionar todos"
                  type="checkbox"
                />,
              ]
            : []),
          "Nombre",
          "Teléfono",
          "Correo",
          "Pago preferido",
          ...(canViewFinancial ? ["Total", "Pagado", "Pendiente"] : []),
          "Acciones",
        ]}
        renderMobileCard={(row: TableRow) => {
          const item = visibles.find((inscripcion) => inscripcion.id === row.key);
          if (!item) {
            return null;
          }
          return (
            <DataCard
              key={item.id}
              leading={!isReadOnly ? selectionCheckbox(item) : undefined}
              title={renderNameButton(item)}
              fields={[
                { label: "Teléfono", value: item.vagoTelefono || EMPTY_VALUE },
                { label: "Correo", value: item.vagoEmail || EMPTY_VALUE },
                { label: "Pago preferido", value: <MetodoPreferidoCell metodo={item.metodoPagoPreferido} /> },
                ...(canViewFinancial
                  ? [
                      { label: "Total", value: <MontoTotalCell item={item} /> },
                      { label: "Pagado", value: `$${item.montoPagado.toFixed(2)}` },
                      { label: "Pendiente", value: <SaldoCell item={item} /> },
                    ]
                  : []),
              ]}
              actions={renderActions(item, true)}
            />
          );
        }}
        rows={visibles.map((item) => ({
          key: item.id,
          cells: [
            ...(!isReadOnly ? [selectionCheckbox(item)] : []),
            renderNameButton(item),
            item.vagoTelefono || EMPTY_VALUE,
            item.vagoEmail || EMPTY_VALUE,
            <MetodoPreferidoCell metodo={item.metodoPagoPreferido} />,
            ...(canViewFinancial
              ? [<MontoTotalCell item={item} />, `$${item.montoPagado.toFixed(2)}`, <SaldoCell item={item} />]
              : []),
            renderActions(item, false),
          ],
        }))}
      />

      <div className="mt-4 flex justify-end">
        {!isReadOnly && (
          <Button
            isLoading={isExportingPdf}
            loadingLabel="Exportando PDF..."
            onClick={() => void onExportarPdf()}
            type="button"
            variant="secondary"
          >
            <FileDown aria-hidden="true" size={16} strokeWidth={1.8} />
            Exportar listado PDF
          </Button>
        )}
      </div>

      <Modal
        footer={bulkFooter(() => setReminderOpen(false), handleSendReminder)}
        isOpen={reminderOpen}
        onClose={() => setReminderOpen(false)}
        size="md"
        title={`Enviar recordatorio a ${selectedIds.size} vagos`}
      >
        <Textarea
          hint="Los vagos sin email registrado no recibirán este mensaje."
          label="Mensaje (HTML simple)"
          onChange={(event) => setReminderBody(event.target.value)}
          rows={5}
          value={reminderBody}
        />
      </Modal>

      <Modal
        footer={bulkFooter(() => setPhotosOpen(false), handleSendPhotos)}
        isOpen={photosOpen}
        onClose={() => setPhotosOpen(false)}
        size="md"
        title={`Enviar fotos a ${selectedIds.size} vagos`}
      >
        <Textarea
          hint="Se adjuntará el enlace de la carpeta de Drive. Los vagos sin email no lo recibirán."
          label="Mensaje"
          onChange={(event) => setPhotosBody(event.target.value)}
          rows={4}
          value={photosBody}
        />
      </Modal>

      <Modal
        footer={
          <Button onClick={() => setSelectedVagoDetail(null)} type="button" variant="secondary">
            Cerrar
          </Button>
        }
        isOpen={Boolean(selectedVagoDetail)}
        onClose={() => setSelectedVagoDetail(null)}
        size="md"
        title="Detalles del vago"
      >
        {selectedVagoDetail ? <VagoDetail vago={selectedVagoDetail} /> : null}
      </Modal>

      <ConfirmDialog
        confirmLabel="Desinscribir"
        confirmingLabel="Desinscribiendo..."
        isConfirming={isRemoving}
        isDestructive
        isOpen={inscripcionToRemove !== null}
        message={
          inscripcionToRemove
            ? `${inscripcionToRemove.vagoNombre} dejará de ocupar un cupo en este tour. Sus pagos registrados se conservan.`
            : ""
        }
        onCancel={() => setInscripcionToRemove(null)}
        onConfirm={() => void handleConfirmRemove()}
        title="¿Desinscribir a este vago?"
      />
    </Card>
  );
}
