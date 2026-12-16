import type { SoftDeletableCollection } from "./softDeleteService";
import { softDeleteService } from "./softDeleteService";
import { notify } from "./notify";

interface SoftDeleteAuditContext {
  usuarioId: string;
  usuarioEmail: string;
}

interface SoftDeleteWithUndoParams {
  collection: SoftDeletableCollection;
  docId: string;
  context: SoftDeleteAuditContext;
  successMessage: string;
  onAfterChange: () => void | Promise<void>;
}

/** Soft-deletes a record and offers an 8s undo toast that restores it. */
export async function softDeleteWithUndo({
  collection,
  docId,
  context,
  successMessage,
  onAfterChange,
}: SoftDeleteWithUndoParams): Promise<void> {
  await softDeleteService.softDelete(collection, docId, context);
  await onAfterChange();
  notify.successWithUndo({
    message: successMessage,
    onUndo: async () => {
      await softDeleteService.restore(collection, docId, context);
      await onAfterChange();
      notify.success("Registro restaurado.");
    },
  });
}
