import { useMemo, useState } from "react";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Table, type TableRow } from "@/components/ui/Table";
import { TableActions } from "@/components/ui/TableActions";
import { Textarea } from "@/components/ui/Textarea";
import type { Compra } from "@/types/compra.types";
import type { CategoriaCompra } from "@/types/categoriaCompra.types";

interface ComprasPanelProps {
  /** Tour al que se asocia la compra cuando el usuario marca "asociar al tour". Vacío deshabilita esa opción. */
  associationTourId: string;
  comprasTour: Compra[];
  comprasGenerales: Compra[];
  categorias: CategoriaCompra[];
  isSubmitting: boolean;
  /** Muestra el formulario de alta; la edición desde la tabla lo fuerza visible aunque sea false. */
  showCreateForm: boolean;
  onCancelRegister: () => void;
  onRegisterSuccess?: () => void;
  isReadOnly?: boolean;
  onCreate: (payload: Omit<Compra, "id" | "creadoEn" | "actualizadoEn">) => Promise<void>;
  onUpdate: (compraId: string, payload: Partial<Omit<Compra, "id" | "creadoEn" | "actualizadoEn">>) => Promise<void>;
  onDelete: (compra: Compra) => Promise<void>;
}

interface CompraFormState {
  nombre: string;
  descripcion: string;
  categoriaId: string;
  monto: number;
  asociarAlTour: boolean;
}

const defaultFormState: CompraFormState = {
  nombre: "",
  descripcion: "",
  categoriaId: "",
  monto: 0,
  asociarAlTour: true,
};

function formatDate(value: Date): string {
  return new Date(value).toLocaleDateString("es-SV");
}

function toFormState(compra: Compra): CompraFormState {
  return {
    nombre: compra.nombre,
    descripcion: compra.descripcion,
    categoriaId: compra.categoriaId,
    monto: compra.monto,
    asociarAlTour: Boolean(compra.tourId),
  };
}

