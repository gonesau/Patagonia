import { Button } from "@/components/ui/Button";
import { Table, type TableRow } from "@/components/ui/Table";
import type { Role } from "@/domain/roles";

interface RoleListProps {
  roles: Role[];
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  isSubmitting: boolean;
  onCreate: () => void;
  onEdit: (role: Role) => void;
  onDelete: (role: Role) => void;
  onSeedDefaults: () => void;
}

export function RoleList({
  roles,
  canCreate,
  canUpdate,
  canDelete,
  isSubmitting,
  onCreate,
  onEdit,
  onDelete,
  onSeedDefaults,
}: RoleListProps) {
  const rows: TableRow[] = roles.map((role) => ({
    key: role.id,
    cells: [
      role.nombre,
      role.id,
      role.esSistema ? "Sistema" : "Personalizado",
      role.activo ? "Activo" : "Inactivo",
      role.verFinanzas ? "Sí" : "No",
      role.restringeToursAsignados ? "Sí" : "No",
      <div className="flex flex-wrap gap-2" key={`${role.id}-actions`}>
        {canUpdate ? (
          <Button disabled={isSubmitting} size="sm" variant="secondary" onClick={() => onEdit(role)}>
            Editar
          </Button>
        ) : null}
        {canDelete && !role.esSistema ? (
          <Button disabled={isSubmitting} size="sm" variant="secondary" onClick={() => onDelete(role)}>
            Eliminar
          </Button>
        ) : null}
      </div>,
    ],
  }));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {canCreate ? (
          <Button disabled={isSubmitting} onClick={onCreate}>
            Nuevo rol
          </Button>
        ) : null}
        {canCreate ? (
          <Button disabled={isSubmitting} variant="secondary" onClick={onSeedDefaults}>
            Sembrar roles por defecto
          </Button>
        ) : null}
      </div>
      <Table
        headers={["Nombre", "Id", "Tipo", "Estado", "Finanzas", "Tours asignados", "Acciones"]}
        rows={rows}
      />
    </div>
  );
}
