import { Modal } from "@/components/ui/Modal";
import { Table } from "@/components/ui/Table";
import type { TourPlantilla } from "@/types/tour.types";

interface PlantillaHistorialModalProps {
  plantilla: TourPlantilla | null;
  rows: Array<[string, string, string, string, string]>;
  isLoading: boolean;
  onClose: () => void;
}

export function PlantillaHistorialModal({
  plantilla,
  rows,
  isLoading,
  onClose,
}: PlantillaHistorialModalProps) {
  return (
    <Modal
      isOpen={Boolean(plantilla)}
      onClose={onClose}
      size="lg"
      fullScreenOnMobile
      title={plantilla ? `Ocurrencias — ${plantilla.nombre}` : "Historial"}
    >
      {isLoading ? <p className="text-sm text-content-secondary">Cargando...</p> : null}
      <Table
        emptyMessage="No hay ocurrencias para esta plantilla."
        headers={["Fecha", "Estado", "Inscritos", "Ingresos", "Margen"]}
        mobilePageSize={5}
        rows={rows}
      />
    </Modal>
  );
}
