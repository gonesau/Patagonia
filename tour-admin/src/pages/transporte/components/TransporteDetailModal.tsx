import { EntityDetailModal, type EntityDetailField } from "@/components/entity/EntityDetailModal";
import type { Transporte } from "@/types/transporte.types";
import { formatPhone, formatPlate } from "@/utils/inputMasks";

interface TransporteDetailModalProps {
  unidad: Transporte | null;
  onClose: () => void;
}

function buildTransporteDetailFields(unidad: Transporte): EntityDetailField[] {
  return [
    {
      label: "Empresa",
      value: unidad.empresa,
    },
    {
      label: "Tipo de vehículo",
      value: unidad.tipoVehiculoNombreSnapshot || "—",
    },
    {
      label: "Capacidad",
      value: `${unidad.capacidad} pasajeros`,
    },
    {
      label: "Marca",
      value: unidad.marca,
    },
    {
      label: "Modelo / Año",
      value: `${unidad.modelo}${unidad.anio ? ` (${unidad.anio})` : ""}`,
    },
    {
      label: "Placa",
      value: formatPlate(unidad.placa),
    },
    {
      label: "Estado",
      value: <span className="capitalize">{unidad.activo ? "Activa" : "Inactiva"}</span>,
    },
    {
      label: "Motorista",
      value: `${unidad.motorista} - ${unidad.telefonoMotorista ? formatPhone(unidad.telefonoMotorista) : "—"}`,
    },
  ];
}

export function TransporteDetailModal({ unidad, onClose }: TransporteDetailModalProps) {
  return (
    <EntityDetailModal
      isOpen={Boolean(unidad)}
      title="Detalles del transporte"
      fields={unidad ? buildTransporteDetailFields(unidad) : []}
      onClose={onClose}
    />
  );
}
