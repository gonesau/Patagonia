import { Eye, Pencil, Copy, Trash2 } from "lucide-react";
import { Button } from "./Button";

interface TableActionsProps {
  onEdit?: () => void;
  onDelete?: () => void;
  onDuplicate?: () => void;
  onView?: () => void;
  deleteLabel?: string;
}

export function TableActions({ onEdit, onDelete, onDuplicate, onView, deleteLabel = "Eliminar" }: TableActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {onView ? (
        <Button aria-label="Ver detalles" onClick={onView} size="icon" title="Ver detalles" type="button" variant="ghost">
          <Eye aria-hidden="true" className="h-4 w-4" />
        </Button>
      ) : null}

      {onEdit ? (
        <Button aria-label="Editar" onClick={onEdit} size="icon" title="Editar" type="button" variant="ghost">
          <Pencil aria-hidden="true" className="h-4 w-4" />
        </Button>
      ) : null}

      {onDuplicate ? (
        <Button aria-label="Duplicar" onClick={onDuplicate} size="icon" title="Duplicar" type="button" variant="ghost">
          <Copy aria-hidden="true" className="h-4 w-4" />
        </Button>
      ) : null}

      {onDelete ? (
        <Button aria-label={deleteLabel} onClick={onDelete} size="icon" title={deleteLabel} type="button" variant="ghost">
          <Trash2 aria-hidden="true" className="h-4 w-4" />
        </Button>
      ) : null}
    </div>
  );
}
