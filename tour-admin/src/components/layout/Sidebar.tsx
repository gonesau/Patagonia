import { useEffect, useRef } from "react";
import { NavLink } from "react-router-dom";
import {
  BookTemplate,
  Bus,
  CalendarDays,
  Compass,
  CreditCard,
  ShoppingCart,
  Home,
  ListChecks,
  MapPinned,
  Settings,
  Shield,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { can, type PermissionResource } from "@/auth/permissions";
import { MOBILE_NAVIGATION_ID } from "./layoutIds";

interface SidebarLink {
  to: string;
  label: string;
  icon: LucideIcon;
  resource: PermissionResource;
}

const allLinks: SidebarLink[] = [
  { to: "/dashboard", label: "Hoy", icon: Home, resource: "dashboard" },
  { to: "/vagos", label: "Vagos", icon: Users, resource: "vagos" },
  { to: "/guias", label: "Guías", icon: MapPinned, resource: "guias" },
  { to: "/transporte", label: "Transporte", icon: Bus, resource: "transporte" },
  { to: "/plantillas", label: "Plantillas", icon: BookTemplate, resource: "plantillas" },
  { to: "/tours", label: "Tours", icon: Compass, resource: "tours" },
  { to: "/calendario", label: "Calendario", icon: CalendarDays, resource: "calendario" },
  { to: "/compras", label: "Compras", icon: ShoppingCart, resource: "compras" },
  { to: "/reportes", label: "Reportes", icon: CreditCard, resource: "reportes" },
  { to: "/administracion", label: "Administración", icon: ListChecks, resource: "administracion" },
  { to: "/roles", label: "Roles", icon: Shield, resource: "roles" },
  { to: "/configuracion", label: "Configuración", icon: Settings, resource: "configuracion" },
];

const NAV_LINK_FOCUS_CLASSES =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-sidebar focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar";

function getNavLinkClassName(isActive: boolean, layoutClassName: string): string {
  const stateClassName = isActive ? "bg-brand font-semibold text-on-accent" : "hover:bg-sidebar-hover";
  return `flex min-h-11 items-center rounded-md px-3 py-2 text-sm lg:min-h-10 ${layoutClassName} ${stateClassName} ${NAV_LINK_FOCUS_CLASSES}`;
}

function useVisibleLinks(): SidebarLink[] {
  const { role, roleDefinition } = useAuth();
  const subject = roleDefinition ?? role;
  return subject ? allLinks.filter((item) => can(subject, "view", item.resource)) : [];
}

interface SidebarProps {
  isCollapsed: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

function DesktopSidebar({ isCollapsed, links }: { isCollapsed: boolean; links: SidebarLink[] }) {
  return (
    <aside
      className={`hidden bg-sidebar p-4 text-on-sidebar transition-all duration-200 lg:block ${isCollapsed ? "w-20" : "w-64"}`}
    >
      <p className={`mb-6 font-heading text-2xl ${isCollapsed ? "sr-only" : ""}`}>Patagonia</p>
      <nav aria-label="Navegación principal" className="space-y-2">
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink
            aria-label={isCollapsed ? label : undefined}
            className={({ isActive }) => getNavLinkClassName(isActive, isCollapsed ? "justify-center" : "gap-3")}
            key={to}
            title={isCollapsed ? label : undefined}
            to={to}
          >
            <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
            {!isCollapsed ? <span>{label}</span> : null}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}

function MobileSidebar({ isOpen, links, onClose }: { isOpen: boolean; links: SidebarLink[]; onClose: () => void }) {
  const drawerRef = useRef<HTMLElement>(null);
  useDialogFocus(isOpen, drawerRef, onClose);

  useEffect(() => {
    if (drawerRef.current) {
      drawerRef.current.inert = !isOpen;
    }
  }, [isOpen]);

  return (
    <>
      {isOpen ? (
        <div aria-hidden="true" className="fixed inset-0 z-40 bg-sidebar/60 lg:hidden" onClick={onClose} />
      ) : null}
      <aside
        aria-label="Menú de navegación"
        aria-modal={isOpen || undefined}
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-sidebar p-4 text-on-sidebar shadow-xl outline-none transition-transform duration-200 lg:hidden ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        id={MOBILE_NAVIGATION_ID}
        ref={drawerRef}
        role="dialog"
        tabIndex={-1}
      >
        <div className="mb-6 flex items-center justify-between">
          <p className="font-heading text-2xl">Patagonia</p>
          <button
            aria-label="Cerrar menú"
            className={`inline-flex h-11 w-11 items-center justify-center rounded-md text-on-sidebar hover:bg-sidebar-hover ${NAV_LINK_FOCUS_CLASSES}`}
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} strokeWidth={1.8} />
          </button>
        </div>
        <nav aria-label="Navegación principal" className="space-y-2">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink className={({ isActive }) => getNavLinkClassName(isActive, "gap-3")} key={to} onClick={onClose} to={to}>
              <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>
    </>
  );
}

export function Sidebar({ isCollapsed, isMobileOpen, onCloseMobile }: SidebarProps) {
  const links = useVisibleLinks();

  return (
    <>
      <DesktopSidebar isCollapsed={isCollapsed} links={links} />
      <MobileSidebar isOpen={isMobileOpen} links={links} onClose={onCloseMobile} />
    </>
  );
}
