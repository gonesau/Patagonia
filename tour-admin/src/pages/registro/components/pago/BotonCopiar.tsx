import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { copiarAlPortapapeles } from "@/utils/clipboard";

interface BotonCopiarProps {
  texto: string;
  label: string;
}

const DURACION_CONFIRMACION_MS = 2500;
const MENSAJE_COPIA_FALLIDA = "No pudimos copiar. Mantené presionado el texto para copiarlo manualmente.";

export function BotonCopiar({ texto, label }: BotonCopiarProps) {
  const [estado, setEstado] = useState<"inactivo" | "copiado" | "fallido">("inactivo");
  const temporizador = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(temporizador.current), []);

  const handleCopiar = async () => {
    const isCopiado = await copiarAlPortapapeles(texto);
    setEstado(isCopiado ? "copiado" : "fallido");
    window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => setEstado("inactivo"), DURACION_CONFIRMACION_MS);
  };

  const Icono = estado === "copiado" ? Check : Copy;

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => void handleCopiar()}>
        <Icono aria-hidden="true" size={14} />
        {estado === "copiado" ? "Copiado" : label}
      </Button>
      <span aria-live="polite" className={estado === "fallido" ? "text-xs text-signal-danger" : "sr-only"}>
        {estado === "copiado" ? "Copiado al portapapeles" : null}
        {estado === "fallido" ? MENSAJE_COPIA_FALLIDA : null}
      </span>
    </>
  );
}
