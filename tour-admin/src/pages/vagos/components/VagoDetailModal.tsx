import { EntityDetailModal, type EntityDetailField } from "@/components/entity/EntityDetailModal";
import type { Vago } from "@/types/vago.types";
import { calculateAgeLabel, toValidDate } from "@/utils/dateValue";
import { formatDui, formatPhone } from "@/utils/inputMasks";

interface VagoDetailModalProps {
  vago: Vago | null;
  onClose: () => void;
}

function toDateInputValue(value: unknown): string {
  const date = toValidDate(value);
  if (!date) {
    return "";
  }
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function buildVagoDetailFields(vago: Vago): EntityDetailField[] {
  const fields: EntityDetailField[] = [
    {
      label: "Nombre completo",
      value: `${vago.nombre} ${vago.apellido}`,
    },
    {
      label: "DUI",
      value: vago.dui ? formatDui(vago.dui) : "—",
    },
    {
      label: "Teléfono",
      value: vago.telefono ? formatPhone(vago.telefono) : "—",
    },
    {
      label: "WhatsApp",
      value: vago.telefonoWhatsapp ? formatPhone(vago.telefonoWhatsapp) : "—",
    },
    {
      label: "Correo",
      value: <span className="break-all">{vago.email ?? "—"}</span>,
    },
    {
      label: "Edad / Fecha Nac.",
      value: `${calculateAgeLabel(vago.fechaNacimiento, "N/A")} años (${
        vago.fechaNacimiento ? toDateInputValue(vago.fechaNacimiento) : "—"
      })`,
    },
    {
      label: "Género",
      value: <span className="capitalize">{vago.genero || "—"}</span>,
    },
    {
      label: "Nivel Experiencia",
      value: <span className="capitalize">{vago.nivelExperiencia ?? "—"}</span>,
    },
    {
      label: "Contacto Emergencia",
      value:
        vago.contactoEmergenciaNombre || vago.contactoEmergenciaTel
          ? `${vago.contactoEmergenciaNombre ?? "—"} (${vago.contactoEmergenciaRelacion ?? "—"}) - ${
              vago.contactoEmergenciaTel ? formatPhone(vago.contactoEmergenciaTel) : "—"
            }`
          : "—",
    },
  ];

  if (vago.restriccionesMedicas) {
    fields.push({
      label: "Restricciones médicas",
      value: <p className="whitespace-pre-wrap text-signal-danger">{vago.restriccionesMedicas}</p>,
    });
  }

  if (vago.notasInternas) {
    fields.push({
      label: "Notas internas",
      value: <p className="whitespace-pre-wrap">{vago.notasInternas}</p>,
    });
  }

  return fields;
}

export function VagoDetailModal({ vago, onClose }: VagoDetailModalProps) {
  return (
    <EntityDetailModal
      isOpen={Boolean(vago)}
      title="Detalles del vago"
      fields={vago ? buildVagoDetailFields(vago) : []}
      onClose={onClose}
    />
  );
}
