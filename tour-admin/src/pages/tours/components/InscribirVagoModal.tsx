import { useCallback, useMemo, useState } from "react";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Autocomplete, type AutocompleteOption } from "@/components/ui/Autocomplete";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { Select } from "@/components/ui/Select";
import { vagosService } from "@/services/vagosService";
import type { Vago } from "@/types/vago.types";
import type { MetodoPagoCatalogo } from "@/types/metodoPago.types";
import type { SubmitResult } from "@/types/submitResult.types";

export interface InscripcionPanelSubmitPayload {
  vago: Vago;
  montoTotal: number;
  pagoInicial: {
    monto: number;
    metodoPagoId: string;
    metodoPagoNombre?: string;
    comprobante: File | null;
  } | null;
}

interface InscribirVagoModalProps {
  isOpen: boolean;
  onClose: () => void;
  cuposDisponibles: number;
  isSubmitting: boolean;
  isReadOnly: boolean;
  paymentMethods: MetodoPagoCatalogo[];
  onSubmit: (payload: InscripcionPanelSubmitPayload) => Promise<SubmitResult>;
}

function describeEstadoPago(anticipo: number, total: number): {
  label: string;
  badgeClass: string;
} {
  if (anticipo <= 0) {
    return { label: "Pago Pendiente", badgeClass: "bg-signal-danger/10 text-signal-danger" };
  }
  if (anticipo >= total) {
    return { label: "Pago Completado", badgeClass: "bg-signal-success/10 text-signal-success" };
  }
  return { label: "Pago Parcial", badgeClass: "bg-signal-warning-fill/20 text-signal-warning" };
}

function vagoToOption(vago: Vago): AutocompleteOption {
  return {
    id: vago.id,
    label: `${vago.nombre} ${vago.apellido}`,
    sublabel: vago.email ?? vago.telefono ?? undefined,
  };
}

