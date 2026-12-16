import { Suspense, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Spinner } from "@/components/ui/Spinner";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import { getPanelRouteMeta } from "@/router/routeMeta";
import { MAIN_CONTENT_ID } from "./layoutIds";
import { LayoutProvider, useLayoutModalPortal } from "./LayoutContext";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

function useBodyScrollLock(isLocked: boolean): void {
  useEffect(() => {
    document.body.style.overflow = isLocked ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isLocked]);
}

export function Layout() {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  useBodyScrollLock(isMobileMenuOpen);

  return (
    <LayoutProvider>
      <LayoutShell
        isMobileMenuOpen={isMobileMenuOpen}
        isSidebarCollapsed={isSidebarCollapsed}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        onToggleSidebar={() => setIsSidebarCollapsed((prev) => !prev)}
      />
    </LayoutProvider>
  );
}

interface LayoutShellProps {
  isSidebarCollapsed: boolean;
  isMobileMenuOpen: boolean;
  onCloseMobile: () => void;
  onToggleSidebar: () => void;
  onOpenMobileMenu: () => void;
}

function SkipToContentLink() {
  return (
    <a
      className="sr-only z-[60] rounded-md bg-brand px-4 py-2 text-sm font-semibold text-on-accent focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2"
      href={`#${MAIN_CONTENT_ID}`}
    >
      Saltar al contenido
    </a>
  );
}

function LayoutShell({
  isSidebarCollapsed,
  isMobileMenuOpen,
  onCloseMobile,
  onToggleSidebar,
  onOpenMobileMenu,
}: LayoutShellProps) {
  const modalPortalRef = useLayoutModalPortal();
  const { pathname } = useLocation();
  useDocumentMeta(getPanelRouteMeta(pathname));

  return (
    <div className="flex min-h-screen bg-surface font-body">
      <SkipToContentLink />
      <Sidebar isCollapsed={isSidebarCollapsed} isMobileOpen={isMobileMenuOpen} onCloseMobile={onCloseMobile} />
      <div ref={modalPortalRef} className="relative flex min-w-0 flex-1 flex-col">
        <TopBar
          isMobileMenuOpen={isMobileMenuOpen}
          isSidebarCollapsed={isSidebarCollapsed}
          onOpenMobileMenu={onOpenMobileMenu}
          onToggleSidebar={onToggleSidebar}
        />
        <main className="min-w-0 flex-1 overflow-x-hidden p-3 outline-none sm:p-4 lg:p-6" id={MAIN_CONTENT_ID} tabIndex={-1}>
          <Suspense
            fallback={
              <div className="flex justify-center p-8">
                <Spinner label="Cargando..." />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
