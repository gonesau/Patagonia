import type { FormEventHandler, ReactNode } from "react";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

interface EntityFormModalProps {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  children: ReactNode;
  errorMessage?: string | null;
  isSubmitting?: boolean;
  submitLabel?: string;
  cancelLabel?: string;
  size?: "sm" | "md" | "lg" | "xl";
  fullScreenOnMobile?: boolean;
}

export function EntityFormModal({
  isOpen,
  title,
  onClose,
  onSubmit,
  children,
  errorMessage = null,
  isSubmitting = false,
  submitLabel = "Guardar",
  cancelLabel = "Cancelar",
  size = "lg",
  fullScreenOnMobile = true,
}: EntityFormModalProps) {
  return (
    <Modal
      fullScreenOnMobile={fullScreenOnMobile}
      isOpen={isOpen}
      size={size}
      title={title}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button form="entity-form-modal" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Guardando..." : submitLabel}
          </Button>
        </div>
      }
    >
      <form id="entity-form-modal" className="space-y-4" onSubmit={onSubmit}>
        {errorMessage ? <AlertMessage message={errorMessage} type="error" /> : null}
        {children}
      </form>
    </Modal>
  );
}
