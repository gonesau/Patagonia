import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import type { Inscripcion } from "@/types/inscripcion.types";
import type { MetodoPagoCatalogo } from "@/types/metodoPago.types";
import type { SubmitResult } from "@/types/submitResult.types";

export interface RegistrarPagoModalSubmitPayload {
  inscripcionId: string;
  monto: number;
  metodoPagoId: string;
  metodoPagoNombre?: string;
  comprobantes: File[];
  notas?: string;
}

interface RegistrarPagoModalProps {
  isOpen: boolean;
  inscripcion: Inscripcion | null;
  paymentMethods: MetodoPagoCatalogo[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: RegistrarPagoModalSubmitPayload) => Promise<SubmitResult>;
}

type RegistrarPagoContentProps = Omit<RegistrarPagoModalProps, "isOpen" | "inscripcion"> & {
  inscripcion: Inscripcion;
};

export function RegistrarPagoModal({ isOpen, inscripcion, ...props }: RegistrarPagoModalProps) {
  if (!isOpen || !inscripcion) {
    return null;
  }
  return <RegistrarPagoContent key={inscripcion.id} inscripcion={inscripcion} {...props} />;
}

function RegistrarPagoContent({ inscripcion, paymentMethods, isSubmitting, onClose, onSubmit }: RegistrarPagoContentProps) {
  const saldo = Math.max(0, inscripcion.montoTotal - inscripcion.montoPagado);
  const [monto, setMonto] = useState<number>(saldo);
  const [metodoPagoId, setMetodoPagoId] = useState<string>("");
  const [comprobantes, setComprobantes] = useState<File[]>([]);
  const [notas, setNotas] = useState<string>("");
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async () => {
    setLocalError(null);
    if (!Number.isFinite(monto) || monto <= 0) {
      setLocalError("El monto del pago debe ser mayor a 0.");
      return;
    }
    if (monto > saldo) {
      setLocalError(`El monto no puede ser mayor al saldo pendiente ($${saldo.toFixed(2)}).`);
      return;
    }
    if (!metodoPagoId) {
      setLocalError("Seleccioná un método de pago.");
      return;
    }
    const metodoSeleccionado = paymentMethods.find((item) => item.id === metodoPagoId);
    const result = await onSubmit({
      inscripcionId: inscripcion.id,
      monto,
      metodoPagoId,
      metodoPagoNombre: metodoSeleccionado?.nombre,
      comprobantes,
      notas: notas.trim() ? notas.trim() : undefined,
    });
    if (!result.ok) {
      setLocalError(result.errorMessage);
      return;
    }
    onClose();
  };

  const contacto = [inscripcion.vagoTelefono, inscripcion.vagoEmail].filter(Boolean).join(" · ") || "—";

  return (
    <Modal
      footer={
        <>
          <Button disabled={isSubmitting} onClick={onClose} type="button" variant="secondary">
            Cancelar
          </Button>
          <Button
            disabled={saldo <= 0}
            isLoading={isSubmitting}
            loadingLabel="Registrando..."
            onClick={() => void handleSubmit()}
            type="button"
          >
            Registrar pago
          </Button>
        </>
      }
      isOpen
      onClose={onClose}
      size="md"
      title="Registrar pago"
    >
      <div className="space-y-4">
        <section className="grid gap-2 rounded-md border border-separator bg-card-muted px-4 py-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-content-secondary">Vago</p>
            <p className="font-semibold text-content">{inscripcion.vagoNombre}</p>
          </div>
          <div>
            <p className="text-content-secondary">Contacto</p>
            <p className="text-content">{contacto}</p>
          </div>
          <div>
            <p className="text-content-secondary">Monto acordado</p>
            <p className="font-mono text-content">${inscripcion.montoTotal.toFixed(2)}</p>
          </div>
          <div>
            <p className="text-content-secondary">Pagado</p>
            <p className="font-mono text-signal-success">${inscripcion.montoPagado.toFixed(2)}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-content-secondary">Saldo pendiente</p>
            <p className="font-mono text-lg font-semibold text-signal-danger">${saldo.toFixed(2)}</p>
          </div>
        </section>

        <Input
          data-autofocus
          disabled={isSubmitting}
          hint={`Hasta $${saldo.toFixed(2)}. Para un abono parcial escribe un monto menor.`}
          inputMode="decimal"
          isRequired
          label="Monto del pago (USD)"
          min={0}
          onChange={(event) => setMonto(Number(event.target.value))}
          step="0.01"
          type="number"
          value={monto}
        />

        <Select
          disabled={isSubmitting}
          isRequired
          label="Método de pago"
          onChange={(event) => setMetodoPagoId(event.target.value)}
          options={paymentMethods.map((item) => ({ value: item.id, label: item.nombre }))}
          placeholderOption="Selecciona un método"
          value={metodoPagoId}
        />

        <label className="flex flex-col gap-1 text-sm text-content">
          <span className="font-medium">Comprobantes (opcional)</span>
          <input
            accept="image/*,.pdf,application/pdf"
            className="text-sm file:mr-3 file:min-h-10 file:rounded-md file:border-0 file:bg-accent/10 file:px-3 file:font-semibold file:text-accent"
            disabled={isSubmitting}
            multiple
            onChange={(event) => setComprobantes(Array.from(event.target.files ?? []))}
            type="file"
          />
          <span className="text-xs text-content-secondary">Imágenes o PDF de la transferencia o recibo.</span>
        </label>

        <Textarea
          disabled={isSubmitting}
          label="Notas (opcional)"
          maxLength={200}
          onChange={(event) => setNotas(event.target.value)}
          rows={2}
          value={notas}
        />

        {localError ? <AlertMessage message={localError} type="error" /> : null}
      </div>
    </Modal>
  );
}
