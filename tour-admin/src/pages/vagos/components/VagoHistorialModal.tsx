import { Modal } from "@/components/ui/Modal";
import { Table } from "@/components/ui/Table";
import { AlertMessage } from "@/components/ui/AlertMessage";
import type { Vago } from "@/types/vago.types";

interface VagoHistorialModalProps {
  vago: Vago | null;
  rows: Array<[string, string, string, string, string, string]>;
  isLoading: boolean;
  isNotAvailable?: boolean;
  onClose: () => void;
}

export function VagoHistorialModal({ vago, rows, isLoading, isNotAvailable, onClose }: VagoHistorialModalProps) {
  return (
    <Modal
      isOpen={Boolean(vago)}
      onClose={onClose}
      size="lg"
      fullScreenOnMobile
      title={vago ? `Historial — ${vago.nombre} ${vago.apellido}` : "Historial"}
    >
      {isLoading ? <p className="text-sm text-content-secondary">Cargando...</p> : null}
      {isNotAvailable ? (
        <AlertMessage
          type="warning"
          message="El historial de inscripciones no está disponible para tu rol. Contacta a un administrador para más información."
          className="mb-3"
        />
      ) : null}
      {!isLoading && !isNotAvailable ? (
        <Table
          emptyMessage="No hay inscripciones registradas."
          headers={["Tour", "Fecha tour", "Monto total", "Pagado", "Saldo", "Estado pago"]}
          mobilePageSize={5}
          rows={rows}
        />
      ) : null}
    </Modal>
  );
}
