import { UserCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface PasoConfirmarProps {
  previewNombre: string;
  hasMissingFields: boolean;
  isSubmitting: boolean;
  onConfirm: () => void;
  onReject: () => void;
  onBack: () => void;
}

export function PasoConfirmar({ previewNombre, hasMissingFields, isSubmitting, onConfirm, onReject, onBack }: PasoConfirmarProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-lg border border-separator bg-card-muted p-4">
        <UserCheck aria-hidden="true" className="mt-0.5 shrink-0 text-accent" size={20} />
        <div className="space-y-1">
          <h2 className="font-heading text-lg text-content outline-none" data-registro-step-heading tabIndex={-1}>
            ¿Sos {previewNombre}?
          </h2>
          <p className="text-sm text-content-secondary">
            {hasMissingFields
              ? "Encontramos un perfil con ese dato. Si sos vos, solo te pediremos lo que nos falta."
              : "Encontramos un perfil con ese dato. Si sos vos, te inscribimos de inmediato con tus datos guardados."}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Button
          className="w-full"
          isLoading={isSubmitting}
          loadingLabel="Inscribiéndote..."
          onClick={onConfirm}
          type="button"
        >
          {hasMissingFields ? "Sí, soy yo: completar datos" : "Sí, soy yo: confirmar inscripción"}
        </Button>
        <Button className="w-full" disabled={isSubmitting} onClick={onReject} type="button" variant="secondary">
          No soy yo: registrarme como nuevo
        </Button>
        <Button className="w-full" disabled={isSubmitting} onClick={onBack} type="button" variant="ghost">
          Volver y buscar con otro dato
        </Button>
      </div>
    </div>
  );
}