export function InscribirVagoModal({
  isOpen,
  onClose,
  cuposDisponibles,
  isSubmitting,
  isReadOnly,
  paymentMethods,
  onSubmit,
}: InscribirVagoModalProps) {
  const [selectedOption, setSelectedOption] = useState<AutocompleteOption | null>(null);
  const [selectedVago, setSelectedVago] = useState<Vago | null>(null);
  const [montoTotal, setMontoTotal] = useState<number>(0);
  const [anticipo, setAnticipo] = useState<number>(0);
  const [metodoPagoId, setMetodoPagoId] = useState<string>("");
  const [comprobante, setComprobante] = useState<File | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const loadVagoOptions = useCallback(async (query: string): Promise<AutocompleteOption[]> => {
    const page = await vagosService.listPage({ searchTerm: query, pageSize: 15 });
    return page.items.map(vagoToOption);
  }, []);

  const handleSelectVago = async (option: AutocompleteOption | null) => {
    setLocalError(null);
    setSelectedOption(option);
    if (!option) {
      setSelectedVago(null);
      return;
    }
    try {
      const vago = await vagosService.getById(option.id);
      if (!vago) {
        setLocalError("No se encontró el vago seleccionado.");
        setSelectedOption(null);
        setSelectedVago(null);
        return;
      }
      setSelectedVago(vago);
    } catch {
      setLocalError("No fue posible cargar los datos del vago seleccionado.");
      setSelectedOption(null);
      setSelectedVago(null);
    }
  };

  const resetForm = () => {
    setSelectedOption(null);
    setSelectedVago(null);
    setMontoTotal(0);
    setAnticipo(0);
    setMetodoPagoId("");
    setComprobante(null);
    setLocalError(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const estadoPago = useMemo(
    () => describeEstadoPago(anticipo, montoTotal),
    [anticipo, montoTotal],
  );

  const tieneAnticipo = anticipo > 0;

  const handleSubmit = async () => {
    setLocalError(null);
    if (!selectedVago) {
      setLocalError("Buscá y seleccioná un vago para inscribir.");
      return;
    }
    if (!Number.isFinite(montoTotal) || montoTotal <= 0) {
      setLocalError("El monto acordado debe ser mayor a 0.");
      return;
    }
    if (tieneAnticipo && anticipo > montoTotal) {
      setLocalError("El anticipo no puede ser mayor al monto acordado.");
      return;
    }
    if (tieneAnticipo && !metodoPagoId) {
      setLocalError("Seleccioná un método de pago para el anticipo.");
      return;
    }
    const metodoSeleccionado = paymentMethods.find((item) => item.id === metodoPagoId);
    const payload: InscripcionPanelSubmitPayload = {
      vago: selectedVago,
      montoTotal,
      pagoInicial: tieneAnticipo
        ? {
            monto: anticipo,
            metodoPagoId,
            metodoPagoNombre: metodoSeleccionado?.nombre,
            comprobante,
          }
        : null,
    };
    const result = await onSubmit(payload);
    if (!result.ok) {
      setLocalError(result.errorMessage);
      return;
    }
    handleClose();
  };

  const disableForm = isSubmitting || isReadOnly || cuposDisponibles <= 0;

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Inscribir vago" size="md">
      <p className="mb-3 text-sm text-content-secondary">Cupos disponibles: {cuposDisponibles}</p>

      {isReadOnly ? (
        <p className="text-sm text-content-secondary">Solo lectura: tu rol no puede inscribir vagos.</p>
      ) : (
        <div className="flex flex-col gap-3">
          <Autocomplete
            disabled={disableForm}
            emptyMessage="No se encontraron vagos."
            label="Buscar vago (por nombre o email)"
            loadOptions={loadVagoOptions}
            minQueryLength={2}
            onSelect={handleSelectVago}
            placeholder="Escribí al menos 2 letras..."
            selected={selectedOption}
          />

          <Input
            disabled={disableForm}
            label="Monto acordado (USD)"
            min={0}
            onChange={(event) => setMontoTotal(Number(event.target.value))}
            step="0.01"
            type="number"
            value={montoTotal}
          />

          <div className="rounded-md border border-dashed border-separator bg-surface p-3">
            <p className="mb-2 text-sm font-semibold text-content">
              Pago inicial (opcional)
            </p>
            <p className="mb-3 text-xs text-content-secondary">
              Dejá el monto en 0 para inscribir sin pago. El estado se calcula automáticamente.
            </p>

            <Input
              disabled={disableForm}
              label="Monto del anticipo (USD)"
              min={0}
              onChange={(event) => setAnticipo(Number(event.target.value))}
              step="0.01"
              type="number"
              value={anticipo}
            />

            {tieneAnticipo ? (
              <>
                <div className="mt-2">
                  <Select
                    disabled={disableForm}
                    isRequired
                    label="Método de pago"
                    onChange={(event) => setMetodoPagoId(event.target.value)}
                    options={paymentMethods.map((item) => ({ value: item.id, label: item.nombre }))}
                    placeholderOption="Seleccioná un método"
                    value={metodoPagoId}
                  />
                </div>

                <label className="mt-2 flex flex-col gap-1 text-sm">
                  <span className="font-medium">Comprobante (opcional)</span>
                  <input
                    accept="image/*,.pdf,application/pdf"
                    className="text-sm"
                    disabled={disableForm}
                    onChange={(event) => setComprobante(event.target.files?.[0] ?? null)}
                    type="file"
                  />
                </label>
              </>
            ) : null}
          </div>

          {montoTotal > 0 ? (
            <div className="flex items-center justify-between rounded-md bg-accent/5 px-3 py-2 text-sm">
              <span className="text-content-secondary">Estado al inscribir:</span>
              <span
                className={`rounded px-2 py-0.5 text-xs font-semibold ${estadoPago.badgeClass}`}
              >
                {estadoPago.label}
              </span>
            </div>
          ) : null}

          {localError ? <AlertMessage message={localError} type="error" /> : null}

          <div className="flex justify-end gap-2 mt-4">
            <Button disabled={disableForm} variant="ghost" onClick={handleClose}>
              Cancelar
            </Button>
            <Button disabled={disableForm} onClick={() => void handleSubmit()}>
              {isSubmitting ? "Inscribiendo..." : "Inscribir vago"}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
