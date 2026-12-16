import {
  PERMISSION_ACTIONS,
  PERMISSION_RESOURCES,
  type PermissionAction,
  type PermissionResource,
  type RolePermissionMap,
} from "@/domain/roles";

const RESOURCE_LABELS: Record<PermissionResource, string> = {
  dashboard: "Hoy / Dashboard",
  vagos: "Vagos",
  guias: "Guías",
  transporte: "Transporte",
  tours: "Tours",
  calendario: "Calendario",
  plantillas: "Plantillas",
  compras: "Compras",
  reportes: "Reportes",
  administracion: "Administración",
  configuracion: "Configuración",
  backup: "Backups",
  usuarios: "Usuarios",
  roles: "Roles",
};

const ACTION_LABELS: Record<PermissionAction, string> = {
  view: "Ver",
  create: "Crear",
  update: "Actualizar",
  delete: "Eliminar",
};

interface RolePermissionMatrixProps {
  value: RolePermissionMap;
  disabled?: boolean;
  onChange: (next: RolePermissionMap) => void;
}

export function RolePermissionMatrix({ value, disabled = false, onChange }: RolePermissionMatrixProps) {
  const toggle = (resource: PermissionResource, action: PermissionAction) => {
    const current = value[resource] ?? {};
    const nextChecked = current[action] !== true;
    const nextResource = { ...current, [action]: nextChecked };
    if (action !== "view" && nextChecked) {
      nextResource.view = true;
    }
    if (action === "view" && !nextChecked) {
      nextResource.create = false;
      nextResource.update = false;
      nextResource.delete = false;
    }
    onChange({ ...value, [resource]: nextResource });
  };

  return (
    <div className="overflow-x-auto rounded-md border border-separator">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-surface text-content-secondary">
          <tr>
            <th className="px-3 py-2 font-medium">Vista</th>
            {PERMISSION_ACTIONS.map((action) => (
              <th className="px-3 py-2 font-medium" key={action}>
                {ACTION_LABELS[action]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PERMISSION_RESOURCES.map((resource) => (
            <tr className="border-t border-separator" key={resource}>
              <th className="px-3 py-2 font-medium text-content" scope="row">
                {RESOURCE_LABELS[resource]}
              </th>
              {PERMISSION_ACTIONS.map((action) => {
                const checked = value[resource]?.[action] === true;
                return (
                  <td className="px-3 py-2" key={`${resource}-${action}`}>
                    <input
                      aria-label={`${ACTION_LABELS[action]} ${RESOURCE_LABELS[resource]}`}
                      checked={checked}
                      disabled={disabled}
                      type="checkbox"
                      onChange={() => toggle(resource, action)}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
