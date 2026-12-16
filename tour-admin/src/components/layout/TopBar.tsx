import { LogOut, Menu, PanelLeft, PanelLeftClose } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { MOBILE_NAVIGATION_ID } from "./layoutIds";

interface TopBarProps {
  isSidebarCollapsed: boolean;
  isMobileMenuOpen: boolean;
  onToggleSidebar: () => void;
  onOpenMobileMenu: () => void;
}

export function TopBar({ isSidebarCollapsed, isMobileMenuOpen, onToggleSidebar, onOpenMobileMenu }: TopBarProps) {
  const { profile, logout } = useAuth();

  return (
    <header className="flex items-center justify-between border-b border-separator bg-card px-3 py-3 sm:px-4 lg:px-6">
      <div className="flex items-center gap-2 sm:gap-3">
        <Button
          aria-controls={MOBILE_NAVIGATION_ID}
          aria-expanded={isMobileMenuOpen}
          aria-label="Abrir menú"
          className="lg:hidden"
          onClick={onOpenMobileMenu}
          size="icon"
          variant="ghost"
        >
          <Menu aria-hidden="true" size={18} strokeWidth={1.8} />
        </Button>
        <Button
          aria-expanded={!isSidebarCollapsed}
          aria-label={isSidebarCollapsed ? "Expandir menú lateral" : "Contraer menú lateral"}
          className="hidden lg:inline-flex"
          onClick={onToggleSidebar}
          size="icon"
          variant="ghost"
        >
          {isSidebarCollapsed ? (
            <PanelLeft aria-hidden="true" size={18} strokeWidth={1.8} />
          ) : (
            <PanelLeftClose aria-hidden="true" size={18} strokeWidth={1.8} />
          )}
        </Button>
      </div>
      <div className="flex items-center gap-2 sm:gap-4">
        <span className="max-w-28 truncate text-xs text-content sm:max-w-none sm:text-sm">
          {profile?.nombre ?? "Sin usuario"}
        </span>
        <Button aria-label="Cerrar sesión" variant="secondary" onClick={() => void logout()}>
          <LogOut aria-hidden="true" size={16} strokeWidth={1.8} />
          <span aria-hidden="true" className="hidden sm:inline">
            Cerrar sesión
          </span>
        </Button>
      </div>
    </header>
  );
}
