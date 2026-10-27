import { Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

interface PasoIdentidadProps {
  identificador: string;
  identificadorError?: string;
  secundario: string;
  needsSecondData: boolean;
  isSubmitting: boolean;
  onIdentificadorChange: (value: string) => void;
  onSecundarioChange: (value: string) => void;
  onSubmit: () => void;
  onBack: () => void;
}

export function PasoIdentidad({
  identificador,
  identificadorError,
  secundario,
  needsSecondData,
  isSubmitting,
  onIdentificadorChange,
  onSecundarioChange,
  onSubmit,
  onBack,
}: PasoIdentidadProps) {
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
        <h2 className="font-heading text-lg text-content">
          {needsSecondData ? "Necesitamos un dato más" : "Empecemos por encontrarte"}
        </h2>
        <p className="text-sm text-content-secondary">
          {needsSecondData
            ? "Encontramos más de un perfil parecido. Con un segundo dato sabremos cuál es el tuyo."
            : "Si ya viajaste con nosotros, buscamos tu perfil para no pedirte los datos otra vez. Si es tu primera vez, te pediremos tus datos en el siguiente paso."}
        </p>
      </div>
      <Input
        autoComplete="username"
        autoFocus
        error={identificadorError}
        hint="Por ejemplo 01234567-8, nombre@ejemplo.com o 7012-3456"
        isRequired
        label="Tu DUI, correo o WhatsApp"
        onChange={(event) => onIdentificadorChange(event.target.value)}
        value={identificador}
      />
      {needsSecondData ? (
        <Input
          hint="Un dato distinto al anterior"
          label="Segundo dato: DUI o correo"
          onChange={(event) => onSecundarioChange(event.target.value)}
          value={secundario}
        />
      ) : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        {needsSecondData ? (
          <Button className="sm:flex-1" disabled={isSubmitting} onClick={onBack} type="button" variant="secondary">
            Volver
          </Button>
        ) : null}
        <Button className="w-full sm:flex-1" isLoading={isSubmitting} loadingLabel="Buscando tu perfil..." type="submit">
          <Search aria-hidden="true" size={16} />
          Buscar mi perfil
        </Button>
      </div>
    </form>
  );
}
