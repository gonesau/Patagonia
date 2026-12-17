import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Select, type SelectOption } from "@/components/ui/Select";
import { Table, type TableRow } from "@/components/ui/Table";
import { AlertMessage } from "@/components/ui/AlertMessage";
import type { Guia } from "@/types/guia.types";
import type { UserRole, UsuarioSistema } from "@/types/usuario.types";

interface UsersAdminSectionProps {
  users: UsuarioSistema[];
  guias: Guia[];
  roleOptions: SelectOption[];
  currentUserId?: string;
  isSubmitting: boolean;
  onCreate: (payload: {
    email: string;
    nombre: string;
    rol: UserRole;
    guiaId?: string;
    sendInvitation: boolean;
  }) => Promise<void>;
  onUpdateRole: (userId: string, role: UserRole) => Promise<void>;
  onToggleActive: (userId: string, active: boolean) => Promise<void>;
  onDelete: (userId: string) => Promise<void>;
}

type PendingUserAction =
  | { kind: "role"; user: UsuarioSistema; nextRole: UserRole }
  | { kind: "toggleActive"; user: UsuarioSistema }
  | { kind: "delete"; user: UsuarioSistema };

function getRoleLabel(role: UserRole, roleOptions: SelectOption[]): string {
  return roleOptions.find((option) => option.value === role)?.label ?? role;
}

function describePendingAction(
  action: PendingUserAction,
  roleOptions: SelectOption[],
): { title: string; message: string; confirmLabel: string } {
  if (action.kind === "role") {
    return {
      title: "Cambiar rol",
      message: `"${action.user.nombre}" pasará de ${getRoleLabel(action.user.rol, roleOptions)} a ${getRoleLabel(action.nextRole, roleOptions)}. Sus permisos cambiarán en el próximo inicio de sesión.`,
      confirmLabel: "Cambiar rol",
    };
  }
  if (action.kind === "toggleActive") {
    return action.user.activo
      ? {
          title: "Desactivar usuario",
          message: `"${action.user.nombre}" no podrá ingresar al panel hasta que lo reactives.`,
          confirmLabel: "Desactivar",
        }
      : {
          title: "Activar usuario",
          message: `"${action.user.nombre}" podrá volver a ingresar al panel.`,
          confirmLabel: "Activar",
        };
  }
  return {
    title: "Quitar del listado",
    message: `"${action.user.nombre}" se marcará como inactivo y dejará de aparecer en el listado. Podrás reactivarlo desde Auditoría.`,
    confirmLabel: "Quitar del listado",
  };
}

