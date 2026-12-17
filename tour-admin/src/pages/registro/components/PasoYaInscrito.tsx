import { BadgeCheck } from "lucide-react";
import type { OpcionesPago } from "@/types/opcionesPago.types";
import type { TourRegistroResumen } from "../hooks/useRegistroPublico";
import { OpcionesPagoSection } from "./pago/OpcionesPagoSection";

interface PasoYaInscritoProps {
  tour: TourRegistroResumen;
  token: string;
  opcionesPago: OpcionesPago;
}

export function PasoYaInscrito({ tour, token, opcionesPago }: PasoYaInscritoProps) {
  return (
    <div className="space-y-5 text-center">
      <BadgeCheck aria-hidden="true" className="mx-auto text-signal-success" size={56} strokeWidth={1.75} />
      <div className="space-y-1">
        <h2 className="font-heading text-2xl text-content outline-none" data-registro-step-heading tabIndex={-1}>
          Ya estás inscrito
        </h2>
        <p className="text-sm text-content-secondary">
          Tu lugar en <span className="font-semibold text-content">{tour.nombre}</span> está reservado. Si aún no
          pagaste, acá tenés las opciones.
        </p>
      </div>
      <OpcionesPagoSection opciones={opcionesPago} token={token} />
    </div>
  );
}
