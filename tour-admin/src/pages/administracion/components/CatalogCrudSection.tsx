import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Table, type TableRow } from "@/components/ui/Table";
import { TableActions } from "@/components/ui/TableActions";
import { notify } from "@/services/notify";
import type { CatalogItem } from "@/types/catalog.types";

interface CatalogCrudSectionProps<T extends CatalogItem> {
  title: string;
  items: T[];
  isSubmitting: boolean;
  onCreate: (data: Pick<T, "nombre" | "descripcion">) => Promise<void>;
  onUpdate: (id: string, data: Partial<Pick<T, "nombre" | "descripcion" | "activo">>) => Promise<void>;
  onDeactivate: (id: string) => Promise<void>;
}

export function CatalogCrudSection<T extends CatalogItem>({
  title,
  items,
  isSubmitting,
  onCreate,
  onUpdate,
  onDeactivate,
}: CatalogCrudSectionProps<T>) {
  const [nombre, setNombre] = useState<string>("");
  const [descripcion, setDescripcion] = useState<string>("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [itemToDeactivate, setItemToDeactivate] = useState<T | null>(null);

  const resetForm = () => {
    setNombre("");
    setDescripcion("");
    setEditingId(null);
  };

  const handleSave = async () => {
    if (!nombre.trim()) {
      return;
    }
    if (editingId) {
      await onUpdate(editingId, { nombre: nombre.trim(), descripcion: descripcion.trim() });
      notify.success("Registro actualizado.");
    } else {
      await onCreate({ nombre: nombre.trim(), descripcion: descripcion.trim() } as Pick<T, "nombre" | "descripcion">);
      notify.success("Registro creado.");
    }
    resetForm();
  };

  const handleConfirmDeactivate = async () => {
    if (!itemToDeactivate) {
      return;
    }
    await onDeactivate(itemToDeactivate.id);
    setItemToDeactivate(null);
    notify.success(`"${itemToDeactivate.nombre}" desactivado.`);
  };

  const rows: TableRow[] = items.map((item) => ({
    key: item.id,
    cells: [
      item.nombre,
      item.descripcion || "-",
      item.activo ? "Activo" : "Inactivo",
      <TableActions
        key={`${item.id}-actions`}
        deleteLabel="Desactivar"
        onEdit={() => {
          setEditingId(item.id);
          setNombre(item.nombre);
          setDescripcion(item.descripcion);
        }}
        onDelete={() => setItemToDeactivate(item)}
      />,
    ],
  }));

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
      <div className="min-w-0">
        <Card>
          <h3 className="mb-2 font-heading text-lg">{title}</h3>
          <div className="grid gap-2">
            <Input
              disabled={isSubmitting}
              isRequired
              label="Nombre"
              value={nombre}
              onChange={(event) => setNombre(event.target.value)}
            />
            <Textarea
              label="Descripción"
              value={descripcion}
              disabled={isSubmitting}
              onChange={(event) => setDescripcion(event.target.value)}
            />
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button className="w-full" disabled={isSubmitting} onClick={() => void handleSave()}>
                {isSubmitting ? "Guardando..." : editingId ? "Actualizar" : "Crear"}
              </Button>
              {editingId ? (
                <Button className="w-full" variant="ghost" disabled={isSubmitting} onClick={resetForm}>
                  Cancelar
                </Button>
              ) : null}
            </div>
          </div>
        </Card>
      </div>
      <div className="min-w-0 lg:col-span-2">
        <Card>
          <Table headers={["Nombre", "Descripción", "Estado", "Acciones"]} rows={rows} />
        </Card>
      </div>
      <ConfirmDialog
        confirmLabel="Desactivar"
        confirmingLabel="Desactivando..."
        isConfirming={isSubmitting}
        isDestructive
        isOpen={Boolean(itemToDeactivate)}
        message={`Se desactivará "${itemToDeactivate?.nombre ?? ""}". Dejará de aparecer en los selectores operativos.`}
        title="Desactivar registro"
        onCancel={() => setItemToDeactivate(null)}
        onConfirm={() => void handleConfirmDeactivate()}
      />
    </div>
  );
}