export function ComprasPanel({
  associationTourId,
  comprasTour,
  comprasGenerales,
  categorias,
  isSubmitting,
  showCreateForm,
  onCancelRegister,
  onRegisterSuccess,
  isReadOnly = false,
  onCreate,
  onUpdate,
  onDelete,
}: ComprasPanelProps) {
  const [formState, setFormState] = useState<CompraFormState>(defaultFormState);
  const [editingCompraId, setEditingCompraId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [compraToDelete, setCompraToDelete] = useState<Compra | null>(null);

  const selectedCategoria = categorias.find((item) => item.id === formState.categoriaId);
  const isEditMode = Boolean(editingCompraId);
  const showFormCard = !isReadOnly && (showCreateForm || isEditMode);
  const tablesColSpan = showFormCard ? "xl:col-span-2" : "xl:col-span-3";

  const startEditing = (compra: Compra) => {
    setEditingCompraId(compra.id);
    setFormState(toFormState(compra));
    setFormError(null);
  };

  const renderActions = (compra: Compra) => (
    <TableActions
      key={`${compra.id}-actions`}
      onDelete={() => setCompraToDelete(compra)}
      onEdit={() => startEditing(compra)}
    />
  );

  const comprasTourRows: TableRow[] = comprasTour.map((item) => ({
    key: item.id,
    cells: isReadOnly
      ? [item.nombre, item.categoriaNombreSnapshot, `$${item.monto.toFixed(2)}`, formatDate(item.fecha)]
      : [item.nombre, item.categoriaNombreSnapshot, `$${item.monto.toFixed(2)}`, formatDate(item.fecha), renderActions(item)],
  }));

  const comprasGeneralesRows: TableRow[] = comprasGenerales.map((item) => {
    const baseCells = [item.nombre, item.categoriaNombreSnapshot, item.descripcion, `$${item.monto.toFixed(2)}`, formatDate(item.fecha)];
    return { key: item.id, cells: isReadOnly ? baseCells : [...baseCells, renderActions(item)] };
  });

  const resumenPorCategoria = useMemo(() => {
    const map = new Map<string, { count: number; subtotal: number }>();
    for (const item of comprasTour) {
      const key = item.categoriaNombreSnapshot || item.categoriaId;
      const prev = map.get(key) ?? { count: 0, subtotal: 0 };
      map.set(key, { count: prev.count + 1, subtotal: prev.subtotal + item.monto });
    }
    return Array.from(map.entries()).map(([categoria, data]) => ({ categoria, ...data }));
  }, [comprasTour]);

  const hasActiveCategories = categorias.length > 0;

  const handleFormReset = () => {
    setFormState(defaultFormState);
    setEditingCompraId(null);
    setFormError(null);
  };

  const handleConfirmDelete = async () => {
    if (!compraToDelete) {
      return;
    }
    await onDelete(compraToDelete);
    if (editingCompraId === compraToDelete.id) {
      handleFormReset();
    }
    setCompraToDelete(null);
  };

  const handleSubmit = async () => {
    if (!formState.nombre.trim() || !formState.categoriaId || formState.monto <= 0) {
      setFormError("Completa el nombre, la categoría y un monto mayor a $0.00.");
      return;
    }
    if (!selectedCategoria) {
      setFormError("Selecciona una categoría de la lista.");
      return;
    }

    if (formState.asociarAlTour && !associationTourId) {
      setFormError("Selecciona un tour arriba para asociar la compra, o desmarca la opción.");
      return;
    }

    const payload = {
      nombre: formState.nombre.trim(),
      descripcion: formState.descripcion.trim(),
      categoriaId: selectedCategoria.id,
      categoriaNombreSnapshot: selectedCategoria.nombre,
      monto: formState.monto,
      fecha: new Date(),
      tourId: formState.asociarAlTour ? associationTourId : null,
    } satisfies Omit<Compra, "id" | "creadoEn" | "actualizadoEn">;

    if (editingCompraId) {
      await onUpdate(editingCompraId, payload);
    } else {
      await onCreate(payload);
      onRegisterSuccess?.();
    }
    handleFormReset();
  };

  const isFormDisabled = isSubmitting || !hasActiveCategories;

  return (
    <>
      {showFormCard ? (
        <Card>
          <h3 className="mb-2 font-heading text-lg">{isEditMode ? "Editar compra" : "Registrar compra"}</h3>
          {!hasActiveCategories ? (
            <AlertMessage
              className="mb-3"
              message="No hay categorías activas. Crea categorías en Administración para registrar compras."
              type="warning"
            />
          ) : null}
          <div className="grid gap-3">
            <Input
              disabled={isFormDisabled}
              isRequired
              label="Nombre de la compra"
              onChange={(event) => setFormState((current) => ({ ...current, nombre: event.target.value }))}
              value={formState.nombre}
            />
            <Select
              disabled={isFormDisabled}
              isRequired
              label="Categoría"
              onChange={(event) => setFormState((current) => ({ ...current, categoriaId: event.target.value }))}
              options={categorias.map((item) => ({ value: item.id, label: item.nombre }))}
              placeholderOption="Selecciona una categoría"
              value={formState.categoriaId}
            />
            <Textarea
              disabled={isFormDisabled}
              label="Descripción"
              onChange={(event) => setFormState((current) => ({ ...current, descripcion: event.target.value }))}
              value={formState.descripcion}
            />
            <Input
              disabled={isFormDisabled}
              hint="Monto en dólares, por ejemplo 25.50"
              inputMode="decimal"
              isRequired
              label="Monto"
              min={0}
              onChange={(event) => setFormState((current) => ({ ...current, monto: Number(event.target.value) }))}
              step="0.01"
              type="number"
              value={formState.monto}
            />
            <label className="flex min-h-11 items-center gap-2 text-sm text-content">
              <input
                checked={formState.asociarAlTour}
                className="h-4 w-4 accent-accent"
                disabled={isFormDisabled || !associationTourId}
                onChange={(event) => setFormState((current) => ({ ...current, asociarAlTour: event.target.checked }))}
                type="checkbox"
              />
              Asociar esta compra al tour seleccionado
            </label>
            {!associationTourId ? (
              <p className="text-xs text-content-secondary">
                Elige un tour en el selector superior para poder asociar compras a una ocurrencia.
              </p>
            ) : null}
            {formError ? <AlertMessage message={formError} type="error" /> : null}
            <div className="flex flex-wrap gap-2">
              <Button
                className="min-w-0 flex-1 sm:min-w-[140px]"
                disabled={!hasActiveCategories}
                isLoading={isSubmitting}
                loadingLabel="Guardando..."
                onClick={() => void handleSubmit()}
                type="button"
              >
                {isEditMode ? "Guardar cambios" : "Guardar compra"}
              </Button>
              <Button
                className="min-w-0 flex-1 sm:min-w-[140px]"
                disabled={isSubmitting}
                onClick={() => {
                  handleFormReset();
                  if (!isEditMode) {
                    onCancelRegister();
                  }
                }}
                type="button"
                variant="secondary"
              >
                {isEditMode ? "Cancelar edición" : "Cerrar"}
              </Button>
            </div>
          </div>
        </Card>
      ) : null}
      {isReadOnly ? (
        <Card>
          <h3 className="mb-2 font-heading text-lg">Compras del tour</h3>
          <p className="text-sm text-content-secondary">Solo lectura: no puedes registrar compras con tu rol.</p>
        </Card>
      ) : null}
      <div className={tablesColSpan}>
        <Card>
          <h4 className="mb-3 font-heading text-base">Compras asociadas al tour</h4>
          <Table
            emptyMessage="Aún no hay compras asociadas al tour."
            headers={isReadOnly ? ["Nombre", "Categoría", "Monto", "Fecha"] : ["Nombre", "Categoría", "Monto", "Fecha", "Acciones"]}
            rows={comprasTourRows}
          />
          {resumenPorCategoria.length > 0 ? (
            <div className="mt-4 rounded-md bg-accent/5 p-3 text-sm">
              <p className="mb-2 font-semibold">Resumen por categoría</p>
              <ul className="space-y-1">
                {resumenPorCategoria.map((row) => (
                  <li key={row.categoria}>
                    {row.categoria}: {row.count} ítem(s) — ${row.subtotal.toFixed(2)}
                  </li>
                ))}
              </ul>
              <p className="mt-2 font-mono font-semibold">
                Total: ${comprasTour.reduce((t, c) => t + c.monto, 0).toFixed(2)}
              </p>
            </div>
          ) : null}
          <h4 className="mb-3 mt-6 font-heading text-base">Compras generales (no asociadas a tour)</h4>
          <Table
            emptyMessage="No hay compras generales registradas."
            headers={
              isReadOnly
                ? ["Nombre", "Categoría", "Descripción", "Monto", "Fecha"]
                : ["Nombre", "Categoría", "Descripción", "Monto", "Fecha", "Acciones"]
            }
            rows={comprasGeneralesRows}
          />
        </Card>
      </div>
      <ConfirmDialog
        confirmLabel="Eliminar compra"
        confirmingLabel="Eliminando..."
        isConfirming={isSubmitting}
        isDestructive
        isOpen={compraToDelete !== null}
        message={
          compraToDelete
            ? `Se eliminará "${compraToDelete.nombre}" por $${compraToDelete.monto.toFixed(2)}. Esta acción no se puede deshacer.`
            : ""
        }
        onCancel={() => setCompraToDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="¿Eliminar esta compra?"
      />
    </>
  );
}
