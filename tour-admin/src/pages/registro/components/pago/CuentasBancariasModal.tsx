import { Landmark } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { ETIQUETA_TIPO_CUENTA } from "@/types/cuentaBancaria.types";
import type { OpcionesPago } from "@/types/opcionesPago.types";
import { BotonCopiar } from "./BotonCopiar";

interface CuentasBancariasModalProps {
  isOpen: boolean;
  opciones: Pick<OpcionesPago, "cuentas" | "montoTotal" | "conceptoSugerido">;
  onClose: () => void;
}

export function CuentasBancariasModal({ isOpen, opciones, onClose }: CuentasBancariasModalProps) {
  const { cuentas, montoTotal, conceptoSugerido } = opciones;

  return (
    <Modal
      isOpen={isOpen}
      title="Cuentas para transferencia"
      onClose={onClose}
      size="md"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Cerrar
        </Button>
      }
    >
      <div className="space-y-4 text-sm">
        <p className="text-content-secondary">
          Elegí una de nuestras cuentas, hacé la transferencia y envianos tu comprobante por WhatsApp o correo
          indicando tu nombre.
        </p>
        <ul className="space-y-3">
          {cuentas.map((cuenta) => (
            <li key={`${cuenta.banco}-${cuenta.numeroCuenta}`} className="rounded-lg border border-separator bg-card-muted p-3">
              <p className="flex items-center gap-2 font-semibold text-content">
                <Landmark aria-hidden="true" className="text-accent" size={16} />
                {cuenta.banco}
              </p>
              <p className="text-content-secondary">
                {cuenta.titular} - Cuenta {ETIQUETA_TIPO_CUENTA[cuenta.tipoCuenta].toLowerCase()}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="select-all font-mono text-base text-content">{cuenta.numeroCuenta}</span>
                <BotonCopiar label="Copiar número de cuenta" texto={cuenta.numeroCuenta} />
              </div>
            </li>
          ))}
        </ul>
        <div className="space-y-2 rounded-lg border border-separator p-3">
          {montoTotal > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-content-secondary">Monto:</span>
              <span className="font-mono font-semibold">${montoTotal.toFixed(2)}</span>
              <BotonCopiar label="Copiar monto" texto={montoTotal.toFixed(2)} />
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-content-secondary">Concepto sugerido:</span>
            <span className="font-medium">{conceptoSugerido}</span>
            <BotonCopiar label="Copiar concepto" texto={conceptoSugerido} />
          </div>
        </div>
      </div>
    </Modal>
  );
}
