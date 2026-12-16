import { useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { MOTIVO_DEVOLUCION_MIN_LENGTH, normalizarSaldosInscripcion, remanenteDevolviblePago } from "@/domain/ledgerInscripcion";
import type { Inscripcion } from "@/types/inscripcion.types";
import type { MetodoPagoCatalogo } from "@/types/metodoPago.types";
import type { Pago } from "@/types/pago.types";
import type { SubmitResult } from "@/types/submitResult.types";

export interface RegistrarDevolucionModalSubmitPayload {
  inscripcionId: string;
  monto: number;
  metodoPagoId: string;
  metodoPagoNombre?: string;
  motivo: string;
  pagoOrigenId?: string;
  comprobantes: File[];
}

interface RegistrarDevolucionModalProps {
  isOpen: boolean;
  inscripcion: Inscripcion | null;
  pagos: Pago[];
  paymentMethods: MetodoPagoCatalogo[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: RegistrarDevolucionModalSubmitPayload) => Promise<SubmitResult>;
}

type RegistrarDevolucionContentProps = Omit<RegistrarDevolucionModalProps, "isOpen" | "inscripcion"> & {
  inscripcion: Inscripcion;
};

export function RegistrarDevolucionModal({ isOpen, inscripcion, ...props }: RegistrarDevolucionModalProps) {
  if (!isOpen || !inscripcion) {
    return null;
  }
  return <RegistrarDevolucionContent key={inscripcion.id} inscripcion={inscripcion} {...props} />;
}

function RegistrarDevolucionContent({
  inscripcion,
  pagos,
  paymentMethods,
  isSubmitting,
  onClose,
  onSubmit,
}: RegistrarDevolucionContentProps) {
  const netoCobrado = normalizarSaldosInscripcion(inscripcion).montoPagado;

  const pagosDeInscripcion = useMemo(
    () => pagos.filter((pago) => pago.inscripcionId === inscripcion.id && pago.monto > 0),
    [inscripcion.id, pagos],
  );

  const [monto, setMonto] = useState<number>(netoCobrado);
  const [metodoPagoId, setMetodoPagoId] = useState<string>("");
  const [pagoOrigenId, setPagoOrigenId] = useState<string>("");
  const [motivo, setMotivo] = useState<string>("");
  const [comprobantes, setComprobantes] = useState<File[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);

  const remanenteOrigen = useMemo(() => {
    if (!pagoOrigenId) {
      return netoCobrado;
    }
    const pago = pagosDeInscripcion.find((item) => item.id === pagoOrigenId);
    if (!pago) {
      return 0;
    }
    return remanenteDevolviblePago(pago.monto, pago.montoDevuelto ?? 0);
  }, [netoCobrado, pagoOrigenId, pagosDeInscripcion]);

  const maximo = Math.min(netoCobrado, remanenteOrigen);

  const handleSubmit = async () => {
    setLocalError(null);
    if (!Number.isFinite(monto) || monto <= 0) {
      setLocalError("El monto de la devolución debe ser mayor a 0.");
      return;
    }
    if (monto > maximo + 0.01) {
      setLocalError(`El monto no puede superar $${maximo.toFixed(2)}.`);
      return;
    }
    if (!metodoPagoId) {
      setLocalError("Seleccioná el método con el que se devuelve el dinero.");
      return;
    }
    if (motivo.trim().length < MOTIVO_DEVOLUCION_MIN_LENGTH) {
      setLocalError(`El motivo es obligatorio y debe tener al menos ${MOTIVO_DEVOLUCION_MIN_LENGTH} caracteres.`);
      return;
    }
    const metodoSeleccionado = paymentMethods.find((item) => item.id === metodoPagoId);
    const result = await onSubmit({
      inscripcionId: inscripcion.id,
      monto,
      metodoPagoId,
      metodoPagoNombre: metodoSeleccionado?.nombre,
      motivo: motivo.trim(),
      pagoOrigenId: pagoOrigenId || undefined,
      comprobantes,
    });
    if (!result.ok) {
      setLocalError(result.errorMessage);
      return;
    }
    onClose();
  };

  const hasNothingToRefund = netoCobrado <= 0.01;
  const pagoOrigenOptions = pagosDeInscripcion.map((pago) => ({
    value: pago.id,
    label: `$${pago.monto.toFixed(2)} · ${pago.metodoPago} · remanente $${remanenteDevolviblePago(pago.monto, pago.montoDevuelto ?? 0).toFixed(2)}`,
  }));
  const metodoOptions = paymentMethods.map((item) => ({ value: item.id, label: item.nombre }));

  return (
    <Modal
      footer={
        <>
          <Button disabled={isSubmitting} onClick={onClose} type="button" variant="secondary">
            Cancelar
          </Button>
          <Button
            disabled={hasNothingToRefund}
            isLoading={isSubmitting}
            loadingLabel="Registrando..."
            onClick={() => void handleSubmit()}
            type="button"
            variant="danger"
          >
            Registrar devolución
          </Button>
        </>
      }
      isOpen
      onClose={onClose}
      size="md"
      title="Registrar devolución"
    >
      <div className="space-y-4">
        <section className="grid gap-2 rounded-lg border border-separator bg-card-muted px-4 py-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-content-secondary">Vago</p>
            <p className="font-semibold text-content">{inscripcion.vagoNombre}</p>
          </div>
          <div>
            <p className="text-content-secondary">Neto cobrado</p>
            <p className="font-mono text-lg font-semibold text-content">${netoCobrado.toFixed(2)}</p>
          </div>
        </section>

        {hasNothingToRefund ? (
          <AlertMessage message="Esta inscripción no tiene pagos netos para devolver." type="info" />
        ) : null}

        <Select
          disabled={isSubmitting}
          hint="Vincularla permite saber de qué pago sale el dinero."
          label="Pago de origen (opcional)"
          onChange={(event) => setPagoOrigenId(event.target.value)}
          options={pagoOrigenOptions}
          placeholderOption="Sin vincular a un pago"
          value={pagoOrigenId}
        />

        <Input
          data-autofocus
          disabled={isSubmitting}
          hint={`Máximo $${maximo.toFixed(2)}`}
          isRequired
          label="Monto a devolver (USD)"
          min={0}
          onChange={(event) => setMonto(Number(event.target.value))}
          step="0.01"
          type="number"
          value={monto}
        />

        <Select
          disabled={isSubmitting}
          isRequired
          label="Método de devolución"
          onChange={(event) => setMetodoPagoId(event.target.value)}
          options={metodoOptions}
          placeholderOption="Seleccioná un método"
          value={metodoPagoId}
        />

        <Textarea
          disabled={isSubmitting}
          hint={`Mínimo ${MOTIVO_DEVOLUCION_MIN_LENGTH} caracteres. Queda en el historial de la inscripción.`}
          isRequired
          label="Motivo"
          maxLength={500}
          onChange={(event) => setMotivo(event.target.value)}
          value={motivo}
        />

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-content">Comprobantes (opcional)</span>
          <input
            accept="image/*,.pdf,application/pdf"
            className="text-sm text-content-secondary file:mr-3 file:min-h-9 file:rounded-md file:border-0 file:bg-accent/10 file:px-3 file:text-sm file:font-medium file:text-accent"
            disabled={isSubmitting}
            multiple
            onChange={(event) => setComprobantes(Array.from(event.target.files ?? []))}
            type="file"
          />
          <span className="text-xs text-content-secondary">Imágenes o PDF.</span>
        </label>

        {localError ? <AlertMessage message={localError} type="error" /> : null}
      </div>
    </Modal>
  );
}
