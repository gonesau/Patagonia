import { Banknote, CreditCard, ExternalLink, Landmark, type LucideIcon } from "lucide-react";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { Button } from "@/components/ui/Button";
import type { MetodoPagoPreferido, OpcionesPago } from "@/types/opcionesPago.types";
import { useOpcionesPago } from "../../hooks/useOpcionesPago";
import { CuentasBancariasModal } from "./CuentasBancariasModal";

interface OpcionesPagoSectionProps {
  token: string;
  opciones: OpcionesPago | null;
}

interface MetodoDisponible {
  id: MetodoPagoPreferido;
  titulo: string;
  descripcion: string;
  Icono: LucideIcon;
}

function listarMetodosDisponibles(opciones: OpcionesPago): MetodoDisponible[] {
  const metodos: MetodoDisponible[] = [];
  if (opciones.linkPagoWompi) {
    metodos.push({
      id: "tarjeta",
      titulo: "Tarjeta de débito o crédito",
      descripcion: "Pagá en línea de forma segura con Wompi.",
      Icono: CreditCard,
    });
  }
  if (opciones.cuentas.length > 0) {
    metodos.push({
      id: "transferencia",
      titulo: "Transferencia bancaria",
      descripcion: "Mirá nuestras cuentas y copiá el número con un clic.",
      Icono: Landmark,
    });
  }
  if (opciones.instruccionesEfectivo) {
    metodos.push({
      id: "efectivo",
      titulo: "Efectivo",
      descripcion: "Pagá en persona siguiendo las instrucciones.",
      Icono: Banknote,
    });
  }
  return metodos;
}

function MensajeSinMetodos() {
  return (
    <p className="rounded-lg border border-separator bg-card-muted p-4 text-sm text-content-secondary">
      Te contactaremos por WhatsApp o teléfono para coordinar el pago.
    </p>
  );
}

export function OpcionesPagoSection({ token, opciones }: OpcionesPagoSectionProps) {
  const pago = useOpcionesPago(token);

  if (!opciones) {
    return <MensajeSinMetodos />;
  }
  const metodos = listarMetodosDisponibles(opciones);
  if (metodos.length === 0) {
    return <MensajeSinMetodos />;
  }

  return (
    <section aria-labelledby="titulo-pago" className="space-y-3 text-left">
      <div>
        <h3 className="font-heading text-lg text-content" id="titulo-pago">
          Elegí cómo pagar
        </h3>
        {opciones.montoTotal > 0 ? (
          <p className="text-sm text-content-secondary">
            Total a pagar: <span className="font-mono text-base font-semibold text-content">${opciones.montoTotal.toFixed(2)}</span>
          </p>
        ) : (
          <p className="text-sm text-content-secondary">El monto final te lo confirmará la administración.</p>
        )}
        <p className="text-xs text-content-secondary">Elegí un solo método para evitar pagos duplicados.</p>
      </div>

      <div aria-label="Método de pago" className="grid gap-2" role="radiogroup">
        {metodos.map(({ id, titulo, descripcion, Icono }) => {
          const isSelected = pago.metodoSeleccionado === id;
          return (
            <button
              key={id}
              aria-checked={isSelected}
              className={`flex min-h-14 items-center gap-3 rounded-lg border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                isSelected ? "border-accent bg-accent/10" : "border-separator bg-card hover:bg-card-muted"
              }`}
              role="radio"
              type="button"
              onClick={() => pago.seleccionarMetodo(id)}
            >
              <Icono aria-hidden="true" className="shrink-0 text-accent" size={22} />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-content">{titulo}</span>
                <span className="block text-xs text-content-secondary">{descripcion}</span>
              </span>
            </button>
          );
        })}
      </div>

      {pago.avisoPreferencia ? <AlertMessage type="info" message={pago.avisoPreferencia} /> : null}

      {pago.metodoSeleccionado === "tarjeta" && opciones.linkPagoWompi ? (
        <div className="space-y-2 rounded-lg border border-separator bg-card-muted p-3 text-sm">
          <p className="text-content-secondary">
            Se abrirá Wompi en una pestaña nueva. La administración confirmará tu pago cuando lo reciba.
          </p>
          <a
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-brand px-4 py-2 font-semibold text-on-accent hover:bg-sidebar hover:text-on-sidebar"
            href={opciones.linkPagoWompi}
            rel="noopener noreferrer"
            target="_blank"
          >
            <CreditCard aria-hidden="true" size={16} />
            Ir a pagar con Wompi
            <ExternalLink aria-hidden="true" size={14} />
          </a>
        </div>
      ) : null}

      {pago.metodoSeleccionado === "transferencia" ? (
        <div className="rounded-lg border border-separator bg-card-muted p-3 text-sm">
          <p className="mb-2 text-content-secondary">
            Hacé la transferencia y envianos el comprobante por WhatsApp o correo.
          </p>
          <Button className="w-full" variant="secondary" onClick={pago.abrirCuentas}>
            <Landmark aria-hidden="true" size={16} />
            Ver cuentas bancarias
          </Button>
        </div>
      ) : null}

      {pago.metodoSeleccionado === "efectivo" && opciones.instruccionesEfectivo ? (
        <div className="rounded-lg border border-separator bg-card-muted p-3 text-sm">
          <p className="mb-1 font-semibold text-content">Cómo pagar en efectivo</p>
          <p className="whitespace-pre-wrap text-content-secondary">{opciones.instruccionesEfectivo}</p>
        </div>
      ) : null}

      <CuentasBancariasModal isOpen={pago.isCuentasOpen} opciones={opciones} onClose={pago.cerrarCuentas} />
    </section>
  );
}
