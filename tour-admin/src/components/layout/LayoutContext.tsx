import { createContext, useContext, useMemo, useRef, type ReactNode, type RefObject } from "react";

interface LayoutContextValue {
  modalPortalRef: RefObject<HTMLDivElement | null>;
}

const LayoutContext = createContext<LayoutContextValue | null>(null);

export function LayoutProvider({ children }: { children: ReactNode }) {
  const modalPortalRef = useRef<HTMLDivElement | null>(null);
  const value = useMemo(() => ({ modalPortalRef }), []);

  return <LayoutContext.Provider value={value}>{children}</LayoutContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- hook paired with provider
export function useLayoutModalPortal(): RefObject<HTMLDivElement | null> {
  const context = useContext(LayoutContext);
  if (!context) {
    throw new Error("useLayoutModalPortal must be used within LayoutProvider");
  }
  return context.modalPortalRef;
}

// eslint-disable-next-line react-refresh/only-export-components -- hook paired with provider
export function useOptionalLayoutModalPortal(): RefObject<HTMLDivElement | null> | null {
  const context = useContext(LayoutContext);
  return context?.modalPortalRef ?? null;
}
