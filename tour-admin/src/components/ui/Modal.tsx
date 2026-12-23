import { X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useOptionalLayoutModalPortal } from "@/components/layout/LayoutContext";
import { useIsLgDown } from "@/hooks/useBreakpoint";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { Button } from "./Button";

type ModalSize = "sm" | "md" | "lg" | "xl";

interface ModalProps {
  isOpen: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  size?: ModalSize;
  fullScreenOnMobile?: boolean;
}

const sizeClasses: Record<ModalSize, string> = {
  sm: "max-w-md",
  md: "max-w-xl",
  lg: "max-w-3xl",
  xl: "max-w-5xl",
};

function getArticleClasses(size: ModalSize, fullScreenOnMobile: boolean): string {
  const baseClasses = "flex w-full flex-col overflow-hidden border border-separator bg-card text-content shadow-soft outline-none";

  if (fullScreenOnMobile) {
    return [
      baseClasses,
      "max-lg:h-[100dvh] max-lg:max-h-[100dvh] max-lg:max-w-none max-lg:rounded-none",
      "lg:max-h-[90vh] lg:rounded-lg",
      sizeClasses[size],
    ].join(" ");
  }

  return [baseClasses, "max-h-[90vh] rounded-lg", sizeClasses[size]].join(" ");
}

function lockElementScroll(element: HTMLElement): () => void {
  const previousOverflow = element.style.overflow;
  element.style.overflow = "hidden";
  return () => {
    element.style.overflow = previousOverflow;
  };
}

export function Modal({
  isOpen,
  title,
  children,
  onClose,
  footer,
  size = "md",
  fullScreenOnMobile = false,
}: ModalProps) {
  const modalPortalRef = useOptionalLayoutModalPortal();
  const isLgDown = useIsLgDown();
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLDivElement | null>(null);
  useDialogFocus(isOpen, dialogRef, onClose);

  useLayoutEffect(() => {
    setPortalTarget(modalPortalRef?.current ?? null);
  }, [modalPortalRef, isOpen]);

  const isScopedToContent = !isLgDown && portalTarget !== null;

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const scrollTarget = isScopedToContent && portalTarget ? portalTarget : document.body;
    return lockElementScroll(scrollTarget);
  }, [isOpen, isScopedToContent, portalTarget]);

  if (!isOpen) {
    return null;
  }

  const overlayClasses = isScopedToContent
    ? "absolute inset-0 z-40 flex items-center justify-center bg-black/40 p-0 sm:p-4"
    : "fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-0 sm:p-4";

  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  const modalContent = (
    <div className={overlayClasses} onClick={handleBackdropClick} role="presentation">
      <article
        aria-labelledby={titleId}
        aria-modal="true"
        className={getArticleClasses(size, fullScreenOnMobile)}
        onClick={(event) => event.stopPropagation()}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-separator px-3 py-3 sm:px-5 sm:py-4">
          <h2 className="min-w-0 flex-1 truncate font-heading text-lg text-content sm:text-xl" id={titleId}>
            {title}
          </h2>
          <Button aria-label="Cerrar" className="shrink-0" onClick={onClose} size="icon" type="button" variant="ghost">
            <X aria-hidden="true" size={18} />
          </Button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">{children}</div>
        {footer ? (
          <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-separator px-3 py-3 sm:px-5 sm:py-4">
            {footer}
          </footer>
        ) : null}
      </article>
    </div>
  );

  if (isScopedToContent && portalTarget) {
    return createPortal(modalContent, portalTarget);
  }

  return createPortal(modalContent, document.body);
}
