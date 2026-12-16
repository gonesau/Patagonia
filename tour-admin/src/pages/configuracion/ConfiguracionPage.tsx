import { useState, type FormEvent } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";
import { invalidateConfiguracionQueries } from "@/hooks/queries/invalidateEntityQueries";
import { useConfiguracionQuery } from "@/hooks/queries/useConfiguracionQuery";
import { configuracionService } from "@/services/configuracionService";
import { notify } from "@/services/notify";
import { registerAuditLog } from "@/services/auditoriaService";
import { toServiceErrorMessage } from "@/services/serviceErrors";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import type { ConfiguracionGlobal } from "@/types/config.types";
import { BackupSection } from "./components/BackupSection";

const emptyPlantillas = {
  confirmacionCuerpoHtml: "",
  recordatorio7dCuerpoHtml: "",
  recordatorio1dCuerpoHtml: "",
  linkFotosCuerpoHtml: "",
};

export function ConfiguracionPage() {
  const { profile } = useAuth();
  const { can } = usePermissions();
  const isAdmin = can("update", "configuracion") || can("manage", "configuracion");
  const configuracionQuery = useConfiguracionQuery();
  const [draftConfig, setDraftConfig] = useState<ConfiguracionGlobal | null>(null);
  const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const config = draftConfig ?? configuracionQuery.data ?? null;
  const errorMessage =
    actionErrorMessage ??
    (configuracionQuery.error ? toServiceErrorMessage(configuracionQuery.error) : null);
  const isLoading = configuracionQuery.isLoading && !config;

  const plantillas = config?.plantillasEmail ?? emptyPlantillas;

  const handleChange = (field: keyof Omit<ConfiguracionGlobal, "id" | "plantillasEmail">, value: string) => {
    setDraftConfig((prev) => {
      const base = prev ?? configuracionQuery.data;
      return base ? { ...base, [field]: value } : prev;
    });
  };

  const handlePlantillaChange = (field: keyof typeof emptyPlantillas, value: string) => {
    setDraftConfig((prev) => {
      const base = prev ?? configuracionQuery.data;
      if (!base) {
        return prev;
      }
      return {
        ...base,
        plantillasEmail: { ...emptyPlantillas, ...base.plantillasEmail, [field]: value },
      };
    });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!config || !profile || !isAdmin) {
      return;
    }
    setIsSaving(true);
    setActionErrorMessage(null);
    try {
      await configuracionService.save({
        nombreEmpresa: config.nombreEmpresa,
        logoUrl: config.logoUrl || undefined,
        emailContacto: config.emailContacto || undefined,
        driveCarpetaRaizId: config.driveCarpetaRaizId || undefined,
        plantillasEmail: {
          confirmacionCuerpoHtml: plantillas.confirmacionCuerpoHtml || undefined,
          recordatorio7dCuerpoHtml: plantillas.recordatorio7dCuerpoHtml || undefined,
          recordatorio1dCuerpoHtml: plantillas.recordatorio1dCuerpoHtml || undefined,
          linkFotosCuerpoHtml: plantillas.linkFotosCuerpoHtml || undefined,
        },
      });
      await registerAuditLog({
        usuarioId: profile.id,
        usuarioEmail: profile.email,
        accion: "update",
        entidad: "configuracion",
        entidadId: "global",
      });
      await invalidateConfiguracionQueries();
      notify.success("Configuración guardada correctamente.");
    } catch (error) {
      setActionErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Configuración del sistema"
        description="Datos de la empresa, logo, integración con Drive y plantillas HTML opcionales para correos (las funciones usan valores por defecto si deja vacío)."
      />
      {errorMessage ? <p className="mb-3 text-sm text-signal-danger">{errorMessage}</p> : null}
      {!isAdmin ? (
        <p className="mb-3 text-sm text-content-secondary">Solo administradores pueden modificar esta configuración.</p>
      ) : null}
      {isLoading || !config ? (
        <p className="text-sm text-content-secondary">Cargando…</p>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)}>
          <Card>
            <h2 className="mb-4 font-heading text-lg text-content">General</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <Input
                label="Nombre empresa"
                value={config.nombreEmpresa}
                onChange={(e) => handleChange("nombreEmpresa", e.target.value)}
                disabled={!isAdmin}
                required
              />
              <Input
                label="Correo de contacto"
                type="email"
                value={config.emailContacto ?? ""}
                onChange={(e) => handleChange("emailContacto", e.target.value)}
                disabled={!isAdmin}
              />
              <div className="md:col-span-2">
                <Input
                  label="URL del logo (HTTPS)"
                  value={config.logoUrl ?? ""}
                  onChange={(e) => handleChange("logoUrl", e.target.value)}
                  disabled={!isAdmin}
                  placeholder="https://..."
                />
              </div>
              <div className="md:col-span-2">
                <Input
                  label="ID carpeta raíz en Google Drive"
                  value={config.driveCarpetaRaizId ?? ""}
                  onChange={(e) => handleChange("driveCarpetaRaizId", e.target.value)}
                  disabled={!isAdmin}
                />
              </div>
            </div>
          </Card>

          <div className="mt-4">
            <Card>
              <h2 className="mb-4 font-heading text-lg text-content">Plantillas de correo (HTML)</h2>
              <p className="mb-4 text-sm text-content-secondary">
                Fragmentos opcionales que Cloud Functions pueden combinar con datos del tour. Deje vacío para usar el
                contenido predeterminado del servidor.
              </p>
              <div className="grid gap-4">
                <Textarea
                  className="font-mono text-xs"
                  disabled={!isAdmin}
                  hint="HTML opcional. Vacío = plantilla predeterminada del servidor."
                  label="Confirmación de inscripción"
                  rows={5}
                  value={plantillas.confirmacionCuerpoHtml ?? ""}
                  onChange={(event) => handlePlantillaChange("confirmacionCuerpoHtml", event.target.value)}
                />
                <Textarea
                  className="font-mono text-xs"
                  disabled={!isAdmin}
                  label="Recordatorio 7 días"
                  rows={5}
                  value={plantillas.recordatorio7dCuerpoHtml ?? ""}
                  onChange={(event) => handlePlantillaChange("recordatorio7dCuerpoHtml", event.target.value)}
                />
                <Textarea
                  className="font-mono text-xs"
                  disabled={!isAdmin}
                  label="Recordatorio 1 día"
                  rows={5}
                  value={plantillas.recordatorio1dCuerpoHtml ?? ""}
                  onChange={(event) => handlePlantillaChange("recordatorio1dCuerpoHtml", event.target.value)}
                />
                <Textarea
                  className="font-mono text-xs"
                  disabled={!isAdmin}
                  label="Enlace a fotos"
                  rows={5}
                  value={plantillas.linkFotosCuerpoHtml ?? ""}
                  onChange={(event) => handlePlantillaChange("linkFotosCuerpoHtml", event.target.value)}
                />
              </div>
            </Card>
          </div>

          {isAdmin ? (
            <div className="mt-4">
              <Button type="submit" disabled={isSaving}>
                {isSaving ? "Guardando…" : "Guardar configuración"}
              </Button>
            </div>
          ) : null}
        </form>
      )}
      {isAdmin ? <BackupSection /> : null}
    </>
  );
}