export function UsersAdminSection({
  users,
  guias,
  roleOptions,
  currentUserId,
  isSubmitting,
  onCreate,
  onUpdateRole,
  onToggleActive,
  onDelete,
}: UsersAdminSectionProps) {
  const defaultRole = roleOptions[0]?.value ?? "operador";
  const [email, setEmail] = useState<string>("");
  const [nombre, setNombre] = useState<string>("");
  const [rol, setRol] = useState<UserRole>(defaultRole);
  const [guiaId, setGuiaId] = useState<string>("");
  const [sendInvitation, setSendInvitation] = useState<boolean>(true);
  const [pendingAction, setPendingAction] = useState<PendingUserAction | null>(null);

  const handleCreate = async () => {
    if (!email.trim() || !nombre.trim()) {
      return;
    }
    await onCreate({
      email: email.trim(),
      nombre: nombre.trim(),
      rol,
      guiaId: guiaId || undefined,
      sendInvitation,
    });
    setEmail("");
    setNombre("");
    setRol(defaultRole);
    setGuiaId("");
    setSendInvitation(true);
  };

  const runPendingAction = async (action: PendingUserAction) => {
    if (action.kind === "role") {
      await onUpdateRole(action.user.id, action.nextRole);
      return;
    }
    if (action.kind === "toggleActive") {
      await onToggleActive(action.user.id, !action.user.activo);
      return;
    }
    await onDelete(action.user.id);
  };

  const handleConfirmPendingAction = async () => {
    if (!pendingAction) {
      return;
    }
    await runPendingAction(pendingAction);
    setPendingAction(null);
  };

  const rows: TableRow[] = users.map((user) => {
    const isCurrentUser = user.id === currentUserId;
    return {
      key: user.id,
      cells: [
        isCurrentUser ? `${user.nombre} (tú)` : user.nombre,
        user.email,
        <select
          aria-label={`Rol de ${user.nombre}`}
          className="min-h-11 rounded-md border border-separator bg-card px-2 py-1 text-sm lg:min-h-9"
          disabled={isSubmitting || isCurrentUser}
          key={`${user.id}-role`}
          title={isCurrentUser ? "No puedes cambiar tu propio rol" : undefined}
          value={user.rol}
          onChange={(event) => setPendingAction({ kind: "role", user, nextRole: event.target.value as UserRole })}
        >
          {roleOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>,
        user.activo ? "Activo" : "Inactivo",
        user.invitacionPendiente ? "Pendiente" : "Aceptada",
        <div key={`${user.id}-actions`} className="flex flex-wrap gap-2">
          <Button
            aria-label={`${user.activo ? "Desactivar" : "Activar"} a ${user.nombre}`}
            disabled={isSubmitting || isCurrentUser}
            size="sm"
            variant="secondary"
            onClick={() => setPendingAction({ kind: "toggleActive", user })}
          >
            {user.activo ? "Desactivar" : "Activar"}
          </Button>
          <Button
            aria-label={`Quitar a ${user.nombre} del listado`}
            disabled={isSubmitting || isCurrentUser}
            size="sm"
            variant="secondary"
            onClick={() => setPendingAction({ kind: "delete", user })}
          >
            Quitar del listado
          </Button>
        </div>,
      ],
    };
  });

  const pendingActionCopy = pendingAction ? describePendingAction(pendingAction, roleOptions) : null;

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
      <div className="min-w-0">
        <Card>
          <h3 className="mb-2 font-heading text-lg">Usuarios del sistema</h3>
          <div className="grid gap-2">
            <Input
              disabled={isSubmitting}
              isRequired
              label="Nombre"
              value={nombre}
              onChange={(event) => setNombre(event.target.value)}
            />
            <Input
              autoComplete="off"
              disabled={isSubmitting}
              inputMode="email"
              isRequired
              label="Correo"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <Select
              disabled={isSubmitting || roleOptions.length === 0}
              label="Rol"
              options={roleOptions}
              value={rol}
              onChange={(event) => setRol(event.target.value as UserRole)}
            />
            <Select
              disabled={isSubmitting || rol !== "guia"}
              hint={rol !== "guia" ? "Disponible cuando el rol es Guía (id guia)." : undefined}
              label="Vincular a guía (opcional)"
              options={guias.map((guia) => ({ value: guia.id, label: `${guia.nombre} ${guia.apellido}` }))}
              placeholderOption="Sin vínculo"
              value={guiaId}
              onChange={(event) => setGuiaId(event.target.value)}
            />
            <label className="flex min-h-11 items-center gap-2 text-sm text-content">
              <input checked={sendInvitation} type="checkbox" onChange={(event) => setSendInvitation(event.target.checked)} />
              Enviar invitación por correo (link de login con Google)
            </label>
            <Button className="w-full" isLoading={isSubmitting} loadingLabel="Guardando..." onClick={() => void handleCreate()}>
              Crear usuario
            </Button>
          </div>
        </Card>
      </div>
      <div className="min-w-0 lg:col-span-2">
        <Card>
          <div className="mb-3">
            <AlertMessage
              type="info"
              message="Nota: Los guías ven inscripciones y montos financieros según el permiso 'Visualizar finanzas' de su rol."
              className="text-sm"
            />
          </div>
          <Table headers={["Nombre", "Correo", "Rol", "Estado", "Invitación", "Acciones"]} rows={rows} />
        </Card>
      </div>
      <ConfirmDialog
        confirmLabel={pendingActionCopy?.confirmLabel ?? "Confirmar"}
        confirmingLabel="Guardando..."
        isConfirming={isSubmitting}
        isDestructive={pendingAction?.kind === "delete" || (pendingAction?.kind === "toggleActive" && pendingAction.user.activo)}
        isOpen={pendingAction !== null}
        message={pendingActionCopy?.message ?? ""}
        title={pendingActionCopy?.title ?? ""}
        onCancel={() => setPendingAction(null)}
        onConfirm={() => void handleConfirmPendingAction()}
      />
    </div>
  );
}
