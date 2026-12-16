import { useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Spinner } from "@/components/ui/Spinner";
import { usePermissions } from "@/hooks/usePermissions";
import type { Role } from "@/domain/roles";
import { RoleFormModal } from "./components/RoleFormModal";
import { RoleList } from "./components/RoleList";
import { useRolesAdmin } from "./hooks/useRolesAdmin";

export function RolesPage() {
  const { can } = usePermissions();
  const admin = useRolesAdmin();
  const [editing, setEditing] = useState<Role | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Role | null>(null);

  const canCreate = can("create", "roles");
  const canUpdate = can("update", "roles");
  const canDelete = can("delete", "roles");

  if (admin.isLoading) {
    return (
      <div className="flex justify-center p-8">
        <Spinner label="Cargando roles..." />
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Roles y permisos"
        description="Definí qué vistas puede ver cada rol y qué acciones puede realizar."
      />
      {admin.errorMessage ? <AlertMessage className="mb-4" message={admin.errorMessage} type="error" /> : null}
      <RoleList
        canCreate={canCreate}
        canDelete={canDelete}
        canUpdate={canUpdate}
        isSubmitting={admin.isSubmitting}
        roles={admin.roles}
        onCreate={() => {
          setEditing(null);
          setIsFormOpen(true);
        }}
        onDelete={setPendingDelete}
        onEdit={(role) => {
          setEditing(role);
          setIsFormOpen(true);
        }}
        onSeedDefaults={() => void admin.seedDefaults()}
      />
      <RoleFormModal
        isOpen={isFormOpen}
        isSubmitting={admin.isSubmitting}
        role={editing}
        onClose={() => setIsFormOpen(false)}
        onSave={admin.saveRole}
      />
      <ConfirmDialog
        confirmLabel="Eliminar"
        confirmingLabel="Eliminando..."
        isConfirming={admin.isSubmitting}
        isDestructive
        isOpen={pendingDelete !== null}
        message={
          pendingDelete
            ? `Se eliminará el rol "${pendingDelete.nombre}". Esta acción no se puede deshacer.`
            : ""
        }
        title="Eliminar rol"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) {
            return;
          }
          void admin.deleteRole(pendingDelete.id).then((ok) => {
            if (ok) {
              setPendingDelete(null);
            }
          });
        }}
      />
    </>
  );
}
