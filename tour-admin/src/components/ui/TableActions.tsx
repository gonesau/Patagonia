import { Eye, Pencil, Copy, Trash2 } from "lucide-react";
import { Button } from "./Button";

interface TableActionsProps {
  onEdit: () => void;
  onDelete: () => void;
  onDuplicate?: () => void;
  onView?: () => void;
}

export function TableActions({ onEdit, onDelete, onDuplicate, onView }: TableActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {onView ? (
        <Button
          aria-label="Ver detalles"
          className="text-signal-info hover:bg-signal-info/10"
          onClick={onView}
          size="icon"
          title="Ver detalles"
          type="button"
          variant="ghost"
        >
          <Eye aria-hidden="true" className="h-4 w-4" />
        </Button>
      ) : null}

      <Button
        aria-label="Editar"
        className="text-accent hover:bg-accent/10"
        onClick={onEdit}
        size="icon"
        title="Editar"
        type="button"
        variant="ghost"
      >
        <Pencil aria-hidden="true" className="h-4 w-4" />
      </Button>

      {onDuplicate ? (
        <Button
          aria-label="Duplicar"
          className="text-content-secondary hover:bg-content-secondary/10"
          onClick={onDuplicate}
          size="icon"
          title="Duplicar"
          type="button"
          variant="ghost"
        >
          <Copy aria-hidden="true" className="h-4 w-4" />
        </Button>
      ) : null}

      <Button
        aria-label="Eliminar"
        className="text-signal-danger hover:bg-signal-danger/10"
        onClick={onDelete}
        size="icon"
        title="Eliminar"
        type="button"
        variant="ghost"
      >
        <Trash2 aria-hidden="true" className="h-4 w-4" />
      </Button>
    </div>
  );
}
