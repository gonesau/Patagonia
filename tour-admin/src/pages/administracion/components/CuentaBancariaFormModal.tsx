import { useState, type FormEvent } from "react";
import { Landmark } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import {
  ETIQUETA_TIPO_CUENTA,
  type CuentaBancaria,
  type CuentaBancariaInput,
  type TipoCuentaBancaria,
} from "@/types/cuentaBancaria.types";
import {
  sanitizarCuentaBancaria,
  validarCuentaBancaria,
  type ErroresCuentaBancaria,
} from "@/utils/cuentaBancaria.utils";

interface CuentaBancariaFormModalProps {
  cuenta: CuentaBancaria | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (input: CuentaBancariaInput) => Promise<void>;
}

const OPCIONES_TIPO_CUENTA = (Object.keys(ETIQUETA_TIPO_CUENTA) as TipoCuentaBancaria[]).map((value) => ({
  value,
  label: ETIQUETA_TIPO_CUENTA[value],
}));

function valoresIniciales(cuenta: CuentaBancaria | null): CuentaBancariaInput {
  return {
    banco: cuenta?.banco ?? "",
    titular: cuenta?.titular ?? "",
    tipoCuenta: cuenta?.tipoCuenta ?? "ahorro",
    numeroCuenta: cuenta?.numeroCuenta ?? "",
  };
}

export function CuentaBancariaFormModal({ cuenta, isSubmitting, onClose, onSubmit }: CuentaBancariaFormModalProps) {
  const [valores, setValores] = useState<CuentaBancariaInput>(() => valoresIniciales(cuenta));
  const [errores, setErrores] = useState<ErroresCuentaBancaria>({});

  const actualizar = <K extends keyof CuentaBancariaInput>(campo: K, valor: CuentaBancariaInput[K]) => {
    setValores((actual) => ({ ...actual, [campo]: valor }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const nuevosErrores = validarCuentaBancaria(valores);
    setErrores(nuevosErrores);
    if (Object.keys(nuevosErrores).length > 0) {
      return;
    }
    await onSubmit(sanitizarCuentaBancaria(valores));
  };

  return (
    <Modal
      isOpen
      title={cuenta ? "Editar cuenta bancaria" : "Nueva cuenta bancaria"}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" disabled={isSubmitting} onClick={onClose}>
            Cancelar
          </Button>
          <Button form="cuenta-bancaria-form" type="submit" isLoading={isSubmitting} loadingLabel="Guardando...">
            <Landmark aria-hidden="true" size={16} />
            {cuenta ? "Guardar cambios" : "Agregar cuenta"}
          </Button>
        </>
      }
    >
      <form className="grid gap-3" id="cuenta-bancaria-form" noValidate onSubmit={(event) => void handleSubmit(event)}>
        <Input
          label="Banco"
          isRequired
          value={valores.banco}
          error={errores.banco}
          disabled={isSubmitting}
          onChange={(event) => actualizar("banco", event.target.value)}
        />
        <Input
          label="Nombre del titular"
          isRequired
          value={valores.titular}
          error={errores.titular}
          disabled={isSubmitting}
          onChange={(event) => actualizar("titular", event.target.value)}
        />
        <Select
          label="Tipo de cuenta"
          isRequired
          options={OPCIONES_TIPO_CUENTA}
          value={valores.tipoCuenta}
          disabled={isSubmitting}
          onChange={(event) => actualizar("tipoCuenta", event.target.value as TipoCuentaBancaria)}
        />
        <Input
          label="Número de cuenta"
          isRequired
          inputMode="numeric"
          autoComplete="off"
          hint="Solo dígitos y guiones. Los viajeros podrán copiarlo con un clic."
          value={valores.numeroCuenta}
          error={errores.numeroCuenta}
          disabled={isSubmitting}
          onChange={(event) => actualizar("numeroCuenta", event.target.value)}
        />
      </form>
    </Modal>
  );
}
