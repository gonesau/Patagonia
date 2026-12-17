import { useState } from "react";
import { registroLinkService } from "@/services/registroLinkService";
import type { MetodoPagoPreferido } from "@/types/opcionesPago.types";

const MENSAJE_PREFERENCIA_NO_GUARDADA = "No pudimos guardar tu elección, pero igual podés pagar con el método que prefieras.";

export function useOpcionesPago(token: string) {
  const [metodoSeleccionado, setMetodoSeleccionado] = useState<MetodoPagoPreferido | null>(null);
  const [isCuentasOpen, setIsCuentasOpen] = useState(false);
  const [avisoPreferencia, setAvisoPreferencia] = useState<string | null>(null);

  const guardarPreferencia = async (metodo: MetodoPagoPreferido) => {
    try {
      await registroLinkService.registrarPreferenciaPago(token, metodo);
      setAvisoPreferencia(null);
    } catch {
      setAvisoPreferencia(MENSAJE_PREFERENCIA_NO_GUARDADA);
    }
  };

  const seleccionarMetodo = (metodo: MetodoPagoPreferido) => {
    if (metodo === metodoSeleccionado) {
      return;
    }
    setMetodoSeleccionado(metodo);
    setIsCuentasOpen(metodo === "transferencia");
    void guardarPreferencia(metodo);
  };

  return {
    metodoSeleccionado,
    isCuentasOpen,
    avisoPreferencia,
    seleccionarMetodo,
    abrirCuentas: () => setIsCuentasOpen(true),
    cerrarCuentas: () => setIsCuentasOpen(false),
  };
}
