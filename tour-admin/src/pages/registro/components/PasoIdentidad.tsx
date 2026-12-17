import { Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { formatDui } from "@/utils/inputMasks";
import type { IdentidadEnlaceValues } from "@/utils/validaciones";
import type { CampoIdentidad, ErroresIdentidad } from "../registroPublicoValidacion";

interface PasoIdentidadProps {
  identidad: IdentidadEnlaceValues;
  errores: ErroresIdentidad;
  isSubmitting: boolean;
  onChange: (campo: CampoIdentidad, valor: string) => void;
  onSubmit: () => void;
  onStartNew: () => void;
}

export function PasoIdentidad({ identidad, errores, isSubmitting, onChange, onSubmit, onStartNew }: PasoIdentidadProps) {
  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="space-y-1">
        <h2 className="font-heading text-lg text-content outline-none" data-registro-step-heading tabIndex={-1}>
          Empecemos por encontrarte
        </h2>
        <p className="text-sm text-content-secondary">
          Si ya viajaste con nosotros, escribí el DUI y el correo con los que te registraste para no pedirte los datos
          otra vez. Si es tu primera vez, te pediremos tus datos en el siguiente paso.
        </p>
      </div>
      <Input
        autoComplete="off"
        autoFocus
        error={errores.dui}
        hint="Por ejemplo 01234567-8"
        inputMode="numeric"
        isRequired
        label="Tu DUI"
        mask={formatDui}
        name="dui-registro"
        onChange={(event) => onChange("dui", event.target.value)}
        value={identidad.dui}
      />
      <Input
        autoComplete="email"
        error={errores.email}
        hint="Por ejemplo nombre@ejemplo.com"
        inputMode="email"
        isRequired
        label="Tu correo"
        name="email-registro"
        onChange={(event) => onChange("email", event.target.value)}
        type="email"
        value={identidad.email}
      />
      <div className="flex flex-col gap-2">
        <Button className="w-full" isLoading={isSubmitting} loadingLabel="Buscando tu perfil..." type="submit">
          <Search aria-hidden="true" size={16} />
          Buscar mi perfil
        </Button>
        <Button className="w-full" disabled={isSubmitting} onClick={onStartNew} type="button" variant="secondary">
          Es mi primera vez: registrarme
        </Button>
      </div>
    </form>
  );
}
