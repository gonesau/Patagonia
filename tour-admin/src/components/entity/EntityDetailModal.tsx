import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export interface EntityDetailField {
  label: string;
  value: ReactNode;
}

interface EntityDetailModalProps {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  fields: EntityDetailField[];
  children?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}

export function EntityDetailModal({
  isOpen,
  title,
  onClose,
  fields,
  children,
  size = "md",
}: EntityDetailModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      size={size}
      title={title}
      onClose={onClose}
      footer={
        <div className="flex justify-end">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      }
    >
      <dl className="grid gap-3 sm:grid-cols-2">
        {fields.map((field) => (
          <div key={field.label} className="space-y-1">
            <dt className="text-xs font-semibold uppercase tracking-wide text-content-secondary">{field.label}</dt>
            <dd className="text-sm text-content">{field.value}</dd>
          </div>
        ))}
      </dl>
      {children ? <div className="mt-4 space-y-3 border-t border-separator pt-4">{children}</div> : null}
    </Modal>
  );
}
