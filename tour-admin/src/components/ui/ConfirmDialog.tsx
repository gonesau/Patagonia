import { Button } from "./Button";
import { Modal } from "./Modal";

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  confirmingLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  isConfirming?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel,
  confirmingLabel,
  cancelLabel = "Cancelar",
  isDestructive = false,
  isConfirming = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      size="sm"
      title={title}
      footer={
        <>
          <Button data-autofocus disabled={isConfirming} onClick={onCancel} type="button" variant="secondary">
            {cancelLabel}
          </Button>
          <Button
            isLoading={isConfirming}
            loadingLabel={confirmingLabel}
            onClick={onConfirm}
            type="button"
            variant={isDestructive ? "danger" : "primary"}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-content-secondary">{message}</p>
    </Modal>
  );
}
