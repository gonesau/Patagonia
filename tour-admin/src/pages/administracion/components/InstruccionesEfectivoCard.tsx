import { useState } from "react";
import { Banknote } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Textarea";
import { MAX_INSTRUCCIONES_EFECTIVO } from "@/utils/cuentaBancaria.utils";

interface InstruccionesEfectivoCardProps {
  savedValue: string;
  isSubmitting: boolean;
  onSave: (texto: string) => Promise<void>;
}

export function InstruccionesEfectivoCard({ savedValue, isSubmitting, onSave }: InstruccionesEfectivoCardProps) {
  const [draft, setDraft] = useState(savedValue);
  const hasChanges = draft.trim() !== savedValue.trim();

  return (
    <Card>
      <div className="mb-2 flex items-center gap-2">
        <Banknote aria-hidden="true" className="text-accent" size={20} />
        <h3 className="font-heading text-lg">Pago en efectivo</h3>
      </div>
      <Textarea
        label="Instrucciones para pagar en efectivo"
        maxLength={MAX_INSTRUCCIONES_EFECTIVO}
        placeholder="Ej.: Pagá en la oficina de lunes a viernes o directamente con el guía antes de la salida."
        hint={`${draft.length}/${MAX_INSTRUCCIONES_EFECTIVO}. Si lo dejás vacío, no se mostrará la opción de efectivo.`}
        value={draft}
        disabled={isSubmitting}
        onChange={(event) => setDraft(event.target.value)}
      />
      <Button
        className="mt-3 w-full sm:w-auto"
        disabled={!hasChanges}
        isLoading={isSubmitting}
        loadingLabel="Guardando..."
        onClick={() => void onSave(draft)}
      >
        Guardar instrucciones
      </Button>
    </Card>
  );
}
