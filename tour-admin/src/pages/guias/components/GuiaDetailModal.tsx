import { EntityDetailModal, type EntityDetailField } from "@/components/entity/EntityDetailModal";
import type { Guia } from "@/types/guia.types";
import { formatDui, formatPhone } from "@/utils/inputMasks";

interface GuiaDetailModalProps {
  guia: Guia | null;
  onClose: () => void;
}

function buildGuiaDetailFields(guia: Guia): EntityDetailField[] {
  const fields: EntityDetailField[] = [
    {
      label: "Nombre completo",
      value: `${guia.nombre} ${guia.apellido}`,
    },
    {
      label: "DUI",
      value: formatDui(guia.dui),
    },
    {
      label: "Teléfono",
      value: formatPhone(guia.telefono),
    },
    {
      label: "Correo",
      value: <span className="break-all">{guia.email}</span>,
    },
    {
      label: "Estado",
      value: <span className="capitalize">{guia.estado}</span>,
    },
    {
      label: "Especialidad",
      value: guia.especialidad || "—",
    },
    {
      label: "Grupo Sanguíneo",
      value: guia.grupoSanguineo || "—",
    },
    {
      label: "Contacto Emergencia",
      value: `${guia.contactoEmergenciaNombre} - ${formatPhone(guia.contactoEmergenciaTel)}`,
    },
  ];

  if (guia.alergias) {
    fields.push({
      label: "Alergias",
      value: <p className="whitespace-pre-wrap text-signal-danger">{guia.alergias}</p>,
    });
  }

  if (guia.condicionesMedicas) {
    fields.push({
      label: "Condiciones médicas",
      value: <p className="whitespace-pre-wrap text-signal-danger">{guia.condicionesMedicas}</p>,
    });
  }

  return fields;
}

export function GuiaDetailModal({ guia, onClose }: GuiaDetailModalProps) {
  return (
    <EntityDetailModal
      isOpen={Boolean(guia)}
      title="Detalles del guía"
      fields={guia ? buildGuiaDetailFields(guia) : []}
      onClose={onClose}
    />
  );
}
