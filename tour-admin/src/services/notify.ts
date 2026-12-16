import { toast } from "sonner";

interface UndoableNotification {
  message: string;
  onUndo: () => void | Promise<void>;
  undoLabel?: string;
}

const UNDO_WINDOW_MS = 8000;

/** Ephemeral feedback for completed actions. Persistent form errors belong in `AlertMessage`. */
export const notify = {
  success(message: string): void {
    toast.success(message);
  },
  error(message: string): void {
    toast.error(message);
  },
  info(message: string): void {
    toast.info(message);
  },
  successWithUndo({ message, onUndo, undoLabel = "Deshacer" }: UndoableNotification): void {
    toast.success(message, {
      duration: UNDO_WINDOW_MS,
      action: { label: undoLabel, onClick: () => void onUndo() },
    });
  },
};
