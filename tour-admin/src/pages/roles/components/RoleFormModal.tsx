import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";
import {
  getDefaultRoleById,
  normalizePermissionMap,
  type Role,
  type RoleInput,
  type RolePermissionMap,
} from "@/domain/roles";
import { RolePermissionMatrix } from "./RolePermissionMatrix";

interface RoleFormModalProps {
  isOpen: boolean;
  role: Role | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSave: (input: RoleInput) => Promise<boolean>;
}

function emptyPermisos(): RolePermissionMap {
  return normalizePermissionMap(getDefaultRoleById("operador")?.permisos ?? {});
}

interface RoleFormFieldsProps {
  role: Role | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSave: (input: RoleInput) => Promise<boolean>;
}

function RoleFormFields({ role, isSubmitting, onClose, onSave }: RoleFormFieldsProps) {
  const [nombre, setNombre] = useState(role?.nombre ?? "");
  const [descripcion, setDescripcion] = useState(role?.descripcion ?? "");
  const [verFinanzas, setVerFinanzas] = useState(role?.verFinanzas ?? false);
  const [restringeToursAsignados, setRestringeToursAsignados] = useState(
    role?.restringeToursAsignados ?? false,
  );
  const [activo, setActivo] = useState(role?.activo ?? true);
  const [permisos, setPermisos] = useState<RolePermissionMap>(() =>
    role ? normalizePermissionMap(role.permisos) : emptyPermisos(),
  );

  const handleSave = async () => {
    const ok = await onSave({
      id: role?.id,
      nombre,
      descripcion,
      verFinanzas,
      restringeToursAsignados,
      activo,
      permisos,
      esSistema: role?.esSistema,
    });
    if (ok) {
      onClose();
    }
  };

  return (
    <div className="grid gap-3">
      <Input
        disabled={isSubmitting || Boolean(role?.esSistema)}
        isRequired
        label="Nombre"
        value={nombre}
        onChange={(event) => setNombre(event.target.value)}
      />
      <Textarea
        disabled={isSubmitting}
        label="Descripción"
        value={descripcion}
        onChange={(event) => setDescripcion(event.target.value)}
      />
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          checked={verFinanzas}
          disabled={isSubmitting}
          type="checkbox"
          onChange={(event) => setVerFinanzas(event.target.checked)}
        />
        Puede ver información financiera
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          checked={restringeToursAsignados}
          disabled={isSubmitting}
          type="checkbox"
          onChange={(event) => setRestringeToursAsignados(event.target.checked)}
        />
        Solo tours asignados al guía vinculado
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          checked={activo}
          disabled={isSubmitting || role?.esSistema}
          type="checkbox"
          onChange={(event) => setActivo(event.target.checked)}
        />
        Rol activo
      </label>
      <RolePermissionMatrix disabled={isSubmitting} value={permisos} onChange={setPermisos} />
      <div className="flex justify-end gap-2">
        <Button disabled={isSubmitting} variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button isLoading={isSubmitting} loadingLabel="Guardando..." onClick={() => void handleSave()}>
          Guardar
        </Button>
      </div>
    </div>
  );
}

export function RoleFormModal({ isOpen, role, isSubmitting, onClose, onSave }: RoleFormModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      size="xl"
      title={role ? `Editar rol: ${role.nombre}` : "Nuevo rol"}
      onClose={onClose}
    >
      {isOpen ? (
        <RoleFormFields
          key={role?.id ?? "new-role"}
          isSubmitting={isSubmitting}
          role={role}
          onClose={onClose}
          onSave={onSave}
        />
      ) : null}
    </Modal>
  );
}
