import { CheckCircle2 } from "lucide-react";
import type { OpcionesPago } from "@/types/opcionesPago.types";
import type { TourRegistroResumen } from "../hooks/useRegistroPublico";
import { OpcionesPagoSection } from "./pago/OpcionesPagoSection";

interface PasoExitoProps {
  tour: TourRegistroResumen;
  token: string;
  opcionesPago: OpcionesPago | null;
}

export function PasoExito({ tour, token, opcionesPago }: PasoExitoProps) {
  return (
    <div className="space-y-5 text-center">
      <CheckCircle2 aria-hidden="true" className="mx-auto text-signal-success" size={56} strokeWidth={1.75} />
      <div className="space-y-1">
        <h2 className="font-heading text-2xl text-content outline-none" data-registro-step-heading tabIndex={-1}>
          Inscripción confirmada
        </h2>
        <p className="text-sm text-content-secondary">
          Ya tenés tu lugar en <span className="font-semibold text-content">{tour.nombre}</span>
          {tour.fecha ? ` para el ${tour.fecha}` : ""}.
        </p>
      </div>
      <OpcionesPagoSection opciones={opcionesPago} token={token} />
      <div className="rounded-lg border border-separator bg-card-muted p-4 text-left text-sm">
        <p className="mb-2 font-semibold text-content">¿Qué sigue?</p>
        <ol className="list-decimal space-y-1 pl-5 text-content-secondary">
          <li>La administración revisará tu inscripción.</li>
          <li>Cuando recibamos tu pago, lo confirmaremos por teléfono o WhatsApp.</li>
          <li>Antes de la salida recibirás el punto de encuentro y la hora.</li>
        </ol>
      </div>
      <p className="text-xs text-content-secondary">
        También te enviamos esta información por correo. Podés volver a abrir este enlace para ver las opciones de pago.
      </p>
    </div>
  );
}
