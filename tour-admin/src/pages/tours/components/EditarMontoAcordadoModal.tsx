import { useState } from "react";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import type { Inscripcion } from "@/types/inscripcion.types";
import type { SubmitResult } from "@/types/submitResult.types";

interface EditarMontoAcordadoModalProps {
  isOpen: boolean;
  inscripcion: Inscripcion | null;
  precioSugerido?: number;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (inscripcionId: string, nuevoMonto: number) => Promise<SubmitResult>;
}

type EditarMontoAcordadoContentProps = Omit<EditarMontoAcordadoModalProps, "isOpen" | "inscripcion"> & {
  inscripcion: Inscripcion;
};

function initialMonto(inscripcion: Inscripcion, precioSugerido?: number): number {
  if (inscripcion.montoTotal > 0) {
    return inscripcion.montoTotal;
  }
  return precioSugerido ?? 0;
}

export function EditarMontoAcordadoModal({ isOpen, inscripcion, ...props }: EditarMontoAcordadoModalProps) {
  if (!isOpen || !inscripcion) {
    return null;
  }
  return <EditarMontoAcordadoContent key={inscripcion.id} inscripcion={inscripcion} {...props} />;
}

function EditarMontoAcordadoContent({ inscripcion, precioSugerido, isSubmitting, onClose, onSubmit }: EditarMontoAcordadoContentProps) {
  const [monto, setMonto] = useState<number>(() => initialMonto(inscripcion, precioSugerido));
  const [localError, setLocalError] = useState<string | null>(null);

  const montoCobrado = inscripcion.montoPagado;

  const handleSubmit = async () => {
    setLocalError(null);
    if (!Number.isFinite(monto) || monto < 0) {
      setLocalError("Escribe un monto igual o mayor a $0.00.");
      return;
    }
    if (monto + 0.01 < montoCobrado) {
      setLocalError(`El monto no puede ser menor a lo ya cobrado ($${montoCobrado.toFixed(2)}).`);
      return;
    }
    const result = await onSubmit(inscripcion.id, monto);
    if (!result.ok) {
      setLocalError(result.errorMessage);
      return;
    }
    onClose();
  };

  return (
    <Modal
      footer={
        <>
          <Button disabled={isSubmitting} onClick={onClose} type="button" variant="secondary">
            Cancelar
          </Button>
          <Button isLoading={isSubmitting} loadingLabel="Guardando..." onClick={() => void handleSubmit()} type="button">
            Guardar monto
          </Button>
        </>
      }
      isOpen
      onClose={onClose}
      size="sm"
      title="Monto acordado"
    >
      <div className="space-y-4">
        <p className="text-sm text-content-secondary">
          Define cuánto pagará <span className="font-semibold text-content">{inscripcion.vagoNombre}</span> por este tour. El
          saldo pendiente se recalcula con este valor.
        </p>
        {inscripcion.origen === "link_registro" && inscripcion.montoTotal <= 0 ? (
          <AlertMessage message="Este vago se inscribió por link y aún no tiene monto asignado." type="info" />
        ) : null}
        <Input
          data-autofocus
          disabled={isSubmitting}
          hint={
            montoCobrado > 0
              ? `Ya cobrado: $${montoCobrado.toFixed(2)}. El monto no puede ser menor.`
              : precioSugerido
                ? `Precio de venta del tour: $${precioSugerido.toFixed(2)}.`
                : undefined
          }
          inputMode="decimal"
          isRequired
          label="Monto acordado (USD)"
          min={0}
          onChange={(event) => setMonto(Number(event.target.value))}
          step="0.01"
          type="number"
          value={monto}
        />
        {localError ? <AlertMessage message={localError} type="error" /> : null}
      </div>
    </Modal>
  );
}
