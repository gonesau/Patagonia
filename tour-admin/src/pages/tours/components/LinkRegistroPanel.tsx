import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { registroLinkService, type RegistroLinkResumen } from "@/services/registroLinkService";
import { toServiceErrorMessage } from "@/services/serviceErrors";

interface LinkRegistroPanelProps {
  tourId: string;
  isAdmin: boolean;
}

function etiquetaEstado(estado: RegistroLinkResumen["estado"]): string {
  if (estado === "pendiente") {
    return "Pendiente";
  }
  if (estado === "usado") {
    return "Usado";
  }
  if (estado === "revocado") {
    return "Revocado";
  }
  return "Expirado";
}

export function LinkRegistroPanel({ tourId, isAdmin }: LinkRegistroPanelProps) {
  const [links, setLinks] = useState<RegistroLinkResumen[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [advertencia, setAdvertencia] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const cargar = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      setLinks(await registroLinkService.listar(tourId));
    } catch (error) {
      setErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) {
      return;
    }
    void cargar();
  }, [tourId, isAdmin]);

  if (!isAdmin) {
    return null;
  }

  const generar = async () => {
    setErrorMessage(null);
    setAdvertencia(null);
    try {
      const creado = await registroLinkService.crear(tourId);
      await navigator.clipboard.writeText(creado.url);
      setCopiedToken(creado.token);
      if (creado.advertenciaCupo) {
        setAdvertencia("El tour no tiene cupos libres. El link no reserva lugar y fallará al enviarse si sigue lleno.");
      }
      await cargar();
    } catch (error) {
      setErrorMessage(toServiceErrorMessage(error));
    }
  };

  const copiar = async (token: string) => {
    const url = `${window.location.origin}/registro/${token}`;
    await navigator.clipboard.writeText(url);
    setCopiedToken(token);
  };

  const revocar = async (token: string) => {
    setErrorMessage(null);
    try {
      await registroLinkService.revocar(token);
      await cargar();
    } catch (error) {
      setErrorMessage(toServiceErrorMessage(error));
    }
  };

  return (
    <div className="mt-4 rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-textDark">Link de registro</h3>
          <p className="text-sm text-neutral">Un solo uso, asociado a este tour. No reserva cupo hasta que el viajero lo complete.</p>
        </div>
        <Button type="button" onClick={() => void generar()}>
          Generar link
        </Button>
      </div>
      {errorMessage ? <AlertMessage type="error" message={errorMessage} className="mt-3" /> : null}
      {advertencia ? <AlertMessage type="error" message={advertencia} className="mt-3" /> : null}
      {isLoading ? <p className="mt-3 text-sm text-neutral">Cargando links...</p> : null}
      {!isLoading && links.length === 0 ? (
        <p className="mt-3 text-sm text-neutral">Todavía no hay links para este tour.</p>
      ) : null}
      <ul className="mt-3 space-y-2">
        {links.map((link) => (
          <li key={link.token} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
            <span>
              {etiquetaEstado(link.estado)} · vence {new Date(link.expiraEnIso).toLocaleString("es-SV")}
            </span>
            <span className="flex gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => void copiar(link.token)}>
                {copiedToken === link.token ? "Copiado" : "Copiar"}
              </Button>
              {link.estado === "pendiente" ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => void revocar(link.token)}>
                  Revocar
                </Button>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
