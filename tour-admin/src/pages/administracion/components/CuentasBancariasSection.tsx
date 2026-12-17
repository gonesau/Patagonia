import { useState } from "react";
import { Landmark, Plus } from "lucide-react";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Spinner } from "@/components/ui/Spinner";
import { Table, type TableRow } from "@/components/ui/Table";
import { TableActions } from "@/components/ui/TableActions";
import {
  useCuentasBancariasMutations,
  useCuentasBancariasQuery,
  useInstruccionesEfectivoQuery,
} from "@/hooks/queries/useCuentasBancariasQueries";
import { notify } from "@/services/notify";
import { toServiceErrorMessage } from "@/services/serviceErrors";
import { ETIQUETA_TIPO_CUENTA, type CuentaBancaria, type CuentaBancariaInput } from "@/types/cuentaBancaria.types";
import { CuentaBancariaFormModal } from "./CuentaBancariaFormModal";
import { InstruccionesEfectivoCard } from "./InstruccionesEfectivoCard";

type FormState = { mode: "closed" } | { mode: "create" } | { mode: "edit"; cuenta: CuentaBancaria };

export function CuentasBancariasSection() {
  const cuentasQuery = useCuentasBancariasQuery();
  const instruccionesQuery = useInstruccionesEfectivoQuery();
  const { create, update, setActive, saveInstrucciones } = useCuentasBancariasMutations();
  const [formState, setFormState] = useState<FormState>({ mode: "closed" });
  const [cuentaToDeactivate, setCuentaToDeactivate] = useState<CuentaBancaria | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const cuentas = cuentasQuery.data ?? [];
  const hasActiveAccounts = cuentas.some((cuenta) => cuenta.activo);
  const isSubmitting = create.isPending || update.isPending || setActive.isPending;
  const loadError = cuentasQuery.error ?? instruccionesQuery.error;

  const runAction = async (action: () => Promise<unknown>, successMessage: string): Promise<boolean> => {
    setErrorMessage(null);
    try {
      await action();
      notify.success(successMessage);
      return true;
    } catch (error) {
      setErrorMessage(toServiceErrorMessage(error));
      return false;
    }
  };

  const handleSubmitCuenta = async (input: CuentaBancariaInput) => {
    const isSaved =
      formState.mode === "edit"
        ? await runAction(() => update.mutateAsync({ id: formState.cuenta.id, input }), "Cuenta actualizada.")
        : await runAction(() => create.mutateAsync(input), "Cuenta agregada.");
    if (isSaved) {
      setFormState({ mode: "closed" });
    }
  };

  const handleConfirmDeactivate = async () => {
    if (!cuentaToDeactivate) {
      return;
    }
    await runAction(
      () => setActive.mutateAsync({ id: cuentaToDeactivate.id, isActive: false }),
      "Cuenta desactivada. Ya no se mostrará a los viajeros.",
    );
    setCuentaToDeactivate(null);
  };

  const rows: TableRow[] = cuentas.map((cuenta) => ({
    key: cuenta.id,
    cells: [
      cuenta.banco,
      cuenta.titular,
      <Badge key={`${cuenta.id}-tipo`} tone="info">
        {ETIQUETA_TIPO_CUENTA[cuenta.tipoCuenta]}
      </Badge>,
      <span key={`${cuenta.id}-numero`} className="font-mono">
        {cuenta.numeroCuenta}
      </span>,
      <Badge key={`${cuenta.id}-estado`} tone={cuenta.activo ? "success" : "neutral"}>
        {cuenta.activo ? "Activa" : "Inactiva"}
      </Badge>,
      cuenta.activo ? (
        <TableActions
          key={`${cuenta.id}-actions`}
          deleteLabel="Desactivar"
          onEdit={() => setFormState({ mode: "edit", cuenta })}
          onDelete={() => setCuentaToDeactivate(cuenta)}
        />
      ) : (
        <Button
          key={`${cuenta.id}-reactivar`}
          size="sm"
          variant="secondary"
          disabled={isSubmitting}
          onClick={() =>
            void runAction(
              () => setActive.mutateAsync({ id: cuenta.id, isActive: true }),
              "Cuenta activada de nuevo.",
            )
          }
        >
          Activar
        </Button>
      ),
    ],
  }));

  return (
    <div className="grid gap-3">
      {errorMessage ? <AlertMessage type="error" message={errorMessage} /> : null}
      {loadError ? <AlertMessage type="error" message={toServiceErrorMessage(loadError)} /> : null}
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Landmark aria-hidden="true" className="text-accent" size={20} />
            <h3 className="font-heading text-lg">Cuentas bancarias para transferencias</h3>
          </div>
          <Button size="sm" onClick={() => setFormState({ mode: "create" })}>
            <Plus aria-hidden="true" size={16} />
            Agregar cuenta
          </Button>
        </div>
        {cuentasQuery.isLoading ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : null}
        {!cuentasQuery.isLoading && !hasActiveAccounts ? (
          <AlertMessage
            className="mb-3"
            type="warning"
            message="Aún no hay cuentas activas. Los viajeros no verán la opción de transferencia bancaria."
          />
        ) : null}
        {cuentas.length > 0 ? (
          <Table headers={["Banco", "Titular", "Tipo", "Número de cuenta", "Estado", "Acciones"]} rows={rows} />
        ) : null}
      </Card>
      {instruccionesQuery.isSuccess ? (
        <InstruccionesEfectivoCard
          savedValue={instruccionesQuery.data}
          isSubmitting={saveInstrucciones.isPending}
          onSave={async (texto) => {
            await runAction(() => saveInstrucciones.mutateAsync(texto), "Instrucciones de efectivo guardadas.");
          }}
        />
      ) : null}
      {formState.mode !== "closed" ? (
        <CuentaBancariaFormModal
          cuenta={formState.mode === "edit" ? formState.cuenta : null}
          isSubmitting={isSubmitting}
          onClose={() => setFormState({ mode: "closed" })}
          onSubmit={handleSubmitCuenta}
        />
      ) : null}
      <ConfirmDialog
        confirmLabel="Desactivar"
        confirmingLabel="Desactivando..."
        isConfirming={setActive.isPending}
        isDestructive
        isOpen={Boolean(cuentaToDeactivate)}
        message={`La cuenta de ${cuentaToDeactivate?.banco ?? ""} dejará de mostrarse a los viajeros. Podés activarla de nuevo cuando quieras.`}
        title="Desactivar cuenta bancaria"
        onCancel={() => setCuentaToDeactivate(null)}
        onConfirm={() => void handleConfirmDeactivate()}
      />
    </div>
  );
}
