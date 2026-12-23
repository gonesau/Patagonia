import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Spinner } from "@/components/ui/Spinner";
import { notify } from "@/services/notify";
import { registroLinkService, type RegistroLinkResumen } from "@/services/registroLinkService";
import { toServiceErrorMessage } from "@/services/serviceErrors";
import { copiarAlPortapapeles } from "@/utils/clipboard";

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
  const [tokenToRevoke, setTokenToRevoke] = useState<string | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);

  const cargar = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      setLinks(await registroLinkService.listar(tourId));
    } catch (error) {
      setErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, [tourId]);

  useEffect(() => {
    if (!isAdmin) {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!cancelled) {
        void cargar();
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isAdmin, cargar]);

  if (!isAdmin) {
    return null;
  }

  const generar = async () => {
    setErrorMessage(null);
    setAdvertencia(null);
    try {
      const creado = await registroLinkService.crear(tourId);
      const isCopied = await copiarAlPortapapeles(creado.url);
      setCopiedToken(isCopied ? creado.token : null);
      notify.success(
        isCopied
          ? "Link generado y copiado al portapapeles."
          : "Link generado. No pudimos copiarlo automáticamente: usá el botón de copiar.",
      );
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
    if (!(await copiarAlPortapapeles(url))) {
      notify.error("No pudimos copiar el link. Seleccionalo manualmente.");
      return;
    }
    setCopiedToken(token);
    notify.success("Link copiado.");
  };

  const handleConfirmRevocar = async () => {
    if (!tokenToRevoke) {
      return;
    }
    setErrorMessage(null);
    try {
      setIsRevoking(true);
      await registroLinkService.revocar(tokenToRevoke);
      setTokenToRevoke(null);
      notify.success("Link revocado.");
      await cargar();
    } catch (error) {
      setErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsRevoking(false);
    }
  };

  return (
    <div className="mt-4 rounded-lg border border-separator bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-content">Link de registro</h3>
          <p className="text-sm text-content-secondary">
            Un solo uso, asociado a este tour. No reserva cupo hasta que el viajero lo complete.
          </p>
        </div>
        <Button type="button" variant="secondary" onClick={() => void generar()}>
          Generar link
        </Button>
      </div>
      {errorMessage ? <AlertMessage type="error" message={errorMessage} className="mt-3" /> : null}
      {advertencia ? <AlertMessage type="warning" message={advertencia} className="mt-3" /> : null}
      {isLoading ? <Spinner className="mt-3" label="Cargando links..." /> : null}
      {!isLoading && links.length === 0 ? (
        <p className="mt-3 text-sm text-content-secondary">Todavía no hay links para este tour.</p>
      ) : null}
      <ul className="mt-3 space-y-2">
        {links.map((link) => (
          <li
            key={link.token}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-separator px-3 py-2 text-sm"
          >
            <span>
              {etiquetaEstado(link.estado)} · vence {new Date(link.expiraEnIso).toLocaleString("es-SV")}
            </span>
            <span className="flex gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => void copiar(link.token)}>
                {copiedToken === link.token ? "Copiado" : "Copiar"}
              </Button>
              {link.estado === "pendiente" ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => setTokenToRevoke(link.token)}>
                  Revocar
                </Button>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        confirmLabel="Revocar link"
        confirmingLabel="Revocando..."
        isConfirming={isRevoking}
        isDestructive
        isOpen={Boolean(tokenToRevoke)}
        message="El link dejará de funcionar de inmediato. Quien lo tenga no podrá completar el registro."
        title="Revocar link de registro"
        onCancel={() => setTokenToRevoke(null)}
        onConfirm={() => void handleConfirmRevocar()}
      />
    </div>
  );
}
